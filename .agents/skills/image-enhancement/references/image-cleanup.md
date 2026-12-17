# Existing-image cleanup and line-art recovery

First preserve the approved subject, layout, palette, visible copy, and meaningful local material. Identify whether the defect is structural, visual, or an artifact.

## Region-aware cleanup

- Smooth only low-detail backgrounds, panels, skies, walls, or intended gradients.
- Remove accidental grain, speckles, dirty color shifts, compression artifacts, smearing, cloudy gradients, and excess glow only inside the affected region.
- Preserve text, icons, borders, map paths, architecture, subjects, and intentional material texture.
- Rebuild a broken gradient as a clean linear, radial, or low-contrast transition; do not blur the whole image.

## Vector/line-art recovery

Use this when semantic lines or geometry are broken, tangled, duplicated, drifting, or impossible to repair locally. Create an editable guide containing only the necessary canvas/viewpoint, silhouettes, planes, paths, components, topology, line hierarchy, and exclusions. Validate continuity, closure, intersection logic, alignment, and count before using it as a reference.

If deterministic tooling is available, retain the verified vector structure in the final composite. Otherwise use the guide to constrain regeneration and report that pixel-level geometry cannot be guaranteed.
