A landing-page language built on Liquid Glass. It uses the material in two opposite ways: frosted glass cards over a coloured field, and small clear glass controls that refract plain content scrolling underneath. It keeps both as two grades of one material and says when each is allowed.

This is a style reference with exact values.

## The one rule

Glass is a layer, never a ground. Content sits on `ground`; colour comes from the backdrop; glass floats above both. If a section has no colour or imagery behind it, it gets no glass: use `ground-raised`.

## Two grades

- **Regular** (`lg`): `glass-regular-fill`, `blur-regular` 24px, `sat-regular` 180%, `glass-bevel`, `radius-card`. For surfaces that hold reading text: bento cards, a product window, a pricing card. Only over a backdrop.
- **Clear** (`lg lg--clear`): `glass-clear-fill`, `blur-clear` 8px (2px, `blur-clear-icon`, when it holds only an icon), `sat-clear` 110%, `glass-float`, `radius-pill`, plus edge refraction where the browser allows it. For floating controls up to 64px tall: the nav, the dock, a secondary button, a round icon button. A label on Clear glass is `small` (14px/500) or larger and at most three words.
- **Thin** (`lg lg--thin`): decorative lenses only. Nothing a reader needs.

Never stack glass on glass. Inside a Regular card, nested rows are `lg-chip` (`glass-chip-fill`, `blur-chip`, `radius-chip`), not another card.

## Legibility

- Text on glass is `glass-ink`; secondary text is `glass-ink-muted`. `text-muted` and `accent` are for `ground` only.
- The contrast figures in the tokens assume the backdrop stays inside the four `backdrop-*` colours of the same theme. A photo or video behind glass needs a scrim first: darken or lighten it until the glass fill alone gives 4.5:1.
- Clear glass switches tuning with what is under it. Light tuning is safe everywhere (6.7:1 even over `#0b0e11`); dark tuning falls to 4.3:1 over white. Set `data-theme="dark"` on the control while a dark section is beneath it, and change it in one step, not per frame.
- Refraction runs only in Chromium (`backdrop-filter: url()`); Safari, iOS and Firefox show the same control frosted. Design the frosted state first. Refraction is a bonus and must never carry meaning.
- Honour `prefers-reduced-transparency` (fill goes opaque, blur off), `prefers-contrast: more` (fill 92%, rim in `currentColor`) and `forced-colors` (1px `CanvasText` border).

## Real refraction: the stage

CSS glass only blurs. To make glass bend what is under it, put the section on a **stage**: one WebGL2 canvas that paints the backdrop mesh and the section's own type, and treats every glass element on it as a lens. The shader is the one vitreo ships (edge band refraction, chromatic split of 2.4px, a rim light). It runs in Safari and on iOS, which the SVG method does not.

