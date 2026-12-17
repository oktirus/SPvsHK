---
name: image-enhancement
description: Use when generating or revising production-quality visual assets where structure, layout, reference fidelity, in-image text, UI hierarchy, geometry, asset consistency, stylistic control, or artifact cleanup materially affects correctness. Best for UI screens, exhibition renderings, concept art, original art, structured illustrations, maps, dashboards, branded visuals, icons, UI/game/technology elements, and reference-driven revisions. Do not use for simple casual image generation where structural accuracy, asset consistency, or production control are not important.
---

# 生图增强

Turn a visual brief into a controlled production task: **reason → specify → render → inspect → repair**. Prompting is the final compilation step, not the design process.

## 0. Design reasoning before rendering

For every high-control generation task, read `references/design-reasoning.md` before routing or writing a detailed prompt. Skip it only for a narrowly scoped cleanup that preserves an already approved design.

Treat image generation as the expression of an already-reasoned visual solution. Do not use generation to substitute for missing design thinking.

## 1. Build a brief, then route it

Extract only the decisions that affect the result:

- deliverable, audience, canvas/aspect ratio, and hard constraints;
- core message, subject, setting, relationships, and required objects;
- composition, hierarchy, art direction, and supplied copy/references;
- what must remain exact versus what may vary.

Do not invent names, dates, brands, data, or historical facts. Ask one concise question only if an unknown would materially change the intended message or geometry.

Choose one primary route and read its reference before creating a detailed prompt:

| Request type | Read |
|---|---|
| UI, dashboard, software screen, web page visual | `references/ui-generation.md` |
| Cultural-experience or themed UI: museum, heritage, exhibition guide, cultural tourism, guofeng, narrative mini-program, or gamified cultural display | `references/cultural-ui.md` **and** `references/ui-generation.md` |
| Presentation slide, PPT page, visual report, infographic page, pitch-deck visual, or long-form presentation graphic | `references/presentation-design.md` |
| Exhibition, architecture, interior, spatial render | `references/exhibition-rendering.md` |
| Illustration, cultural-heritage scene, narrative visual, poster | `references/illustration.md` |
| Concept art, original art, background painting, environment or scene design | `references/concept-art.md` |
| UI elements, icons, game assets, decorative assets, technology-themed visual elements | `references/asset-design.md` |
| Map, GIS, technical diagram, chart, information visual | `references/map-gis.md` |

Load these supplemental references only when needed:

| Supplemental need | Read |
|---|---|
| Required visible wording or an image with text | `references/text-rendering.md` |
| Existing image needs artifact removal or an AI-flavor repair | `references/image-cleanup.md` |
| One or more reference images are supplied | `references/reference-analysis.md` |

Always read `references/quality-gate.md` before delivery. Read only the applicable references; do not load every specialist workflow for a simple task.

When the request contains multiple presentation pages, a deck, a white paper converted to slides, or a presentation series, `references/presentation-design.md` becomes the controlling workflow. Build the global presentation system and page specifications before the first render. Do not generate each page from an isolated prompt.

## Determine the asset class and style

Identify the requested asset class before prompting:

- full-scene image, concept scene, or background artwork;
- character, prop, or original-art concept;
- icon, UI element, decorative game asset, or technology-themed element;
- poster/key visual, interface screen, presentation slide, or map/information visual.

Optimize composition, isolation, detail density, reuse, and finish for that asset class. Do not treat a reusable element as a full poster, and do not treat a worldbuilding scene as an interface screen.

Treat style as a controlled visual language, not a loose decoration label. It may be realistic, semi-realistic, stylized, cartoon, anime-inspired, concept-art, painterly, flat graphic, ancient-Chinese/guofeng, futuristic/sci-fi, game-UI, or ornamental. Preserve the implications of the requested style for shape language, line treatment, color system, material logic, detail density, and rendering finish.

When both an asset class and a style are specified, the asset class is the structural priority and the style is the rendering language. For example, solve an ancient-Chinese UI element as a reusable UI element first, then apply its ancient-Chinese language; solve a cartoon game prop as a reusable game asset first, then apply cartoon rendering.

## 2. Write a structural contract

For controlled or structured work, state the contract before rendering:

```yaml
structural_contract:
  canvas: aspect ratio, viewpoint, and framing
  elements: required types, counts, positions, roles, and relationships
  topology: what must connect, close, align, repeat, or remain separate
  geometry: proportion, perspective, grid, spacing, and component dimensions
  hierarchy: focal order, line-weight tiers, color roles, and permitted emphasis
  protected_regions: content that must not drift during revisions
  exclusions: forbidden additions, defects, or ambiguous details
```

Use the smallest contract that prevents a meaningful mistake. Organic atmosphere and incidental natural variation may remain flexible. Text, UI controls, maps, charts, architecture, repeated modules, and semantic lines require an explicit contract.

## 3. Choose the production method deliberately

Select one render target that matches the request:

| User need | Render target |
|---|---|
| Software, dashboard, product screen | High-definition UI screenshot |
| Presentation slide, visual report, pitch-deck page | High-definition presentation slide |
| Exhibition, architecture, interior, product-in-space | Modeling-software render |
| Cultural poster, conceptual or narrative visual | Professional illustration |
| Person, place, documentary or product realism | High-end photography |

Use direct image generation for an organic visual or a finished image where small visual variation is acceptable. When exact geometry, dense information, editable copy, or repeatable data is a hard requirement:

- use vector/code/Figma/GIS/CAD/3D tooling **if it is available**;
- otherwise use a reference-guided generation with a strict structural contract and explicitly treat pixel-level accuracy as unverified.

Directly generated text is allowed when the user requests a finished image with text. Do not silently replace it with a no-text base. Escalate to deterministic typesetting only when the user requires exact/editable/dense copy or accepts that recommendation.

## 4. Render in controlled passes

1. **Structure:** lock canvas, subjects, composition, major planes, scale, and empty space.
2. **Information:** add only meaningful labels, symbols, data layers, components, or requested decoration.
3. **Finish:** apply the Clean Finish Policy and correct only named defects without moving approved structure.

Use a final prompt ordered as: deliverable and message → subject and setting → structural contract → composition → art direction → visible-text requirements → clean-finish requirements → exclusions.

## Clean Finish Policy

Reject unintended noise/grain, dirty or cloudy gradients, bloom/halo, compression artifacts, random micro-detail, pseudo-text, and broken structured edges. Do not repair structural errors with global blur, global denoise, or global sharpening.

Preserve semantic geometry, readable typography, UI boundaries, meaningful material texture, and deliberate natural detail. Backgrounds may be solid, gradient, material, or landscape; they must be intentional, continuous, and free of accidental dirt, smearing, speckles, or artificial haze.

## 5. Inspect, classify, and repair

Inspect against the structural contract and the quality gate. Classify every material defect before revising:

| Defect | Correction |
|---|---|
| Missing, warped, broken, or semantically wrong geometry | Rebuild the affected structure; use a vector/line-art guide when available |
| Weak hierarchy, composition, palette, lighting, or material | Adjust the relevant art-direction decision only |
| Grain, dirty gradient, halo, pseudo-text, random debris, or smear | Apply targeted region-aware cleanup only |

Before a revision, name what stays unchanged and the smallest allowed correction. Never ask vaguely to “make it better,” and never regenerate correct parts merely because one local defect needs repair.
