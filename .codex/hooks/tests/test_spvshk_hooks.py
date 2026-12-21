"""Contract checks for the shared Claude Code and Codex hooks in SPvsHK."""

import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock


SCRIPT = Path(__file__).resolve().parents[1] / "spvshk_hooks.py"
SPEC = importlib.util.spec_from_file_location("spvshk_hooks", SCRIPT)
hooks = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(hooks)


class SpvshkHookTests(unittest.TestCase):
    def run_hook(self, event):
        result = subprocess.run(
            [sys.executable, "-B", str(SCRIPT)],
            input=json.dumps(event),
            text=True,
            encoding="utf-8",
            capture_output=True,
            check=True,
        )
        return json.loads(result.stdout) if result.stdout else None

    def test_destructive_git_and_rm_are_denied(self):
        base = {"hook_event_name": "PreToolUse", "tool_name": "Bash"}
        for command in (
            "git -C . reset --hard HEAD",
            "git clean -fd",
            "git push origin main --force",
            "git branch -D old",
            "rm -rf public",
        ):
            with self.subTest(command=command):
                bad = self.run_hook({**base, "tool_input": {"command": command}})
                self.assertEqual(bad["hookSpecificOutput"]["permissionDecision"], "deny")
        self.assertIsNone(self.run_hook({**base, "tool_input": {"command": "git status --short"}}))

    def test_recursive_powershell_delete_is_denied(self):
        result = self.run_hook({
            "hook_event_name": "PreToolUse",
            "tool_name": "PowerShell",
            "tool_input": {"command": "Remove-Item -LiteralPath public -Force -Recurse"},
        })
        self.assertEqual(result["hookSpecificOutput"]["permissionDecision"], "deny")

    def test_nondeterministic_sim_edit_is_denied(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            sim_file = root / "public" / "js" / "sim" / "core.js"
            base = {"hook_event_name": "PreToolUse", "tool_name": "Edit", "cwd": str(root)}
            with mock.patch.object(hooks, "ROOT", root):
                for snippet in ("const r = Math.random();", "const t = Date.now();", "const s = Math.sin(x);"):
                    with self.subTest(snippet=snippet):
                        res = hooks.handle({**base, "tool_input": {"file_path": str(sim_file), "new_string": snippet}})
                        self.assertEqual(res["hookSpecificOutput"]["permissionDecision"], "deny")
                clean = hooks.handle({**base, "tool_input": {"file_path": str(sim_file), "new_string": "const dx = x1 - x0;"}})
                self.assertIsNone(clean)

    def test_secret_warning_never_includes_value(self):
        fake_value = "fake-secret-value-123"
        result = self.run_hook({
            "hook_event_name": "PreToolUse",
            "tool_name": "Write",
            "tool_input": {"file_path": "README.md", "content": f'api_key = "{fake_value}"'},
        })
        self.assertIn("additionalContext", result["hookSpecificOutput"])
        self.assertNotIn(fake_value, json.dumps(result))

    def test_post_tool_reminds_tests_for_sim_and_render(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            with mock.patch.object(hooks, "ROOT", root):
                sim_res = hooks.handle({
                    "hook_event_name": "PostToolUse",
                    "tool_name": "Edit",
                    "cwd": str(root),
                    "tool_input": {"file_path": str(root / "public/js/sim/data.js"), "new_string": "const x = 1;"},
                })
                self.assertIn("npm test", sim_res["hookSpecificOutput"]["additionalContext"])
                rnd_res = hooks.handle({
                    "hook_event_name": "PostToolUse",
                    "tool_name": "Edit",
                    "cwd": str(root),
                    "tool_input": {"file_path": str(root / "public/js/render/renderer.js"), "new_string": "const y = 2;"},
                })
                self.assertIn("npm start", rnd_res["hookSpecificOutput"]["additionalContext"])
                self.assertIn("spvshk-qa-release", rnd_res["hookSpecificOutput"]["additionalContext"])

                audio_res = hooks.handle({
                    "hook_event_name": "PostToolUse",
                    "tool_name": "Edit",
                    "cwd": str(root),
                    "tool_input": {"file_path": str(root / "public/js/audio.js"), "new_string": "const gain = 0.5;"},
                })
                self.assertIn("audio-design", audio_res["hookSpecificOutput"]["additionalContext"])

                net_res = hooks.handle({
                    "hook_event_name": "PostToolUse",
                    "tool_name": "Edit",
                    "cwd": str(root),
                    "tool_input": {"file_path": str(root / "public/js/net/lockstep.js"), "new_string": "const t = 0;"},
                })
                self.assertIn("multiplayer", net_res["hookSpecificOutput"]["additionalContext"])

                agent_res = hooks.handle({
                    "hook_event_name": "PostToolUse",
                    "tool_name": "Edit",
                    "cwd": str(root),
                    "tool_input": {"file_path": str(root / "AGENTS.md"), "new_string": "test"},
                })
                self.assertIn("check:agents", agent_res["hookSpecificOutput"]["additionalContext"])

    def test_router_matches_ukrainian_prompts(self):
        cases = (
            ("Зроби безшовний idle-ріг і моргання для Хенкока", "lbs-idle-rig"),
            ("Зроби 12-кадровий біг для Хенкока", "run-biomechanics"),
            ("Перевір спрайт-аркуш і нарізку NB3", "nb3-sprite-pipeline"),
            ("Поправ позу Хенкок 3 RP10", "spvshk-java-sprites"),
            ("Додай іскри удару через pixelfx", "pixelfx"),
            ("Налаштуй дакінг музики під диктора", "audio-design"),
            ("Перевір мобільний геймпад і HUD на 390px", "game-ui-ux"),
            ("Перевір онлайн lockstep і розсинхрон", "multiplayer"),
            ("Прожени QA і деплой на сервер", "spvshk-qa-release"),
            ("Виклич gemini-nano-banana-3 через gemini-api", "gemini-api-dev"),
            ("Посили hitstop і відчуття удару", "game-feel"),
            ("Агент зациклився і ходить по колу з багом", "break-ai-fix-loops"),
        )
        for prompt, expected in cases:
            with self.subTest(prompt=prompt):
                res = self.run_hook({"hook_event_name": "UserPromptSubmit", "prompt": prompt})
                self.assertIn(expected, res["hookSpecificOutput"]["additionalContext"])


if __name__ == "__main__":
    unittest.main()