- **What goes on a stage.** The hero, one statement, the bento panel, the closing panel. Not the whole page: steps, stats and FAQ stay opaque so the eye can rest.
- **Ink.** Text that glass may pass over is painted into the stage's texture at the exact position of its DOM element, and the DOM text is made transparent (still selectable, still read by screen readers). Text that sits on a glass surface stays DOM.
- **Lens settings.** Bevel = min(22px, short side / 2.6) times a per-lens factor (1 for cards, 1.4 to 1.6 for ornaments); refraction offset = bevel times 1.25; frost 0 to 1px for ornaments and the magnifier, 4 to 8px for labelled controls, 10 to 14px for cards.
- **Ornaments.** Two to four empty Thin glass shapes (disc, pill, squircle) that drift over the headline and can be dragged. They exist to show the bending; hide all but one on phones and never park one over body text.
- **Magnifier.** A round lens with 1.45 magnification that drifts slowly across the statement and can be dragged. No glass follows the pointer: a lens stuck to the cursor reads as a gimmick and covers what the reader is aiming at.
- **Liquid merge.** Free-floating pieces (ornaments, the magnifier) are not drawn one by one. Their rounded-box distances are combined with a smooth minimum (radius 30px) into a single field, so two pieces that come within about 30px grow a bridge and share one rim, and pull apart again when they separate. Keep one small drop drifting in and out of a larger piece so the fusion is visible without any input. Up to ten liquid pieces per stage; their CSS fill and shadow are switched off because the shader draws them.
- **Cast shadow.** The liquid field darkens the scene by 12% in a soft band offset 12px downward, so floating glass sits above the page.
- **Jelly.** A dragged piece stretches along the drag (up to about 1.5 times, thinning on the other axis) and settles with an underdamped spring (stiffness 210, damping 13). A press adds a small swell before the drag starts.
- **Press swells.** Glass links on a stage grow to 1.07 while pressed and return on the spring easing; cards to 1.012. Solid buttons keep the 0.97 press.
- **Glass thumb.** A slider's thumb is a small clear drop (34 by 24px, magnification 1.25). While held it swells to about 1.7 times and its tint drops to 12%, so the track shows through it bent. The native thumb is hidden; the native input keeps keyboard and screen-reader behaviour.
- **Glass switch.** A 64 by 32px track with a clear drop (42 by 38px, magnification 1.15) as the thumb. The drop overhangs the track by 3px, slides on the spring easing and widens to 1.3 while pressed. Off track: text colour at 55%; on track: `accent`.
- **Playground.** One stage holds a sandbox and its control panel. Pieces can be dragged, thrown (velocity capped at 42px per frame, wall restitution 0.62), added by pressing an empty spot (nine at most) and pulled down by a gravity switch; a weak push keeps fused pieces from collapsing into one point. The panel drives the liquid uniforms live: refraction 0 to 90px, rim width 6 to 70px, dispersion 0 to 12px, magnification 1 to 2.2, frost 0 to 16px, merge radius 1 to 90px. Busy underlays (type, grid) are clipped to the sandbox so nothing detailed sits under the controls. A stage takes up to ten liquid pieces and eighteen ordinary lenses.
- **Split, gather, ripple.** In the playground a piece pressed twice within 0.34s parts into two at 0.72 times the size (down to about half, nine pieces at most). Holding an empty spot for 0.24s pulls every piece toward the finger; a short press adds a piece. A press also sends out one ring of bending (amplitude 9 to 16px, 380px per second, gone in 1.6s, four rings at most per stage). Rings are off under reduced motion.
- **Kit.** Eight handled parts share one stage at mesh strength 0.6: a tab bar whose lens can be dragged and settles on the nearest tab; a slide control that opens past 60% of its track; a dial that sets a disc's magnification (1.0 to 2.2) with a liquid drop as its pointer; a stepper whose count is a row of drops spaced closer than their width; a button that swells to 1.7 times over 1.4s of holding, then lets go; a sheet with three detents whose frost rises from 4 to 14px with its height; a pad whose puck is added to the light direction of every stage; a stack of three cards swiped past 70px. Each part also works from the keyboard.
- **Labels under a lens.** A label that a lens passes over is ink, and nothing above it may tint more than 10%: the bar or track is an outline (text colour at 55%, 1.5px), not a filled chip, and the lens fill is 10%. Use a bevel factor of 0.6 to 0.7 there so the middle of the lens stays flat and the label stays readable.
- **Glass on glass.** A stage draws in two passes. The first draws the scene and every lens that has no lens above it in the DOM, into a texture. The second draws lenses nested inside another lens, and all liquid pieces, reading that texture. A drop that crosses a frosted card therefore bends the card's blurred image, not the sharp scene behind it. Sibling lenses that overlap still do not see each other. A stage with no nested lens and no liquid piece keeps a single pass.
- **Tinted pieces.** A liquid piece may carry one of the four backdrop colours (normalised to full brightness). Inside the merged field the colours are weighted by distance, so two fused pieces blend across the bridge. Tint strength 0.6; off by default.
- **Gravity is opt-in.** The switch sits in the playground's top bar and starts off. While on, pieces fall at 0.6px per frame squared; on a phone the tilt sets the direction, and the orientation sensor is subscribed only while the switch is on. Off under reduced motion.
- **Rejoin.** Two parted pieces laid over each other (centres within 0.3 of their combined width) become one, keeping area, after they have first moved apart.
- **More kit parts.** Pull to refresh (a drop stretches off an anchor and fires past 64px), a toast that drops in and leaves after 4s or on a 70px swipe, and a search button that widens into a field.
- **Fixed step.** Motion advances in 1/60s steps whatever the display's rate (at most 4 steps a frame); pieces are drawn interpolated between steps, and a dragged piece is drawn at the finger.
- **Controls as a sheet on phones.** At 900px and below the tuning panel lies over the bottom of the sandbox with one group open at a time; its fill is 80% so labels hold over the art, and the pieces and the plate are kept above it.
- **First-view hints.** Each kit part moves once, twice over 0.9s, in the direction it is handled, the first time 70% of it is in view. Touching the part cancels it. Off under reduced motion.
- **A piece passes over the heading.** In the hero the large piece rests outside the heading at both ends of its 17s drift and only crosses it. On phones the hero's pieces bend less (bevel 16, refraction 18).
- **Dock yields.** The section dock hides, and is inert, while a handled stage occupies the bottom band of the viewport.
- **Sound and buzz are opt-in.** One switch, off at first, enables short sine tones and vibration for split, rejoin, add, pop, and hard wall hits.
- **Thickness.** Liquid pieces carry a shade on the side away from the light and a band of reflected light inside the rim; their drop shadow falls away from the light.
- **Load.** When 45 frames average over 25ms, a stage that moves is first drawn every second frame; if frames still run long, resolution drops by 0.2, never under one pixel per CSS pixel. A stage where nothing moved is drawn every third frame, and under reduced motion only when something on it changed. The liquid field is evaluated only inside the box around the pieces. The sandbox and the kit run only while on screen, at most two steps a frame.
- **Focus ring.** 2px in the text colour (`#14181b` light, `#f2f5f7` dark), 2px offset; it holds 3:1 on every backdrop colour (lowest measured 4.25:1). A slider shows the ring on its thumb only.
- **Short landscape.** Under 480px of height in landscape, the tuning panel sits beside the sandbox as one scrolling column; lenses scrolled out of the panel are not drawn. The nav hides while the sandbox's top row is under it.
- **Reduced transparency.** Floating pieces are hidden and liquid pieces get a 1px outline, so an opaque surface never covers text.
- **Languages.** English is the source text and the key. Each language is a JSON dictionary from the English string to its translation, kept in `src/i18n.json`. The page picks `?lang=`, then the saved choice, then the browser's languages, then English; a switch in the nav (short code) and in the footer (full name) changes it by hand and remembers it. Text set by script goes through the same table. Latin languages set Figtree first; Chinese and Korean load their own Noto face only when chosen. The hero pieces rest outside the heading's measured width, so they follow each language's line length.
- **Materialize.** A stage's lenses arrive by raising refraction strength from 0 to 1 over 0.9s, not by fading opacity.
- **Grow from the button.** A menu opens by the button itself widening into the menu (0.34s, spring `cubic-bezier(.3, 1.25, .5, 1)`); items fade in 0.14s later and fade out first on close.
- **Sliding drop.** The selected segment is a small Clear lens that slides and stretches to the new segment, and swells slightly while pressed.
- **Light leans.** The rim light's direction shifts a little with the pointer position and with the scroll position (a slow sine over about 620px of scroll), so touch devices also see the rims change as the page moves.
- **Density control.** One slider from clear to tinted moves card fill (12% to 86% light) and frost (1 to 24px) together.
- **Text straight on the mesh.** `text` holds at least 4.8:1 on every backdrop colour in both themes. `accent` does not (1.9 to 3.4:1): on a stage, use accent only for 24px+ type and lower that stage's mesh strength to 0.4, and set eyebrows in `text`.
- **Fallbacks.** No WebGL2, or `prefers-reduced-transparency`: the stage shows the CSS backdrop and CSS glass, DOM text stays visible, the magnifier is hidden. `prefers-reduced-motion`: the mesh is still, ornaments do not drift or wobble, lenses arrive at full strength.
- **Fixed controls.** The nav and dock float over ordinary DOM where WebGL cannot reach. They stay CSS glass, with SVG edge refraction added in Chromium.

