# vitreo API

One package, three entry points. Full types ship in `node_modules/@penguinslab/vitreo/dist/index.d.ts` and `dist/react/index.d.ts`; read them when a prop is unclear.

```bash
pnpm add @penguinslab/vitreo            # or npm i @penguinslab/vitreo
pnpm add react react-dom motion   # only for vitreo/react
```

## CSS (`vitreo/*.css`)

| Import | What it gives you |
|---|---|
| `@penguinslab/vitreo/tokens.css` | CSS variables for colour (light/dark), type, spacing, radius, shadow, material. Set `data-theme` on an ancestor. |
| `@penguinslab/vitreo/components.css` | `.lg` glass (Regular), `.lg--clear`, `.lg--thin`, `.lg-chip`, `.lg-backdrop`, `.lg-btn`, `.lg-nav`, `.lg-dock`, `.lg-card`, `.lg-icon`, `.lg-eyebrow`, `.lg-stat`, `.lg-price`, `.lg-faq`. Frosted everywhere; reduced transparency / more contrast / forced colours handled. |
| `@penguinslab/vitreo/stage.css` | Rules the WebGL stage needs (`[data-stage="gl"]`, ink made transparent but selectable). Load it with `createStage`. |
| `@penguinslab/vitreo/tokens.json` | The same tokens with usage notes and contrast figures. |

## Stage (`@penguinslab/vitreo`)

Real refraction: one WebGL2 canvas paints a section's backdrop and its text, and every glass element registered on it becomes a lens.

```ts
createStage(el: HTMLElement, options?: {
  strength?: number;            // mesh strength 0..1 (0.4 when accent type sits on the mesh)
  colors?: [string, string, string, string]; // CSS var names of the backdrop colours
  blobs?: [x: number, y: number, r: number][];
  art?: (ctx, { width, height, art, text, stage }) => void | null; // paint your own backdrop
  liquid?: Partial<LiquidParams> | null; // free pieces that merge (smooth-min, radius `merge`)
  frost?: number | null; clip?: Element | null; drift?: boolean; shadow?: number; inkSelector?: string;
}): Stage
// Sets data-stage="gl" (WebGL2) or "nogl" (CSS fallback) on el.

stage.addLens(el, {
  bevel?, refraction?, dispersion?, magnification?, frost?, tint?: number | [r, g, b], liquid?: boolean
}): () => void          // also read from data-bevel / data-mag / data-frost / data-tint / data-liquid / data-lens
stage.removeLens(el); stage.ripple(clientX, clientY, amp?); stage.invalidate(); stage.retheme(); stage.destroy();
```

Text the glass passes over is marked `data-ink`; it is painted into the stage and its DOM copy turns transparent (still selectable and read by screen readers). Text on a glass surface stays DOM.

Lens defaults: bevel = min(22px, short side / 2.6) × factor (1 cards, 1.4–1.6 ornaments, 0.6–0.7 over labels); refraction = bevel × 1.25; frost 0–1 ornaments, 4–8 labelled controls, 10–14 cards.

Loop: the stage draws only while something moves. `kick(ms)` keeps it drawing for a while after you move something yourself; `onTick(fn)` runs a physics step each frame while `fn` returns true; `configure({ lightFollowsPointer, lightFollowsScroll, driftFps })`; `env` reports `reducedMotion`, `reducedTransparency`, `webgl2`, `chromium`, `dark`.

Behaviour helpers (each returns `{ destroy() }`):

| Helper | Does |
|---|---|
| `attachJelly(el, { stiffness=210, damping=13, … })` | Drag with stretch along the drag and an underdamped settle. |
| `attachPressSwell(el, { scale=1.07, hold?, onPeak? })` | Glass grows while pressed, springs back. |
| `attachGlassSlider(input, drop, { output?, format? })` | A clear drop as a native range input's thumb (keyboard and screen readers keep the input). |
| `attachGlassSwitch(button, { onChange })` | 64×32 track with a sliding drop. |
| `attachSegmented(group, { drop?, onSelect })` | The selected segment is a lens that slides and stretches. |
| `attachSvgRefraction(el, { blur?, saturate?, rim?, scale? })` | Edge refraction for fixed CSS bars (nav, dock). Chromium only; others stay frosted. |

