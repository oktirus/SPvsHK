# Cultural-experience and themed UI

Use this route for cultural UI, museum or heritage guides, exhibition navigation, cultural-tourism mini-programs, guofeng interfaces, narrative content homepages, and gamified cultural displays. It is a hybrid: a real UI with a strong illustration and thematic-identity layer.

## First classify the UI

Decide whether the screen is primarily:

- **content-mood-first:** cultural presentation, narrative discovery, immersion, and thematic recognition lead; or
- **form-efficiency-first:** dense tasks, data entry, search, approval, or operational control lead.

A cultural experience homepage is usually content-mood-first, but it is never “just a poster.” It still needs clear navigation, readable content regions, obvious interactions, and stable component hierarchy.

## Cultural UI reasoning chain

```text
theme content
→ cultural evidence
→ mood and degree of formality
→ visual motifs
→ color system
→ illustrated hero visual
→ stylized UI components
→ information hierarchy
→ page layout
→ readability and usability check
```

### 1. Theme content and evidence

Identify whether the subject is heritage, museum collection, archaeology, opera, local city culture, historical route, exhibition, or a cultural story. Decide whether people, artifacts, architecture, routes, or narrative chapters carry the primary meaning.

Separate grounded content from artistic interpretation. Real artifacts, architectural structures, costumes, local symbols, historical patterns, and exhibition facts must follow supplied sources or be clearly non-specific. Light, palette, negative space, composition, and abstracted atmospheric motifs may be designed freely.

### 2. Mood and specific style language

Choose the desired tone: elegant and quiet, solemn and weighty, approachable guide-like, lively cultural-creative, or immersive narrative. Then choose a specific visual language—not merely “Chinese style”—such as gongbi, scroll illustration, modern guofeng UI, ancient-book color treatment, flat illustration with museum packaging, or a restrained exhibition-guide system.

Define the resulting shape language, line language, palette roles, material suggestion, illustration density, ornament rhythm, and component treatment. For example, a warm cultural palette can use restrained ivory, light khaki, brown, and ochre, but only if it supports the supplied brand or subject; do not apply it as a universal preset.

### 3. Motifs and illustrated hero visual

Give each motif a role. A ship, landscape, scroll, artifact, cloud pattern, water pattern, or person may appear literally, as a silhouette, as a pattern, as a background contour, or as a small icon. Do not paste in generic mountains, clouds, scrolls, or patterns without content logic.

Use the hero illustration to establish story and identity. Keep it visually strong enough for first glance, but reserve clear content and interaction zones. Use ornaments as light framing or rhythm—not as a competing layer.

### 4. UI structure and component styling

Build a usable page: hero/banner, clearly grouped functional entries, readable content cards, and persistent navigation only when they serve the user journey. Style icons, dividers, cards, and navigation as one cultural component family; do not convert every component into a decorative illustration.

Protect hierarchy:

- primary theme and primary action remain immediately identifiable;
- text and controls retain contrast, target size, alignment, and state distinction;
- illustrations and texture remain behind or beside functional information, never on top of it;
- background treatment stays quiet enough that cards and navigation remain legible.

## Reference decomposition

For a cultural UI reference, separately record:

```yaml
reference_roles:
  structure: device/screen hierarchy, hero-to-content sequence, navigation and card regions
  palette: low-saturation color relationships and contrast roles
  material: restrained paper, scroll, artifact, or illustration suggestion
  mood: heritage, museum-guide, cultural-tourism, elegant or warm tone
  components: navigation, icon, entry, card, and divider language
  ornament: patterns, landscape, scrolls, spacing, and framing
  do_not_copy: exact copy, illustration subjects, platform styling, incidental layout details, noise, and unrelated branding
```

Reference images are decomposed for design decisions, not copied as a whole.

## Failure checks

Reject or repair a result that:

- applies generic “Chinese style” decoration without cultural evidence;
- looks like a beautiful poster but has weak actions, ambiguous navigation, or unreadable cards;
- lets dense texture, illustration, or ornaments overwhelm text and functional entrances;
- uses sci-fi-like glowing cards, loud shadows, or generic dashboard modules that conflict with the intended cultural language;
- treats every culture theme as the same mountains-clouds-scroll collage.
