"""Validate a presentation design-system and page-spec manifest.

The validator is intentionally dependency-free. It checks the invariants that
prevent a multi-page deck from drifting into unrelated one-off posters.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any


TEMPLATES = {
    "T01", "T02", "T03", "T04", "T05",
    "T06", "T07", "T08", "T09", "T10",
}
REQUIRED_SYSTEM = {
    "canvas", "safe_area", "grid", "typography", "color_tokens",
    "spacing_tokens", "component_tokens", "chart_tokens",
    "template_library", "density_rules", "consistency_rules",
}
REQUIRED_PAGE = {
    "page_id", "page_type", "template", "background",
    "takeaway", "headline", "exclusions",
}


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: validate_presentation_spec.py <deck-manifest.json>", file=sys.stderr)
        return 2

    path = Path(sys.argv[1])
    try:
        payload: Any = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # pragma: no cover - command-line diagnostic
        print(f"[ERROR] cannot read JSON: {exc}", file=sys.stderr)
        return 2

    errors: list[str] = []
    system = payload.get("presentation_design_system") if isinstance(payload, dict) else None
    pages = payload.get("pages") if isinstance(payload, dict) else None

    if not isinstance(system, dict):
        fail(errors, "missing presentation_design_system object")
    else:
        for key in sorted(REQUIRED_SYSTEM - set(system)):
            fail(errors, f"design system missing token: {key}")
        grid = system.get("grid", {})
        if grid.get("columns") != 12:
            fail(errors, "grid.columns must be 12 for the locked presentation workflow")
        canvas = system.get("canvas", {})
        if canvas.get("aspect") not in (None, "16:9"):
            fail(errors, "canvas.aspect must be 16:9")

    if not isinstance(pages, list) or not pages:
        fail(errors, "pages must be a non-empty list")
        pages = []

    ids: set[str] = set()
    first_inherited: dict[str, Any] | None = None
    for index, page in enumerate(pages, start=1):
        if not isinstance(page, dict):
            fail(errors, f"page {index} is not an object")
            continue
        missing = REQUIRED_PAGE - set(page)
        for key in sorted(missing):
            fail(errors, f"page {index} missing: {key}")
        page_id = str(page.get("page_id", index))
        if page_id in ids:
            fail(errors, f"duplicate page_id: {page_id}")
        ids.add(page_id)
        template = page.get("template")
        if template not in TEMPLATES:
            fail(errors, f"page {page_id} uses unknown template: {template}")
        if not isinstance(page.get("exclusions"), list):
            fail(errors, f"page {page_id} exclusions must be a list")
        inherited = page.get("inherited_tokens")
        if inherited is not None:
            if first_inherited is None:
                first_inherited = inherited
            elif inherited != first_inherited:
                fail(errors, f"page {page_id} inherited_tokens drift from previous pages")

        counts = page.get("counts", {})
        if isinstance(counts, dict):
            modules = counts.get("modules")
            if modules is not None and not 2 <= modules <= 4:
                fail(errors, f"page {page_id} modules must be 2–4, got {modules}")
            stages = counts.get("timeline_stages")
            if stages is not None and not 4 <= stages <= 7:
                fail(errors, f"page {page_id} timeline_stages must be 4–7, got {stages}")
            nodes = counts.get("architecture_nodes")
            if nodes is not None and not 5 <= nodes <= 9:
                fail(errors, f"page {page_id} architecture_nodes must be 5–9, got {nodes}")

    if errors:
        print("[FAIL] presentation manifest is not consistent")
        for error in errors:
            print(f"- {error}")
        return 1

    print(f"[OK] presentation manifest valid: {len(pages)} pages, 12-column grid, locked templates")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
