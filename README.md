<a href="https://penguinslab.github.io/vitreo/"><img src=".github/assets/hero.jpg" alt="vitreo: Liquid Glass for AI agents, toward generative UX. A smiling clear-glass character stands beside the logo." width="100%"></a>

<p align="center"><a href="https://penguinslab.github.io/vitreo/"><img src=".github/assets/live-demo.png" alt="Try the live demo" width="336"></a></p>

<a href="https://penguinslab.github.io/vitreo/world/"><picture><source media="(prefers-reduced-motion: reduce)" srcset=".github/assets/world-time-still.jpg"><img src=".github/assets/world-time.webp" alt="World time, a toy made with vitreo: a glass lens glides over a globe, and under it the world turns into an X-ray, a heat map, building blocks and an old map. Open the toy." width="100%"></picture></a>

# vitreo (VIT-ree-oh)

**Liquid Glass for the AI era.** Made for AI agents today, built toward generative UX: interfaces composed on the spot, for the person in front of them.

Ask your agent for "a landing page with glass" and get one that bends light, moves like liquid, and stays readable.

[Agent skill](skills/liquid-glass/SKILL.md) · [API](skills/liquid-glass/references/api.md) · [Rules](skills/liquid-glass/references/rules.md)

Glass is easy to generate and easy to get wrong: glass on glass, glass with nothing behind it, grey text that vanishes over a bright backdrop. vitreo ships the material **and** the judgement:

- **A WebGL2 stage** that paints a section's backdrop and its text, and turns every glass element on it into a lens: edge refraction, chromatic split, rim light, liquid pieces that merge, jelly drag and throw, ripples and splashes, and nine effects for ornaments (kaleidoscope, gemstone, soap bubble, black hole…). It redraws at full rate only while something moves (a slow backdrop drift runs at 20 fps), and falls back to CSS frosted glass without WebGL2.
- **40 React components and hooks** (segmented control, slider, switch, sheets, menus, date picker, hold-to-confirm, loading states…) with refraction through HTML-in-Canvas where the browser has it.
- **Design tokens** for both themes, with measured contrast for every glass fill over every backdrop colour.
- **An agent skill** with the rules and recipes, and a **checker** (`glass-check.mjs`) that catches the usual mistakes before the agent says it is done.

## Use it with an agent

**Claude Code**

```
/plugin marketplace add penguinslab/vitreo
/plugin install liquid-glass@vitreo
```

**Any agent** — point it at [`llms.txt`](https://penguinslab.github.io/vitreo/llms.txt), or copy `skills/liquid-glass/` into your agent's skills folder (it is a standard `SKILL.md` skill).

Then just ask: *"Build a pricing page with Liquid Glass."* The skill tells the agent which grade of glass goes where, and to run the checker before finishing:

```bash
node <path-to>/liquid-glass/scripts/glass-check.mjs lint src/   # skills/liquid-glass/ in this repo
```

## Use it yourself

Build the package from this repository, then add the file it makes to your project:

```bash
git clone https://github.com/penguinslab/vitreo && cd vitreo
pnpm install && pnpm build
cd packages/core && pnpm pack      # penguinslab-vitreo-0.3.0.tgz

# in your project
pnpm add <path-to>/penguinslab-vitreo-0.3.0.tgz
```

**HTML + CSS** (copy `tokens.css` and `components.css` from `packages/core/src`)

```html
<link rel="stylesheet" href="vitreo/tokens.css">
<link rel="stylesheet" href="vitreo/components.css">

<body class="lgp" data-theme="light">
  <nav class="lg lg--clear lg-nav">…</nav>
  <section class="hero lg-backdrop">
    <article class="lg lg-card"><h3>Glass on colour</h3><div class="lg-chip">A row</div></article>
  </section>
</body>
```

**Real refraction**

```js
import "@penguinslab/vitreo/stage.css";
import { createStage } from "@penguinslab/vitreo";

const stage = createStage(document.querySelector(".hero"));
stage.addLens(document.querySelector(".hero .lg-card"), { frost: 12 });
```

**React**

```tsx
import "@penguinslab/vitreo/react/styles.css";
import { GlassProvider, Segmented, GlassSlider } from "@penguinslab/vitreo/react";
```

Set the glass before first paint with `glassBootstrapScript()` from `@penguinslab/vitreo/react/engine`. That entry has no `"use client"`, so a server layout can call it. To keep settings an app already saved under its own localStorage key, pass the key to both: `<GlassProvider storageKey="app:glass">` and `glassBootstrapScript("app:glass")`. If the app pins a bar to the bottom of the screen, set `--vitreo-bottom-inset` on `:root` (any length, `env()` works) and pop-ups such as `DatePicker` stay above it.

The components speak English by default. `<GlassProvider text={jaText}>` (or `<TextProvider>`) sets every component's default text at once, including components used inside others; a prop still wins. `jaText` ships with the package, and `VitreoText` is the shape for your own.

Or copy one component and own it: `npx shadcn add https://penguinslab.github.io/vitreo/r/segmented.json`. It brings its dependencies and `styles/vitreo.css`; import that file once from your global CSS (`@import "./styles/vitreo.css";`).

**Small controls without React**

```js
import "@penguinslab/vitreo/tokens.css";
import "@penguinslab/vitreo/controls.css";
import { attachGlassSlider, attachGlassSwitch, attachSegmented } from "@penguinslab/vitreo";
```

The markup each helper expects is at the top of `controls.css`.

## The rules in one screen

1. **Glass is a layer, never a ground.** No colour behind it, no glass.
2. **Never glass on glass.** Rows in a card are chips.
3. **Clear glass carries three words at most.**
4. **Text on glass uses glass ink**, not the page's muted or accent colours.
5. **Hue lives in the backdrop.** Type and buttons stay neutral.
6. **Refraction is a bonus.** Design the frosted state first; respect reduced motion and reduced transparency.

The full spec, with every measured value, is in [`rules.md`](skills/liquid-glass/references/rules.md).

## Browser support

| | Refraction | Fallback |
|---|---|---|
| Stage (`createStage`) | WebGL2: Chrome, Edge, Safari, iOS, Firefox | CSS frosted glass |
| React `GlassStage` | HTML-in-Canvas: Chrome 157+ | CSS blur and rim |
| Nav / dock edge refraction | Chromium (`backdrop-filter: url()`) | CSS frosted glass |

## Repository

| Path | What |
|---|---|
| `packages/core` | The `@penguinslab/vitreo` package: stage, helpers, tokens, CSS. Its build also bundles the React layer into `dist/react`. |
| `packages/react` | Source of `@penguinslab/vitreo/react` and the shadcn registry. |
| `site` | The demo page (Vite), deployed to GitHub Pages with the registry under `/r/` and the skill under `/skill/`. `site/world` is World time, built into one HTML file at `/world/`. |
| `skills/liquid-glass` | The agent skill, rules, tokens and checker. |

```bash
pnpm install
pnpm build
pnpm -r test
pnpm dev        # the demo page
```

Every pull request runs two checks. `scripts/package-check.mjs` packs the package and inspects it: only expected files, nothing private, every export resolves, it installs into an empty project and its types compile. `scripts/publish-check.mjs` does the same for the repository and the built site, and runs again before the site is deployed.

## Credits

Edge-band refraction was informed by [hyalite](https://github.com/VII-Cae/hyalite--liquid-glass) (MIT); no code was copied. "Liquid Glass" is Apple's name for the material; vitreo is not affiliated with Apple.

## License

MIT © Penguins Lab (@dory111111)