## Backdrop

- A mesh of two to four `backdrop-*` colours as soft radial fields on `ground`, slowly drifting. It lives in the hero and inside section panels, never across the whole page.
- Keep one colour dominant per panel. Do not put all four at equal weight.
- The backdrop is the only place hue appears. Type, buttons and lines stay neutral, with `accent` for at most one word or number per view.

## Type and copy

- `display` family (Figtree) at weight 500 with tight tracking (-0.04 to -0.045em) for Latin; `jp` (Noto Sans JP) at 700 for Japanese titles, 400 for body.
- Titles are short sentences with a full stop: "A little less doing. A lot more done." Two beats, the second pays off the first.
- Every section opens with a `label` eyebrow: a two-digit number, a slash, three or four words in caps ("02 / FROM SETUP TO SIGN-OFF"). Number only real sequences of sections.
- Buttons say the next step in two or three words: "Get started", "How it works". On Clear glass, three words at most. No emoji.

## Page pattern

1. **Floating nav.** One Clear pill, `control-height` tall, centred, 16px from the top, fixed. Wordmark left, three or four links, one `solid` button at the right end.
2. **Hero.** Backdrop mesh; centred Clear chip eyebrow, `display` title, `lead`, a `solid` button and a Clear button; a product window in Regular glass overlapping the bottom edge of the mesh.
3. **Statement.** Two or three `h2` lines on `ground`, no glass.
4. **Bento.** A `radius-panel` section with its own backdrop and four to six Regular cards on a 16px grid: two tall, two half, two wide. Each card has an `h3`, one `caption` line and a small piece of real UI built from `lg-chip` rows.
5. **Steps.** Full-bleed opaque cards (accent, solid, accent) that stack as they scroll, each with a number and one paragraph. No glass: this is where the eye rests.
6. **Stats.** Three opaque tiles with a `stat` figure and a `caption`.
7. **Pricing or proof.** Three `ground-raised` cards; the recommended one is the only Regular glass card, on a small backdrop.
8. **FAQ.** Rows on `ground-sunken`, `radius-chip`, plus sign at the right.
9. **Use.** Two `ground-raised` cards (`radius-card`, 1px `line`), each with an `h3`, one paragraph, one or more `ground-sunken` code blocks with a Copy button, and one `caption` note. No glass: readers stop here to copy commands. Then a `solid` and an outline button (text colour at 55%, 1.5px).
10. **Close.** One panel with backdrop, title left, one `solid` button. Then a dark footer with a very large wordmark.
11. **Dock.** A second Clear pill fixed at the bottom centre for the whole page: current section name and pager dots. Content slides under it; this is where refraction is seen.

## Motion

- Glass eases with a spring feel: 0.5s `cubic-bezier(.2, .9, .2, 1)` for size and position, 0.2s ease-out for light.
- Hover on glass moves a soft highlight to the pointer (`--x`, `--y`) and lifts nothing. Press scales to 0.97.
- The floating bar shrinks to its mark when the page scrolls down past 240px and returns on any upward scroll (0.45s, soft easing).
- The dock morphs its width to the label; the nav never changes size.
- The backdrop drifts on 18 to 30s loops. Under `prefers-reduced-motion` it is still.

## Iconography

1.5px-stroke line icons (for example Lucide) in `glass-ink` on glass and `text` on ground, 20px in controls. The plus and arrow glyphs in the previews are plain SVG drawn for this reference.

## Components

Static HTML with `components/bundle.css`: `Backdrop`, `GlassNav`, `Button`, `IconButton`, `GlassCard`, `GlassChip`, `Dock`, `Eyebrow`, `StatTile`, `PricingCard`, `FaqRow`. Set `data-theme` on any ancestor to switch tuning.
