---
name: liquid-glass
description: Build UI with Liquid Glass (translucent, refracting glass controls over colour) that stays readable and looks designed. Use whenever the user asks for glass, glassmorphism, Liquid Glass, frosted or translucent UI, an Apple-like floating nav/dock/sheet, or a landing page "that feels premium". Gives the material rules, the component recipes for HTML and React, and a checker to run before you finish.
---

# Liquid Glass

Glass looks good only under three conditions: it has colour behind it, it is rare, and its text stays readable. Most generated glass UI fails one of them. Follow the rules below, then run the checker.

## The one rule

**Glass is a layer, never a ground.** Content sits on the opaque `ground`. Colour comes from a backdrop (a mesh of two to four colours, or a photo with a scrim). Glass floats above both. A section with nothing colourful behind it gets no glass: put it on a raised surface (`var(--ground-raised)`).

## Choose the grade

| You are making | Grade | HTML (`@penguinslab/vitreo` CSS) | React (`@penguinslab/vitreo/react`) |
|---|---|---|---|
| A card that holds reading text (bento card, product window, pricing) | Regular | `lg lg-card` | `glass-surface` on your element |
| A floating control ≤ 64px tall (nav, dock, secondary button, icon button, tab bar) | Clear | `lg lg--clear` | `glass` on your element; `<Segmented>`, `<Toggle>`, `<GlassSlider>`, `<MenuButton>` |
| A sheet, menu, dialog | Regular (dense) | `lg lg-card` | `<Modal>`, `<GrabSheet>`, `<ConfirmSheet>`, `<Select>` |
| A row inside a Regular card | Chip | `lg-chip` | `<ListRow>` inside a `.ui-group` |
| A decorative lens with nothing to read | Thin | `lg lg--thin` | — |
| Anything else (forms, long text, tables, step cards, stats, FAQ) | No glass | a surface painted with `var(--ground-raised)` / `var(--ground-sunken)` | `<Card>` |

The backdrop is `lg-backdrop` in HTML and `glass-wash` (or `GlassProvider`'s wash) in React.

## Never

- **Glass on glass.** Rows inside a card are chips, not more cards.
- **Long labels on Clear glass.** At most three words, 14px/500 or larger.
- **Ground colours on glass.** Text on glass is `glass-ink` / `glass-ink-muted`. `text-muted` and `accent` belong to `ground`.
- **Glass over the whole page.** The backdrop lives in the hero and inside section panels. Steps, stats and FAQ stay opaque so the eye can rest.
- **Hue outside the backdrop.** Type, buttons and lines stay neutral; `accent` for at most one word or number per view.
- **Meaning carried by refraction.** Refraction is a bonus (WebGL2 or Chromium only). Design the frosted state first.
- **A lens glued to the pointer.** Lenses drift or are dragged; they never follow the cursor.

## Always

- Load the tokens and components CSS, and set `data-theme="light|dark"` on an ancestor. Switch a floating control's theme in one step when a dark section is beneath it.
- Honour `prefers-reduced-transparency` (fill opaque, blur off), `prefers-contrast: more`, `forced-colors`, and `prefers-reduced-motion` (mesh still, no drift, no ripples). The shipped CSS does this; do not override it.
- Motion: spring for size and position (0.5s `cubic-bezier(.2,.9,.2,1)`), press scales to 0.97 on solid buttons, glass swells (1.07 links, 1.012 cards). Animate only while something moves — the stage renders on demand; do not add your own always-on `requestAnimationFrame` loop.
- Pages follow the pattern in `references/rules.md` § Page pattern: floating Clear nav → hero with backdrop → statement on ground → bento of Regular cards → opaque steps → stats → pricing/proof → FAQ → closing panel → dock.

## Recipes

### Plain HTML

Copy the CSS files from `packages/core/src` of the [repository](https://github.com/penguinslab/vitreo) into the project.

```html
<link rel="stylesheet" href="vitreo/tokens.css">
<link rel="stylesheet" href="vitreo/components.css">
<link rel="stylesheet" href="vitreo/stage.css"> <!-- only with createStage -->
<body class="lgp" data-theme="light">
  <nav class="lg lg--clear lg-nav">…</nav>
  <section class="lg-backdrop">
    <article class="lg lg-card"><h3>Title</h3><div class="lg-chip">Row</div></article>
  </section>
</body>
```

For real refraction, put the section on a stage:

```js
import { createStage } from "@penguinslab/vitreo";
const stage = createStage(document.querySelector(".hero"));
stage.addLens(document.querySelector(".hero .lg-card"), { frost: 12 });
```

### React

```tsx
import "@penguinslab/vitreo/react/styles.css"; // precompiled, includes a CSS reset; with Tailwind v4 import "@penguinslab/vitreo/react/theme.css" instead
import { GlassProvider, Button, Segmented, Modal } from "@penguinslab/vitreo/react";

export default function App() {
  return (
    <GlassProvider>
      <div className="glass-wash" style={{ minHeight: "100dvh" }}>…</div>
    </GlassProvider>
  );
}
```

React components take `react`, `react-dom` and `motion` as peer dependencies. Dark is the default; set `data-theme="light"` on `<html>` for light.

Or copy single components with shadcn: `npx shadcn add https://penguinslab.github.io/vitreo/r/<name>.json`, then import the `styles/vitreo.css` it adds once from the global CSS.

See `references/api.md` for every component and option.

## Before you finish

Run the checker on what you wrote and fix every error:

```bash
node <this-skill>/scripts/glass-check.mjs lint src/        # glass-on-glass, label length, ground ink on glass, glass without backdrop
node <this-skill>/scripts/glass-check.mjs contrast --tokens path/to/tokens.json   # only if you changed colours
```

`glass-without-backdrop` is a warning: confirm the backdrop exists in a parent file, or remove the glass.

## References

- `references/rules.md` — the full material spec with measured values (grades, legibility, stage, liquid merge, jelly, kit parts, page pattern, motion, type).
- `references/api.md` — packages, components and options.
- `tokens.json` — every colour, type, spacing, radius, shadow and material token, with usage notes.
