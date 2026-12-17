# Presentation prompt compiler

Compile one renderer prompt from the global system and one `PAGE_SPEC`. Do not write an independent style prompt for each page.

## Prompt order

```text
Use case: productivity-visual / premium presentation slide
Deck identity: <deck name, audience, subject, shared visual language>
Canvas: <locked aspect and working size>
Grid: <columns, gutter, margins, baseline>
Master elements: <logo, header, footer, page number coordinates>
Page type/template: <archetype and template ID>
Takeaway: <one sentence>
Exact copy: <approved visible copy only>
Layout: <boxes, columns, rows, ratios, reading order>
Visual: <one dominant visual and permitted supporting elements>
Tokens: <type, color, component, chart, background, motif>
Density: <allowed module/chart/KPI/text counts>
Exclusions: <all forbidden additions from PAGE_SPEC>
Consistency instruction: preserve the same deck identity as previous pages
```

## Hard renderer constraints

Always state:

- render exactly the supplied page type and template;
- preserve the locked grid, margins, title baseline, typography roles, component geometry, chart grammar, and visual weight;
- include only the copy and objects listed in `PAGE_SPEC`;
- use one or two approved motifs, not newly invented decoration;
- keep visual details clean, continuous, low-noise, and free of accidental pseudo-text.

## Anti-drift negative block

Append only the exclusions relevant to the page, plus this baseline block:

```text
No alternate layout, no extra headline, no duplicate title, no random English,
no pseudo-text, no extra KPI, no extra cards, no unrequested chart, no random logo,
no dashboard cockpit, no HUD, no cyberpunk, no game UI, no dense particles,
no star field unless PAGE_SPEC explicitly allows it, no excessive glassmorphism,
no massive glow, no lens flare, no decorative clutter, no layout drift.
```

Do not add generic positive adjectives as a substitute for geometry. “Premium” must be expressed through spacing, hierarchy, typography, restrained color, material consistency, and controlled emphasis.

## Revision prompt

For a correction, repeat the unchanged invariants first:

```text
Keep the same deck system, page template, canvas, margins, grid, headline position,
type roles, component tokens, chart grammar, palette, and approved content.
Change only: <one named defect and its smallest permitted correction>.
Do not add, remove, or redesign unrelated elements.
```
