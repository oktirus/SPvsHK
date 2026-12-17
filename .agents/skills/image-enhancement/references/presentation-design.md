# Multi-page presentation design system

This is the controlling workflow for a deck, PPT series, white paper converted to slides, visual report, pitch deck, or more than one presentation page. The goal is not a collection of attractive images. The goal is a coherent presentation produced by one locked design system.

## Core rule

`Design System → Content Architecture → Page Templates → Page Specifications → Render → Visual Inspection → Repair`

Image generation never decides the deck-wide layout system. It renders the already-approved page specification. A page may be beautiful only after it also answers: **does this page belong to the same deck?**

## 1. Build the presentation design system first

When a multi-page request is detected, create one `PRESENTATION_DESIGN_SYSTEM` before generating page 1. Store it as a structured object or manifest that every page inherits.

```yaml
presentation_design_system:
  deck_intent: subject, audience, decision, and narrative goal
  canvas: {width: 1920, height: 1080, aspect: 16:9}
  safe_area: {left: 96, right: 96, top: 72, bottom: 72}
  grid: {columns: 12, gutter: 24, baseline: 8}
  typography: display, h1, h2, h3, body, caption, data, label
  type_rules: font families (max 2), weights, line heights, tracking
  color_tokens: background, surface, text, muted, border, accent, positive, negative, gradients
  spacing_tokens: page, section, module, card, internal padding
  component_tokens: card, metric, tag, button, divider, legend, quote, timeline node
  chart_tokens: axes, gridlines, strokes, labels, legends, series colors, emphasis
  visual_language: shape, geometry, image treatment, material, light, density
  illustration_system: allowed subject treatment, crop, ratio, and visual weight
  master_elements: logo, deck name, header baseline, footer, page number
  background_system: dark, brand-color, light, image-led variants
  template_library: allowed page templates and their ratios
  density_rules: text, modules, metrics, charts, nodes, and whitespace limits
  rhythm: page sequence, dark/light cadence, dense/sparse cadence
  consistency_rules: tokens that cannot drift across pages
```

Lock the system after approval. A later page may select a permitted template or background variant, but may not invent a new margin, font scale, card, chart grammar, border, glow, or decorative language.

### Default system, when the user supplies no system

- 16:9 canvas; 1920×1080 working coordinates.
- 12-column grid; 96px outer margins; 24px gutter; 8px baseline.
- One primary font family plus one optional display family; fixed role-based sizes.
- Three background modes for rhythm: dark neutral, brand-color, and light neutral.
- 80% editorial/graphic structure, 15% brand visual, 5% technology atmosphere.
- Two to four recurring brand motifs only: for example one arc, one circle/orb, one grid, and one soft wave.

These are starting tokens, not universal styling. If the user or reference supplies values, the supplied system wins.

## 2. Edit content before designing pages

Never paste a Word or white-paper chapter into a slide. Run `PRESENTATION_CONTENT_EDITOR` first:

```text
source document
→ extract claims, evidence, numbers, and caveats
→ group into narrative chapters
→ assign one conclusion per page
→ shorten into headline, support, key data, and evidence points
→ recommend visual form
→ flag unsupported or legally sensitive claims
```

For every page, record: `page_id`, `chapter`, `page_type`, `main_takeaway`, `supporting_points`, `source_refs`, `required_copy`, `data_status`, and `recommended_visual`. Preserve the source’s uncertainty; never turn a concept, estimate, or proposal into a confirmed fact.

## 3. Choose page archetypes, not ad-hoc layouts

Use a small template library. A 20-page deck should normally use six to eight visual families, even when it uses these archetypes:

| Template | Use | Fixed structural intent |
|---|---|---|
| T01 Cover | title/identity | left text block, right or full-bleed brand visual |
| T02 Contents | route through the story | large visual plus numbered sections |
| T03 Divider | chapter transition | section number, title, short subtitle, generous whitespace |
| T04 Statement | vision, insight, conclusion | large claim plus one or two support lines |
| T05 Text + Visual | explanation or case | approved 40/60, 45/55, or 50/50 split |
| T06 Data | KPI, trend, comparison | one dominant chart plus 2–4 supporting metrics |
| T07 Cards | features or modules | 2–4 cards from the locked component system |
| T08 Architecture/Ecosystem | layers, network, relationships | one central structure with limited supporting nodes |
| T09 Timeline/Roadmap | stages and milestones | 4–7 stages on one continuous axis |
| T10 Closing | final vision/contact | slogan, identity, and one large brand visual |

Additional page types such as `process`, `matrix`, `scenario`, `user portrait`, `case study`, `quote`, or `comparison` must map to an existing template family before rendering. Do not let Image Gen infer page type from prose.

## 4. Create a PAGE_SPEC for every page

The page specification is the contract sent to the renderer. It must be created before image generation and must inherit the global system.

```yaml
page_spec:
  page_id: 08
  page_type: data
  chapter: market overview
  background: dark
  template: T06
  takeaway: one sentence the audience must understand in three seconds
  headline: exact approved headline
  headline_box: {columns: C1-C6, rows: R2-R3, align: left}
  body: short supporting copy, source-backed
  visual: {type: area_chart, columns: C7-C12, rows: R3-R10}
  metrics: 2-4 approved metrics with sources/status
  master_elements: inherited logo/header/footer/page number
  visual_weight: right-heavy
  allowed_motifs: [gradient_arc]
  density: normal
  exclusions: [extra cards, HUD, stars, random text, extra chart]
```

`PAGE_SPEC` fixes canvas, grid, positions, object count, text hierarchy, component family, visual weight, and exclusions. Image Gen may render within those bounds; it may not add titles, cards, KPIs, charts, navigation, logos, or unrelated objects.

