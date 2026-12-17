# In-image text

Generate visible text directly when the user asks for a finished poster, cover, sign, label, title, slogan, or brief UI copy. Treat supplied wording as authoritative.

## Prompt contract

State the exact copy, language, count of text blocks, placement, alignment, hierarchy, scale, color, and contrast. Describe text as a structural visual element, never as decorative texture.

## Reliability rules

- Direct generation is suitable for concise, visually prominent wording.
- Inspect every visible glyph for missing characters, duplication, malformed strokes, bad wrapping, clipping, and poor contrast.
- For dense tables, long body copy, legally/financially exact wording, or editable delivery, offer deterministic SVG/Figma/code typesetting as an optional production method; do not switch methods without the user’s approval.
- Never hide flawed text with blur, smearing, denoising, sharpening, or an overlay. Regenerate or target the text region instead.
