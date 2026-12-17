# UI generation

Treat a UI as a product screen that supports a user task, not as a decorative poster.

## Functional semantic model

Derive the layout in this order:

```text
functions → entities → user tasks → information priority → interaction flow → screen architecture → visual layout
```

For example, a brief containing projects, owners, progress, deadlines, alerts, and approvals implies entities and actions—not automatically six visual cards. Identify the primary task, key decision data, exceptions, and immediate actions before selecting modules.

## UI contract

- Define the app frame, navigation, screen title, primary action, main working region, and only the supporting regions needed for the task.
- Make information hierarchy explicit: primary decision/action, primary data, secondary context, and exception/risk information.
- Choose a grid, spacing rhythm, component family, type hierarchy, color roles, icon language, border/radius/shadow system, and chart treatment. Apply each token consistently.
- Keep controls aligned and usable. Do not fill empty space with arbitrary cards, charts, tags, icons, popups, browser chrome, or device frames.
- Use a flat front-facing screen unless a device or spatial presentation is explicitly requested.

For exact implementation-grade text, data, spacing, or reusable components, use deterministic UI tooling when available. Otherwise label the result as a visual concept, not an implemented interface.