## 5. Keep the master elements fixed

Except for cover, divider, and closing templates, lock these to the same grid coordinates:

- logo position and size;
- deck name or short header;
- header baseline;
- footer rule or metadata;
- page number position and format;
- outer margins and safe area.

Use the same title baseline and type roles across all ordinary pages. A divider may intentionally break density, not the design system.

## 6. Control information density

Apply `CONTENT_DENSITY_CONTROLLER` before rendering:

- one page = one main message;
- headline: one or two lines;
- ordinary body: approximately 60–140 Chinese characters, shortened where possible;
- core modules: 2–4;
- dominant chart: 1;
- supporting charts: 0–2;
- KPI values: 1–4;
- architecture: 5–9 primary nodes;
- timeline: 4–7 stages.

When content exceeds a limit, split the page or change the template. Never solve overflow by shrinking typography below the locked role size or by stacking tiny cards.

## 7. Use information-appropriate charts

Map information type to chart and page structure:

| Need | Preferred visual |
|---|---|
| relationship, structure, hierarchy | radial, hierarchy, architecture, relationship map |
| trend | line, area, bar |
| share/composition | donut, stacked bar, pie only for a few parts |
| process | flow, phase diagram, timeline |
| status/summary | KPI, metric, progress, sparkline |
| alternatives/segments | comparison matrix, quadrant, cluster cards |

Use one chart grammar across the deck: axis treatment, gridline opacity, stroke width, label sizes, legend placement, series palette, emphasis color, and annotation style. Do not use a sophisticated chart without source-backed data; switch to a qualitative diagram when values are unavailable.

## 8. Restrain technology styling

Web3, blockchain, and fintech do not imply a cockpit, HUD, cyberpunk, or game UI. Do not add these by default: dense particles, star fields, circuit lines, complex network lines, random 3D objects, massive glow, lens flare, glassmorphism everywhere, or neon gradients on every page.

Technology should mainly come from typography, grid, geometry, data, restrained gradients, and repeatable abstract shapes. A dark technology deck may use blue/black/white rhythm with limited blue-violet highlight, but color and effect tokens are global—not newly invented on each page.

## 9. Design deck rhythm

Set a `PRESENTATION_RHYTHM` before rendering. Alternate density and background modes intentionally, for example:

```text
cover → contents → statement → data → text+visual → divider
→ architecture → data → cards → statement → roadmap → closing

dense → sparse → dense → sparse
dark → brand → light → dark
```

Rhythm means controlled variation inside one system. It does not authorize a new visual language on every page.

## 10. Run the consistency controller

Before rendering page N, load:

`PRESENTATION_DESIGN_SYSTEM`, `PAGE_TEMPLATE_LIBRARY`, `COLOR_TOKENS`, `TYPE_TOKENS`, `COMPONENT_TOKENS`, `CHART_STYLE`, `VISUAL_LANGUAGE`, and `PREVIOUS_PAGES`.

Ask: `Does this page still look like the same deck?` Compare title baseline, margins, typography scale, background tokens, card geometry, chart grammar, motif usage, content density, and visual weight. Repair drift before continuing.

Run `CROSS_PAGE_VISUAL_AUDIT` after every 3–5 pages. Inspect title/logo/page-number drift, grid alignment, font proportions, card radius/padding/border, chart colors, background control, motif frequency, density outliers, repeated visual centers, and pages that look authored by another designer.

After the full deck, create a 5×4 or equivalent `CONTACT_SHEET` of slide thumbnails. Review the deck as a whole before delivery. A single-page pass is insufficient.

The optional scripts in `scripts/` can validate a page manifest and build a contact sheet when Pillow is available:

```powershell
py scripts/validate_presentation_spec.py deck-manifest.json
py scripts/build_contact_sheet.py --input-dir rendered-slides --output contact-sheet.png --columns 5
```

## 11. Compile the Image Gen prompt from PAGE_SPEC

Read `references/presentation-prompt.md` when compiling the final renderer prompt.

Do not prompt mainly with “high-end,” “futuristic,” or “cool.” Compile concrete constraints:

```text
16:9 premium presentation slide, 1920×1080.
Inherit the locked Presentation Design System.
Use template T06 on the 12-column grid, 96px safe margins, and fixed header/footer.
Headline occupies C1–C6 at the locked H1 role; one area chart occupies C7–C12.
Use the inherited dark background and one approved gradient arc.
Render only the objects in PAGE_SPEC.
No extra UI, no HUD, no dashboard cockpit, no random cards, no random text,
no duplicate title, no unrequested logo, no stars, no cyberpunk, no excessive glow.
Do not change layout hierarchy, typography roles, object count, or visual weight.
```

The renderer must honor exact copy from the page specification when the user asks for a visual image. For editable PPTX, dense copy, or precise source data, use deterministic presentation/vector/chart tooling where available; otherwise label the result as a visual concept.

## 12. Twenty-page execution example

For a 20-page fintech/Web3 deck:

1. Build one system: 16:9, 12 columns, fixed margins, two fonts, navy/white/electric-blue tokens, two motifs, three background modes.
2. Edit source content into 20 one-sentence takeaways and map each to T01–T10.
3. Create PAGE_SPEC files for all pages before rendering.
4. Render pages 01–04, run a cross-page audit, repair drift.
5. Render pages 05–08, audit; then 09–12, audit; then 13–16, audit; then 17–20, audit.
6. Build a 5×4 contact sheet and fix density, rhythm, repeated centers, or outlier pages.
7. Validate the manifest and deliver only the inspected final images or deterministic PPTX output.

The required result is a single deck identity: systematic information expression with restrained visual emphasis—not twenty unrelated AI posters.
