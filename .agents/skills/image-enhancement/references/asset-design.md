# Asset design: icons, UI elements, game assets, and technology elements

Use this route for a reusable single asset or coherent asset family: icon, button, badge, frame, card base, HUD piece, prop, collectible, decorative module, or technology-themed visual element. Do not treat it as a scene or a poster.

## Asset contract

Define:

- purpose and target context: what it communicates or enables;
- asset scope: one standalone element or a named series, including count and variants;
- silhouette: recognizable outline, orientation, major internal forms, and usable crop;
- reuse rules: modular edges, padding, alignment, interaction states, or attachment points where relevant;
- series system: common shape language, line weights, palette roles, material finish, and detail density;
- background/isolation: transparent or clean isolated background when requested; otherwise define the intended backing plane.

## Production rules

- Make the silhouette readable at its intended use size before adding internal decoration.
- Keep contours closed or deliberately open, line widths coherent, and small features structurally meaningful.
- Use decorative density to support hierarchy; avoid arbitrary sparkles, random symbols, faux inscriptions, and glow used only to suggest polish.
- For a series, vary only the named semantic features. Keep its shared proportions, light direction, edge treatment, and color grammar stable.
- For UI components, solve usability and state distinction before styling. For game props, solve identity, orientation, attachment/interaction cues, and inventory readability before rendering style.
- For technology elements, specify function, energy/data path, modules, material, and emission limits. “Sci-fi” does not authorize random blue light, panel clutter, or illegible pseudo-interface details.

If the asset must be composited later, preserve clean edges and intentional spacing; do not bake in accidental environment shadows, scene fog, or unrelated background texture.
