"""Shared, read-only Claude Code and Codex hooks for SPvsHK.

Input is one hook event on stdin. Output is either no decision or one JSON object.
The script never writes files, runs commands, or echoes secret values in feedback.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
EDIT_TOOLS = {"Edit", "Write", "MultiEdit", "apply_patch"}
SHELL_TOOLS = {"Bash", "PowerShell", "exec_command"}

DESTRUCTIVE_COMMANDS = (
    (re.compile(r"\bgit\b[^\n;&|]{0,180}\breset\b[^\n;&|]{0,100}--hard\b", re.I), "git reset --hard"),
    (re.compile(r"\bgit\b[^\n;&|]{0,180}\bclean\b[^\n;&|]{0,100}(?:--force\b|-[a-z]*f[a-z]*\b)", re.I), "git clean -f"),
    (re.compile(r"\bgit\b[^\n;&|]{0,180}\bpush\b[^\n;&|]{0,140}(?:--force(?:-with-lease)?\b|-f\b)", re.I), "git force push"),
    (re.compile(r"\bgit\b[^\n;&|]{0,180}\bbranch\s+-D\b", re.I), "git branch -D"),
    (re.compile(r"\bgit\b[^\n;&|]{0,180}\b(?:checkout|restore)\s+(?:--\s+)?\.\s*(?:$|[;&|])", re.I), "bulk Git restore"),
    (re.compile(r"\b(?:Remove-Item|rm|rmdir)\b[^\n;&|]{0,180}-Recurse\b", re.I), "recursive deletion"),
    (re.compile(r"\brm\s+-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r|[a-z]*r)[a-z]*\b", re.I), "recursive rm"),
    (re.compile(r"\brmdir\s+/s\b", re.I), "rmdir /s"),
    (re.compile(r"\bterraform\b[^\n;&|]{0,100}\bdestroy\b", re.I), "terraform destroy"),
    (re.compile(r"\bterraform\b[^\n;&|]{0,100}\bapply\b[^\n;&|]{0,100}--?auto-approve\b", re.I), "terraform apply -auto-approve"),
)

NONDETERMINISTIC_SIM = (
    (re.compile(r"\bMath\.random\s*\("), "Math.random()"),
    (re.compile(r"\b(?:Date\.now|new\s+Date)\s*\("), "Date / Date.now()"),
    (re.compile(r"\bperformance\.now\s*\("), "performance.now()"),
    (re.compile(r"\bMath\.(?:sin|cos|tan|atan2)\s*\("), "trigonometry (Math.sin/cos/tan/atan2)"),
    (re.compile(r"\b(?:window|document)\."), "DOM access (window/document)"),
)

SECRET_ASSIGNMENT = re.compile(
    r"(?i)\b(?:password|passwd|api[_-]?key|client[_-]?secret|access[_-]?token|private[_-]?key)\b"
    r"\s*(?::\s*[A-Za-z_][A-Za-z_0-9]*\s*=|[:=])\s*['\"][^'\"\s]{8,}['\"]"
)
PRIVATE_KEY = re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")
PATCH_FILE = re.compile(r"^\*\*\* (?:Add|Update|Delete) File: (.+)$", re.M)


def tool_input(event: dict) -> dict:
    value = event.get("tool_input")
    return value if isinstance(value, dict) else {}


def patch_text(event: dict) -> str:
    if event.get("tool_name") != "apply_patch":
        return ""
    value = tool_input(event).get("command", "")
    return value if isinstance(value, str) else ""


def changed_paths(event: dict) -> list[Path]:
    value = tool_input(event)
    names = PATCH_FILE.findall(patch_text(event))
    if not names and isinstance(value.get("file_path"), str):
        names = [value["file_path"]]
    if not names and isinstance(value.get("edits"), list):
        names = [edit.get("file_path", "") for edit in value["edits"] if isinstance(edit, dict)]
    cwd = Path(event.get("cwd") or ROOT)
    result = []
    for name in names:
        if isinstance(name, str) and name.strip():
            path = Path(name.strip())
            result.append((path if path.is_absolute() else cwd / path).resolve())
    return result


def new_content(event: dict) -> str:
    patch = patch_text(event)
    if patch:
        return "\n".join(line[1:] for line in patch.splitlines() if line.startswith("+") and not line.startswith("+++"))
    value = tool_input(event)
    if isinstance(value.get("edits"), list):
        return "\n".join(str(edit.get("new_string", "")) for edit in value["edits"] if isinstance(edit, dict))
    return str(value.get("new_string") or value.get("content") or "")


def is_sim_file(path: Path) -> bool:
    if path.suffix.lower() != ".js" or not path.is_relative_to(ROOT):
        return False
    parts = [p.lower() for p in path.relative_to(ROOT).parts]
    return len(parts) >= 3 and parts[0] == "public" and parts[1] == "js" and parts[2] == "sim"


def is_render_file(path: Path) -> bool:
    if path.suffix.lower() != ".js" or not path.is_relative_to(ROOT):
        return False
    parts = [p.lower() for p in path.relative_to(ROOT).parts]
    return len(parts) >= 3 and parts[0] == "public" and parts[1] == "js" and parts[2] == "render"


def is_ui_entry_file(path: Path) -> bool:
    if path.suffix.lower() not in {".js", ".css", ".html"} or not path.is_relative_to(ROOT):
        return False
    parts = [p.lower() for p in path.relative_to(ROOT).parts]
    if parts == ["public", "index.html"] or parts == ["public", "style.css"]:
        return True
    return len(parts) == 3 and parts[0] == "public" and parts[1] == "js" and parts[2] in {"main.js", "touch-pad.js"}


def is_audio_file(path: Path) -> bool:
    if not path.is_relative_to(ROOT):
        return False
    parts = [p.lower() for p in path.relative_to(ROOT).parts]
    return parts == ["public", "js", "audio.js"]


def is_net_file(path: Path) -> bool:
    if path.suffix.lower() != ".js" or not path.is_relative_to(ROOT):
        return False
    parts = [p.lower() for p in path.relative_to(ROOT).parts]
    return parts == ["server.js"] or (len(parts) >= 3 and parts[0] == "public" and parts[1] == "js" and parts[2] == "net")


def is_agent_config_file(path: Path) -> bool:
    if not path.is_relative_to(ROOT):
        return False
    parts = [p.lower() for p in path.relative_to(ROOT).parts]
    if parts in (["agents.md"], ["claude.md"]):
        return True
    return len(parts) >= 2 and parts[0] in {".agents", ".claude"} and parts[1] == "skills"


def destructive_command(event: dict) -> str | None:
    value = tool_input(event)
    command = value.get("command") or value.get("cmd") or ""
    if not isinstance(command, str):
        return None
    for pattern, label in DESTRUCTIVE_COMMANDS:
        if pattern.search(command):
            return label
    return None


def sim_determinism_violation(event: dict) -> str | None:
    paths = changed_paths(event)
    if not any(is_sim_file(p) for p in paths):
        return None
    content = new_content(event)
    for pattern, label in NONDETERMINISTIC_SIM:
        if pattern.search(content):
            return label
    return None


def pre_tool(event: dict) -> dict | None:
    tool = event.get("tool_name", "")
    if tool in SHELL_TOOLS:
        label = destructive_command(event)
        if label:
            return {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": f"Blocked {label}. Review the exact target and use a safer, scoped operation.",
                }
            }
    if tool not in EDIT_TOOLS:
        return None
    violation = sim_determinism_violation(event)
    if violation:
        return {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": f"Blocked {violation} inside public/js/sim/. Keep simulation 100% deterministic (integer/arithmetic only, no DOM or wall-clock).",
            }
        }
    content = new_content(event)
    if SECRET_ASSIGNMENT.search(content) or PRIVATE_KEY.search(content):
        return {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "additionalContext": "Possible hardcoded secret in the pending edit. Check the value before saving or committing; use environment variables instead. No secret value was copied into this warning.",
            }
        }
    return None


def post_tool(event: dict) -> dict | None:
    if event.get("tool_name") not in EDIT_TOOLS:
        return None
    paths = changed_paths(event)
    if any(is_sim_file(p) for p in paths):
        return {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "additionalContext": "Simulation file changed: run `npm test` to verify determinism, combos, and lockstep hashes.",
            }
        }
    if any(is_render_file(p) for p in paths) or any(is_ui_entry_file(p) for p in paths):
        return {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "additionalContext": "Render/UI file changed: verify with `npm test` and follow `spvshk-qa-release` in a real browser (`npm start`, both facing directions, mobile 390px, 0 console errors).",
            }
        }
    if any(is_audio_file(p) for p in paths):
        return {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "additionalContext": "Audio file changed: run `npm test` (including `tests/audio.test.js`) and check `audio-design` (loudness, ducking, AudioContext unlock).",
            }
        }
    if any(is_net_file(p) for p in paths):
        return {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "additionalContext": "Network/server file changed: run `npm test` and verify `__game.S` lockstep hashes across two tabs (`spvshk-qa-release`, `multiplayer`).",
            }
        }
    if any(is_agent_config_file(p) for p in paths):
        return {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "additionalContext": "Agent rules or skills changed: run `npm run check:agents` (`python tools/check_agents.py`) to verify frontmatter, mirrors, and links.",
            }
        }
    return None


ROUTES = (
    (r"\b(?:idle|lbs|stance|breathing|blink)\b|стійк|спокійн|диханн|морганн", "lbs-idle-rig (knowledge/lbs-idle-rig.md)"),
    (r"\b(?:run|sprint|locomotion|stride)\b|біг|спринт|локомоц|крок", "run-biomechanics (docs/RUN_LOCOMOTION_STANDARD.md)"),
    (r"\b(?:nb3|chroma|cutout|spritesheet|sprite\s*sheet)\b|спрайт-аркуш|нарізк|хромаке|деспіл", "nb3-sprite-pipeline or pixel-art-sprites"),
    (r"\b(?:java|rp10|rp16|hancock-java)\b|хенкок\s*3", "spvshk-java-sprites"),
    (r"\b(?:pixelfx|vfx|spark|slash|impact)\b|ефект|іскр|спалах", "pixelfx (tools/pixelfx/)"),
    (r"\b(?:blender|rig|glb|superman-rig)\b|блендер|скелет|3d", "blender-animation or game-dev-combat-animation (docs/BLENDER_PIPELINE.md)"),
    (r"\b(?:gemini-api|nano-banana-3|lyria|gemini-decision)\b|gemini\s+api", "gemini-api-dev or gemini-api-cli"),
    (r"\b(?:audio|sfx|bgm|ducking|loudness|webaudio)\b|звук|музик|саундтрек|диктор|дакінг", "audio-design"),
    (r"\b(?:hud|ui|ux|touch-pad|gamepad|safe\s*area|mobile|390px)\b|інтерфейс|меню|геймпад|мобільн|тач", "game-ui-ux or web-games"),
    (r"\b(?:lockstep|websocket|multiplayer|netcode|desync|rollback)\b|онлайн|мереж|розсинхрон|кімнат", "multiplayer"),
    (r"\b(?:qa|playtest|visual\s+regression|playwright|fps|profil|deploy|release)\b|реліз|деплой|візуальн\w+\s+регрес|профілюван", "spvshk-qa-release"),
    (r"\b(?:juice|hitstop|hit-stop|screen\s*shake|knockback|squash)\b|відчуття\s+удару|тряск\w+\s+екран", "game-feel or disney-animation-rule-skill"),
    (r"\b(?:fix\s+loop|stuck|retry\s+loop|fingerprint)\b|зациклив|ходить\s+по\s+колу|не\s+допомагає\s+фікс", "break-ai-fix-loops"),
    (r"\b(?:combat|attack|combo|pose|motion)\b|бій|удар|комбо|поза|анімац", "game-dev-combat-animation or disney-animation-rule-skill"),
)


def route_prompt(event: dict) -> dict | None:
    prompt = event.get("prompt") or event.get("message") or event.get("user_prompt") or ""
    if not isinstance(prompt, str):
        return None
    for pattern, skills in ROUTES:
        if re.search(pattern, prompt, re.I):
            return {
                "hookSpecificOutput": {
                    "hookEventName": "UserPromptSubmit",
                    "additionalContext": f"SPvsHK routing hint: consider project skill {skills}. Advisory only; choose based on the actual task.",
                }
            }
    return None


def handle(event: dict) -> dict | None:
    name = event.get("hook_event_name")
    if name == "PreToolUse":
        return pre_tool(event)
    if name == "PostToolUse":
        return post_tool(event)
    if name == "UserPromptSubmit":
        return route_prompt(event)
    return None


def main() -> None:
    try:
        event = json.load(sys.stdin)
    except (ValueError, OSError):
        return
    if not isinstance(event, dict):
        return
    result = handle(event)
    if result:
        sys.stdout.reconfigure(encoding="utf-8")
        print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
