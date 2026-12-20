#!/usr/bin/env python3
"""Integrity validator for SPvsHK agent skills, mirrors, and local doc links.

Inspired by ag-kit's check:agents concept, tailored to SPvsHK (.agents/skills,
.claude/skills, AGENTS.md, Memory/MEMORY.md). Zero external dependencies.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
AGENTS_SKILLS = ROOT / ".agents" / "skills"
CLAUDE_SKILLS = ROOT / ".claude" / "skills"
LINK_RE = re.compile(r"\[[^\]]+\]\(([^)]+)\)")


def parse_frontmatter(text: str) -> dict[str, str] | None:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None
    end_idx = None
    for i in range(1, min(len(lines), 80)):
        if lines[i].strip() == "---":
            end_idx = i
            break
    if end_idx is None:
        return None
    fields: dict[str, str] = {}
    current_key: str | None = None
    for line in lines[1:end_idx]:
        if ":" in line and not line.startswith((" ", "\t", "-")):
            k, v = line.split(":", 1)
            current_key = k.strip()
            fields[current_key] = v.strip()
        elif current_key and line.startswith((" ", "\t")):
            fields[current_key] = (fields[current_key] + " " + line.strip()).strip()
    return fields


def check_skill_dir(base: Path, label: str) -> tuple[dict[str, Path], list[str]]:
    errors: list[str] = []
    skills: dict[str, Path] = {}
    if not base.is_dir():
        return skills, [f"Missing directory: {base.relative_to(ROOT)}"]

    for entry in sorted(base.iterdir()):
        if not entry.is_dir():
            continue
        skill_md = entry / "SKILL.md"
        if not skill_md.is_file():
            errors.append(f"[{label}] {entry.name}: missing SKILL.md")
            continue
        text = skill_md.read_text(encoding="utf-8")
        fm = parse_frontmatter(text)
        if not fm:
            errors.append(f"[{label}] {entry.name}: missing or unclosed YAML frontmatter")
            continue
        if not fm.get("name"):
            errors.append(f"[{label}] {entry.name}: frontmatter missing 'name'")
        if not fm.get("description"):
            errors.append(f"[{label}] {entry.name}: frontmatter missing 'description'")
        skills[entry.name] = skill_md
    return skills, errors


def check_markdown_links(md_path: Path) -> list[str]:
    errors: list[str] = []
    if not md_path.is_file():
        return [f"Missing doc file: {md_path.relative_to(ROOT)}"]
    text = md_path.read_text(encoding="utf-8")
    for raw_target in LINK_RE.findall(text):
        target = raw_target.strip()
        if not target or target.startswith(("#", "http://", "https://", "mailto:")):
            continue
        target_no_anchor = target.split("#", 1)[0]
        if not target_no_anchor:
            continue
        if target_no_anchor.startswith("file:///"):
            local_str = unquote(target_no_anchor[len("file:///"):])
            resolved = Path(local_str)
        else:
            resolved = (md_path.parent / unquote(target_no_anchor)).resolve()
        if not resolved.exists():
            errors.append(
                f"[link] {md_path.relative_to(ROOT)} -> broken target: {raw_target}"
            )
    return errors


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    agents_skills, err_a = check_skill_dir(AGENTS_SKILLS, ".agents/skills")
    claude_skills, err_c = check_skill_dir(CLAUDE_SKILLS, ".claude/skills")
    errors.extend(err_a)
    errors.extend(err_c)

    # Check SKILL.md sync for skills present in both mirrors
    # Normalize intentional relative-path remaps like ../../../.agents/skills/<name>/
    shared = sorted(set(agents_skills) & set(claude_skills))
    drifted: list[str] = []
    for name in shared:
        a_text = agents_skills[name].read_text(encoding="utf-8").replace("\r\n", "\n")
        c_text = claude_skills[name].read_text(encoding="utf-8").replace("\r\n", "\n")
        prefix = f"../../../.agents/skills/{name}/"
        c_norm = c_text.replace(f"`.agents/skills/{name}/", "`").replace(prefix, "")
        if a_text != c_norm:
            drifted.append(name)
            errors.append(
                f"[mirror-drift] SKILL.md differs between .agents/skills/{name} and .claude/skills/{name}"
            )

    agents_only = sorted(set(agents_skills) - set(claude_skills))
    claude_only = sorted(set(claude_skills) - set(agents_skills))
    if agents_only:
        warnings.append(f"Skills only in .agents/skills ({len(agents_only)}): {', '.join(agents_only)}")
    if claude_only:
        warnings.append(f"Skills only in .claude/skills ({len(claude_only)}): {', '.join(claude_only)}")

    # Check links in core project docs
    for rel in ("AGENTS.md", "CLAUDE.md", "Memory/MEMORY.md"):
        errors.extend(check_markdown_links(ROOT / rel))

    # Check relative links inside .agents/skills/*/SKILL.md
    for name, skill_md in agents_skills.items():
        for raw_target in LINK_RE.findall(skill_md.read_text(encoding="utf-8")):
            t = raw_target.strip()
            if not t or t.startswith(("#", "http://", "https://", "mailto:", "file:///")):
                continue
            t_clean = t.split("#", 1)[0]
            if not t_clean:
                continue
            resolved = (skill_md.parent / unquote(t_clean)).resolve()
            if not resolved.exists():
                if t_clean.startswith("../"):
                    warnings.append(
                        f"[upstream-crossref] .agents/skills/{name}/SKILL.md -> unimported sibling: {raw_target}"
                    )
                else:
                    errors.append(
                        f"[skill-link] .agents/skills/{name}/SKILL.md -> missing local file: {raw_target}"
                    )

    print(
        f"SPvsHK Agents Check: .agents={len(agents_skills)}, .claude={len(claude_skills)}, "
        f"shared={len(shared)}, drifted={len(drifted)}"
    )
    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"FAIL: {e}")

    if errors:
        print(f"FAILED with {len(errors)} error(s).")
        return 1
    print("PASS: all skills, shared mirrors, and core doc links are valid.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
