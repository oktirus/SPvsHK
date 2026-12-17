# Design reasoning before rendering

Think like a professional designer before generating. Convert the request into an explicit visual solution; do not jump from a list of nouns or a style label directly to a prompt.

## Reasoning sequence

1. **Purpose and audience**
   - Identify the deliverable, viewing context, audience, and first-glance message or feeling.
   - Let purpose determine expression: for example, public cultural communication prioritizes legibility and cultural tone; software UI prioritizes task logic and information hierarchy; a game concept scene prioritizes worldbuilding and dramatic space; a reusable asset prioritizes clarity and reuse.

2. **Content and semantic priority**
   - Separate the primary subject, secondary support, atmosphere layer, cultural/evidence layer, and decorative layer.
   - Decide which elements are mandatory, optional, or excluded. Do not flatten every noun in the brief into an equally prominent object.

3. **Evidence and factual grounding**
   - Mark what must be grounded in supplied references, historical material, real structures, product truth, business logic, or data: architecture, artifacts, maps, identity/brand, real UI functions, costumes, dates, or labels.
   - Mark what may be interpreted artistically: light, palette, spacing, composition, atmospheric form, or decorative placement.
   - Never invent factual cultural, historical, technical, geographic, or business content when grounding is required. Ask for source material only if the missing fact would materially alter the image.

4. **Mood profile**
   - Define atmosphere as design intent—such as solemn, elegant, calm, rational, playful, mysterious, monumental, warm, or futuristic—not as a demand for fog, glow, particles, or dramatic effects.
   - State the desired emotional intensity, contrast, visual tempo, and restraint.

5. **Style language**
   - Select a style family, then define its shape language, line treatment, color logic, material treatment, detail density, and rendering finish.
   - Resolve vague labels into a specific language: a guofeng image may be gongbi, blue-green landscape, Dunhuang ornament, ink-and-blank-space, or modern Chinese poster; a technology image may be industrial, data-platform, aerospace, future-UI, or digital-twin.

6. **Reference roles**
   - Assign each reference a role—content/structure, composition, palette, style, material, ornament, detail, or mood—and state defects or irrelevant details that must not transfer.
   - Read `reference-analysis.md` when any reference is supplied.

7. **Symbols, motifs, patterns, and imagery**
   - Give every visual element a job: main visual, thematic support, cultural identifier, decorative pattern, or atmospheric cue.
   - Decide its expression form: literal object, silhouette, pattern, icon, embedded detail, abstracted metaphor, background shape, or corner ornament. Do not place motifs merely because they were named.

8. **Composition and visual logic**
   - Only after the above choices are clear, choose focal point(s), grouping, foreground/midground/background, information/image zones, movement versus stillness, negative space, and layout direction.
   - Make composition the spatial result of purpose, evidence, mood, style, and semantic hierarchy—not a generic template.

## Compact design brief

Before rendering, be able to state this compact internal brief:

```yaml
design_reasoning:
  purpose: what the image must achieve
  audience_and_context: who sees it and where
  semantic_hierarchy: primary, secondary, atmosphere, decoration
  grounded_content: factual elements and their sources
  artistic_freedom: elements allowed to vary
  mood_profile: tone, intensity, restraint
  style_language: shape, line, color, material, density, finish
  motifs_and_expression: each motif and how it appears
  composition_logic: focus, space, grouping, depth, and reading order
```

Keep this reasoning concise and use it to write the structural contract and final generation prompt. It is an internal production specification, not unnecessary prose for the user.