The slider, switch and segmented helpers need `@penguinslab/vitreo/controls.css` (classes `gs`, `gsw`, `seg`). The markup each expects is at the top of that file.

Pure maths (for your own pieces): `SPRING`, `springStep`, `smoothMin`, `sdRoundBox`, `lensParams`, `jellyTarget`, `fixedSteps`.

## React (`@penguinslab/vitreo/react`)

```tsx
import "@penguinslab/vitreo/react/styles.css";       // precompiled, no Tailwind needed (includes a reset)
// or, in a Tailwind v4 app: @import "@penguinslab/vitreo/react/theme.css"; @source "../node_modules/@penguinslab/vitreo/dist/react";
```

`<GlassProvider>` wraps the app: it detects refraction (HTML-in-Canvas in recent Chromium, CSS blur and rim elsewhere), stores the viewer's glass settings (`vitreo:glass` in localStorage) and sets `data-blur`, `data-wash`, `data-light`, `data-motion` on `<html>`. `useGlass()` reads and changes them. `<GlassStage>` makes `<main>` refractable for floating glass above it (needs a flex column parent with fixed height; `<main>` scrolls).

Surfaces as classes: `glass` (floating controls), `glass-surface` (sheets, menus, alerts), `glass-prominent` (one primary action), `glass-wash` (the colour field glass needs behind it), `ui-group` (grouped rows), `card-material`.

| Component | Main props |
|---|---|
| `Button` | `variant` (`primary`/`secondary`/`ghost`/`danger`/`chip`), `size` |
| `Toggle`, `ToggleRow` | `checked`, `onChange`, `label` / `title`, `sub` |
| `GlassSlider` | `value`, `min`, `max`, `step`, `onChange`, `ariaLabel` |
| `Segmented` | `label`, `value`, `options`, `onChange` |
| `Select` | `value`, `options`, `onChange`, `label` |
| `MenuButton` | `label`, `icon`, `items`, `align`, `placement` |
| `Modal` | `onClose`, `variant` (`center`/`sheet`/`fullscreen`), `dirtyGuard`, `morphFromPress` |
| `GrabSheet` | `onClose`, `title`, `children` (drag to dismiss) |
| `ConfirmSheet` | `title`, `message`, `confirmLabel`, `onConfirm`, `onCancel`, `tone` |
| `HoldButton` | `onConfirm`, `holdMs`, `onShortPress` (hold to confirm a destructive action) |
| `ListRow` | `leading`, `title`, `meta`, `trailing`, `onClick`, `chevron`, `selected` |
| `SectionHead`, `SectionLink` | `title`, `sub`, `action` |
| `Card` | `elevation`, `interactive` |
| `Tag`, `AiMark`, `Alert`, `EmptyState`, `Stat` | small display parts |
| `NumberStepper`, `Stepper`, `TickScrubber`, `ClockRange` | numeric and time input |
| `DatePicker`, `DateField` | `value`/`selected`, `onChange`/`onSelect`, `locale` |
| `ReadBlock`, `ReadInline`, `LoadGate`, `Skeleton*`, `Group*` | loading / empty / failed states |
| `ThinkingTrace` | `steps`, `running` — an agent's working steps |
| `Input` | native input with the field style |

User-facing copy is English and every string is a prop.

### shadcn

Each component is also a registry item, so it can be copied into a project and edited:

```bash
npx shadcn add https://penguinslab.github.io/vitreo/r/segmented.json
```

Dependencies between items are full URLs, so no `components.json` setup is needed. Every item also brings `styles/vitreo.css`; import it once from the global CSS.
