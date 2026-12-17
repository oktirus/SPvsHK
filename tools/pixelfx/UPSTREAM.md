# pixelfx in SPvsHK

- Source: https://github.com/patch-gg/pixelfx (imported from GREY ASH)
- Revision: `a84159688af3ca37a4be05a0d422b94451b2e24e` (`0.3.0`)
- License: MIT. Keep `LICENSE` and `NOTICE.md` with redistributed source and exported effects.
- Included: `src/`, `tools/`, `docs/AUTHORING.md`, `docs/CATALOG.md`, upstream `README.md`, and `package.json`. The agent skill is installed in `.agents/skills/pixelfx/` (mirrored to `.claude/skills/pixelfx/`).
- Excluded: Git history, GitHub/Claude plugin metadata, web gallery, `gallery/fonts/` (Patch Pixel font is not MIT), and large preview GIFs (`docs/readme/*.gif`).

This is a build/editor-time pixel VFX generator (Node 18+, zero `npm install` needed). Exported sprite sheets or adapted Canvas 2D effects are reviewed separately before integration into `public/`.

From the SPvsHK repository root in PowerShell:

```powershell
Push-Location tools/pixelfx
node tools/list.mjs hit
node tools/render.mjs melee/slash --sheet --out ../../docs/pixelfx-preview
node tools/check.mjs melee/slash
Pop-Location
```
