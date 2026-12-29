# snow-seasons

[![build](https://github.com/CodeLit/snow-seasons/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeLit/snow-seasons/actions/workflows/ci.yml)
[![tests](https://github.com/CodeLit/snow-seasons/actions/workflows/test.yml/badge.svg)](https://github.com/CodeLit/snow-seasons/actions/workflows/test.yml)
[![coverage](https://img.shields.io/badge/coverage%20gate-lines%2090%25%20%C2%B7%20branches%2085%25-brightgreen)](vitest.config.ts)
[![npm](https://img.shields.io/npm/v/snow-seasons)](https://www.npmjs.com/package/snow-seasons)
[![license](https://img.shields.io/npm/l/snow-seasons)](LICENSE)

**[Live demo and playground](https://codelit.github.io/snow-seasons/)**

![Snow piled on the headings, melting under the cursor and under a text selection, then the page turning to Halloween leaves and back](docs/demo.gif)

Seasonal effects for any site: plain JavaScript, React, Next.js, Vue and Nuxt. Add one line and the page gets falling snow and a garland in late December, bats and pumpkins at Halloween,
hearts on Valentine's Day, petals at Easter and confetti for Carnaval. Outside those dates it does nothing and downloads nothing.

The flakes settle on the tops of your headings and build small drifts, up to 4 px high (`pileMax` raises that, up to no limit): snow at Christmas, leaves, hearts, petals or
confetti in the other seasons. The flakes glide round the mouse
cursor and hold still the moment you grab the page.

It is built on [tsParticles](https://github.com/tsparticles/tsparticles). The layer lets every click and tap through, so nothing you
have built needs to change.

## Install

```sh
npm install snow-seasons
```

`react` and `vue` are optional peer dependencies, needed only for `snow-seasons/react` and `snow-seasons/vue`. tsParticles (`@tsparticles/engine` and `@tsparticles/slim`, pinned
to 4.6.0) comes with the package.

## Use it

### Plain JavaScript

No build step: import it from a CDN as a module. Outside the season dates it does nothing and downloads nothing.

```html
<script type="module">
  import { createSeasonFx } from 'https://esm.sh/snow-seasons'

  const fx = createSeasonFx({ density: 1.5 })
  fx.setIntensity(0.8) // more flakes, added live, nothing restarts
  fx.setMuted(true) // fades out; unmuting returns to 0.8. Both are remembered
  fx.setOptions({ speed: 2 })
  // fx.destroy() removes the layer
</script>
```

With a bundler it is the same call: `npm install snow-seasons`, then `import { createSeasonFx } from 'snow-seasons'`.

A static site without a bundler or import map can load the self-contained build, with tsParticles inside (the engine stays a lazy chunk beside it, in `dist/bundle/`; serve the whole `dist/` folder):

```html
<script type="module">
  import { createSeasonFx } from '/node_modules/snow-seasons/dist/snow-seasons.bundle.js'
  createSeasonFx()
</script>
```

### React

```tsx
import { SeasonFx } from 'snow-seasons/react'

export default function App() {
  return (
    <>
      <SeasonFx />
      <Page />
    </>
  )
}
```

`<SeasonFx>` takes the options below as props and renders nothing. A switch for your visitors: keep `intensity` and `muted` in state,
or call the controller that `useSeasonFx(options)` returns once mounted.

```tsx
import { useState } from 'react'
import { SeasonFx } from 'snow-seasons/react'

const [intensity, setIntensity] = useState(0.5)
const [muted, setMuted] = useState(false)

<SeasonFx intensity={intensity} muted={muted} onChange={(s) => (setIntensity(s.intensity), setMuted(s.muted))} />
```

Next.js (App Router): the entry carries `'use client'`, so it can be imported straight into a server component such as `app/layout.tsx`.
It does all its work in an effect, so server rendering outputs nothing and nothing mismatches on hydration.

```tsx
// app/layout.tsx
import { SeasonFx } from 'snow-seasons/react'

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SeasonFx />
        {children}
      </body>
    </html>
  )
}
```

### Vue

```vue
<script setup>
import { SeasonFx } from 'snow-seasons/vue'
</script>

<template>
  <SeasonFx />
</template>
```

A switch for your visitors is one `v-model` away. The choice is kept in `localStorage`.

```vue
<script setup>
import { ref } from 'vue'
import { SeasonFx } from 'snow-seasons/vue'
const intensity = ref(0.5)
const muted = ref(false)
</script>

<template>
  <SeasonFx v-model:intensity="intensity" v-model:muted="muted" />
  <input v-model.number="intensity" type="range" min="0" max="1" step="0.05" aria-label="Snow" />
  <button @click="muted = !muted">{{ muted ? 'Snow on' : 'Snow off' }}</button>
</template>
```

### Nuxt

Put the component in `app.vue` (or a layout). It does all its work in `onMounted`, so it is safe during server rendering; wrapping it
in `<ClientOnly>` is optional.

```vue
<script setup>
import { SeasonFx } from 'snow-seasons/vue'
</script>

<template>
  <SeasonFx />
  <NuxtPage />
</template>
```

## Options

The Vue component takes these as props. `createSeasonFx(options)` takes the same keys, plus the three marked *core*.

| Option         | Type                                                          | Default             | What it does                                                                                       |
| -------------- | ------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------- |
| `intensity`    | `number` (0 to 1)                                             | stored level, `0.5` | A volume knob for the flake count, the fall speed above `0.5` and how fast snow piles up. `0.5` is the reference look. Changes apply live: flakes are added or removed, nothing restarts. `0` mutes. Bind with `v-model:intensity`. |
| `muted`        | `boolean`                                                     | stored, `false`     | Fades the effect out over 0.8 s and back in at the remembered intensity. Raising `intensity` above 0 while muted unmutes. Bind with `v-model:muted`. |
| `season`       | `'christmas' \| 'halloween' \| 'valentine' \| 'easter' \| 'carnaval' \| 'off'` | by date | Forces a season, or `'off'`. Without it the local date decides.                      |
| `seasons`      | `Season[]`                                                    | all five            | The seasons that may start by date. A season left out has no effect on its days (the next matching one starts instead); `season` and the URL override still win. `[]` means none by date. |
| `zIndex`       | `number`                                                      | `40`                | `z-index` of the flake layer. It never takes the pointer.                                           |
| `urlOverride`  | `boolean`                                                     | `true`              | Honour `?season=<id>` and `?season=off` in the URL; `?snow=1` means Christmas, `?snow=0` off.       |
| `storageKey`   | `string`                                                      | `'seasonFx'`        | The `localStorage` key of the saved intensity and mute.                                                    |
| `tokens`       | `{ snow?, snowRim?, snowEdge?, glow?, bat?, pumpkin?, pumpkinFace?, dusk? }` | read from CSS       | Colours. A missing one is read from the CSS custom properties below.                               |
| `density`      | `number`                                                      | `1`                 | Multiplies the number of particles, on top of `intensity`.                                                                |
| `size`         | `number`                                                      | `1`                 | Multiplies particle size.                                                                          |
| `flakes`       | `FlakeKind \| FlakeKind[]`                                    | `'mixed'`           | The Christmas flake shapes: `'round'`, `'simple'`, `'lace'` (six outlines), one of `'lace-1'` to `'lace-6'`, a list of these, or `'mixed'` for all eight. |
| `speed`        | `number`                                                      | `1`                 | Multiplies fall speed.                                                                             |
| `cursor`       | `boolean`                                                     | `true`              | Flakes glide round the mouse and lean with it. Mouse and trackpad only.                            |
| `area`         | `'page' \| 'band'`                                            | `'page'`            | `'band'` keeps the effect in a strip at the top of the page: flakes fade in at its top and are gone before its bottom edge, so nothing crosses the text below. Piles are off in a band. |
| `bandHeight`   | `number`                                                      | `240`               | Height of the band in CSS px. The flake count follows the band's share of the viewport.            |
| `bandAnchor`   | `string`                                                      |                     | A CSS selector: the band starts at the top of that element instead of the top of the page.         |
| `garland`      | `boolean \| string`                                           | `true`              | A string of lights along the top edge at Christmas. A CSS selector hangs it inside that element instead. See [Garland](#garland). |
| `piles`        | `boolean`                                                     | `true`              | Pieces settle on headings: snow at Christmas, leaves, hearts, petals or confetti in the other seasons (bats and pumpkins do not rest). |
| `snowballs`    | `boolean`                                                     | `false`             | Press on a heading's or roof's snow and drag to scoop a snowball; let go to throw it. See [Snowballs](#snowballs). Christmas piles only, so it needs `piles`. |
| `melt`         | `boolean \| 'click' \| 'hover' \| MeltTrigger[]`              | `true`              | What melts snow. `'click'`: a click or tap on a flake melts it (0.4 s) and a new one falls in. `'hover'`: flakes and piled snow under a fine pointer. `'select'`: selecting a heading's text melts the snow on the selected letters, and only those. `true` and `'click'` mean `['click', 'select']`, `'hover'` means all three, `false` none; an array picks exactly those. A drag melts nothing; the click still reaches the page. |
| `keepPiles`    | `false \| 'session' \| 'local'`                               | `'session'`         | Piled snow survives a reload: kept per tab (`'session'`) or across visits (`'local'`), for 24 hours, only in the same season, at most 50 KB. A heading is found again by its `id`, or its tag and text, on any page of the site, and in a single-page app when its section comes back. Melted snow stays melted. `false` keeps nothing. |
| `roofs`        | `string`                                                      | none                | Which boxes (cards, panels) get a snow roof on their top edge. Christmas only. See Roofs.          |
| `pileSelector` | `string`                                                      | `'main h1, main h2'` | Which elements the snow piles on. An empty string turns piles off.                                |
| `pileMax`      | `number \| 'infinite'`                                        | `4`                 | How high a heading's snow piles, in CSS px. `0` leaves the headings bare (a roof keeps its own default). A roof holds the same amount more. `'infinite'` lets it rise as high as its element is tall, never past the top of the viewport. Christmas only. |
| `date` *core*  | `Date`                                                        | now                 | The date to resolve the season for.                                                                |
| `onChange` *core* | `(state: { intensity: number; muted: boolean }) => void`   |                     | Called when either changes. The component emits `update:intensity` and `update:muted` instead.     |
| `loadEngine` *core* | `() => Promise<Engine>`                                  | tsParticles         | Replaces the dynamic import of tsParticles. Meant for tests.                                       |

Melting, for example: no selection melting, or melting only under the pointer.

```js
createSeasonFx({ melt: ['click'] })
createSeasonFx({ melt: ['hover'] })
```

**Fall speed.** Snow falls at about 60 px/s on screen at the default `intensity` (mean over 10 s on a 1728 px wide display), calm enough to read
through. Raising `intensity` to 1 speeds it up to about 209 px/s as well as doubling the count; below 0.5 only the count drops. The other
seasons use the same scale and fall slower than snow (about 20 to 35 px/s at the default). `speed` multiplies all of it.

Changing `density`, `size`, `flakes`, `speed`, `cursor`, `piles`, `pileSelector`, `pileMax`, `roofs`, `area`, `bandHeight`, `bandAnchor` or `season` restarts the effect in place (`garland` alone only rehangs the garland). Changing `tokens`
recolours it and keeps the flakes where they are.

The component also exposes `setIntensity(v)`, `setMuted(on)`, `refreshTokens()` and `container()` (the live tsParticles container, for diagnostics).

### Seasons

| Season     | Window (local date)                                   | Look                               |
| ---------- | ----------------------------------------------------- | ---------------------------------- |
| Christmas  | 20 Dec to 7 Jan                                       | eight flake shapes, two depths, a garland along the top |
| Halloween  | 25 Oct to 1 Nov                                       | flapping bats and jack-o'-lanterns among tumbling leaves, an orange glow at the bottom and a faint dusk at the top |
| Valentine  | 10 to 14 Feb                                          | filled hearts in pinks and reds, upright with a slight tilt |
| Easter     | Good Friday to Easter Monday                          | pastel blossoms and notched petals, tumbling |
| Carnaval   | Easter minus 50 to minus 46 days                      | confetti squares, dots and curled streamers, tumbling, in green, yellow, blue and pink |

Easter comes from the Meeus/Jones/Butcher computus. Where windows overlap (Carnaval and Valentine in some years) the order is
Carnaval, Easter, Valentine, Halloween, Christmas. A season is resolved when the effect starts; it does not flip at midnight on a page
left open.

To run only some of them, list those:

```js
createSeasonFx({ seasons: ['christmas', 'halloween'] }) // nothing at Valentine, Easter or Carnaval
createSeasonFx({ seasons: { except: ['halloween', 'valentine'] } }) // all the others
```

A season you force with `season` or `?snow=1` ignores the list. An unknown name logs a warning and is ignored. A site that drops the query string before the effect starts (a redirect, a router) passes the season itself: `season: 'christmas'`, or `<SeasonFx season="christmas" />`.

## Garland

At Christmas a 10 px string of lights hangs along the top edge of the screen (below `env(safe-area-inset-top)`): a pine wire with red, gold,
green and blue bulbs, drawn with CSS backgrounds, still. It takes no clicks, comes and goes with mute and the season, and is left out under
reduced motion. Its `z-index` is `zIndex`. To hang it under your top bar or inside it, name the element:

```js
createSeasonFx({ garland: '.app-header' }) // along the top of that element
createSeasonFx({ garland: false }) // no garland
```

The element should be positioned; a `static` one is made `position: relative` while the garland hangs in it. It is looked up when the
garland is hung, so it has to be on the page by then. Colours, each with its own default on light and dark pages:

```css
:root {
  --season-garland-wire: #14532d;
  --season-garland-red: #c62828;
  --season-garland-gold: #d99a00;
  --season-garland-pine: #1b7f3b;
  --season-garland-brand: #2563eb; /* your brand colour */
}
```

## Theme tokens

The flakes and the glow take their colours from four CSS custom properties on `<html>` (`--season-snow`, `--season-snow-rim`, `--season-snow-edge` and `--season-glow`). Define them for light and dark and the flakes follow your theme.

```css
:root {
  --season-snow: #ffffff;                       /* flakes: always wins over the automatic choice */
  /* --season-snow-edge: the soft shadow under the heading piles; left out, it is the snow colour a little deeper */
  --season-glow: rgba(249, 115, 22, 0.28);      /* Halloween glow along the bottom edge */
}
:root[data-theme='dark'] {
  --season-snow: #f8fafc;
  --season-glow: rgba(249, 115, 22, 0.35);
}
```

Halloween's own pieces take `--season-bat`, `--season-pumpkin`, `--season-pumpkin-face` and `--season-dusk` (the tint falling from the top;
`transparent` turns it off). Left out, each has a default for light and for dark pages: deep purple bats by day and violet ones by night,
orange pumpkins with a dark face that glows yellow in the dark.

A changed `class`, `style`, `data-theme` or `data-color-mode` attribute on `<html>`, and a change of the system colour scheme, are noticed
on their own. If your theme switch works another way, call `refreshTokens()`. A theme change recolours the flakes in place: the container
is rebuilt and each flake is put back where it was, so the snow does not jump.

Pass `tokens` to skip the CSS: `<SeasonFx :tokens="{ snow: '#fff' }" />`. Values are plain colours, not `var(...)`.

For your brand colours give `snow` a list (or a comma-separated `--season-snow`): each Christmas flake picks one at random. `snowRim`
(`--season-snow-rim`) is an optional list of edge colours in the same order, a thin line round each flake so white and pale flakes
still read on a light page. It works in page mode and in a band.

```vue
<SeasonFx area="band" :tokens="{ snow: ['#2563eb', '#7c3aed', '#fff'], snowRim: ['#1e3a8a', '#4c1d95', '#64748b'] }" />
```

Missing tokens fall back to `#f8fafc` (snow) and `rgba(249, 115, 22, 0.25)` (glow); a missing edge is the first snow colour mixed a fifth of the way to a cool blue, so white snow gets a pale grey-blue edge, never a dark stroke. On a light page (the library reads the background behind the middle of the screen) a missing `snow` is chosen from that background: pure white `#ffffff` with no rim or shadow where white shows on it (contrast against white of 1.4 or more, e.g. a grey or blue such as `#cbd5e1` or `#a9c8e8`), otherwise a pale sky blue `#b0def8` where that shows (1.3:1 or more, so on a white or nearly white page), otherwise a deeper ice blue `#8fc3ea` for the pale greys and blues in between. A pile is the first snow colour of the page, whichever way it was chosen, and its edge is that colour a little deeper (`--season-snow-edge` overrides it); under the automatic sky blue the pile is pale ice instead, `#cfe6f9` with an edge of `#a9d2ef`, because a pile in the flake blue reads as paint; a heading whose own background is lighter or darker than the page's gets the automatic choice for its background instead. `--season-snow` (or the `snow` option) always overrides the automatic choice, and the choice is made again when the theme changes.

### Where the layer sits

The layer is `position: fixed` at `z-index: 40` with `pointer-events: none`, so the flakes fall over your content, whatever opaque
backgrounds it has, and clicks go straight through. Pick another stacking level with `zIndex` (a modal that should stay clear of
snow gets a higher one than the layer).

## What it guarantees

- **Only in season.** Outside a window nothing runs and tsParticles is never downloaded. `?season=<id>` or the `season` prop overrides the date.
- **Reduced motion.** Under `prefers-reduced-motion: reduce` there is no effect, and the query is followed live. Switching off is instant then, with no fade.
- **Hidden tab.** The animation pauses when the tab is hidden and resumes when it is shown.
- **Never in the way.** The layer is `pointer-events: none` and `aria-hidden`. The pile canvases are too.
- **A proper off switch.** Off fades flakes and piles out over 0.8 s and destroys the container. On creates it again and fades it in. Quick
  off, on, off, on always ends in the right state, and after off then on the flakes are back.
- **The cursor never fights the page.** Flakes react to the pointer only with a fine pointer (mouse, trackpad). The reaction is held off while
  a pointer button is down, during a native drag, during wheel, ctrl+wheel zoom, pinch gestures and scroll, and returns 250 ms after the last
  wheel or scroll event. Touch screens never get it.
- **Piles stay still while you move the page.** They do not land, rebuild or redraw during a drag, zoom or scroll. A heading is rebuilt only
  when its text, font or size changes. Headings with no box (hidden panels) are skipped.
- **One registration.** tsParticles takes its plugins once. Restarts only load and destroy containers; they never register again.

## Controls

`<season-controls>` is a button that switches the effect off and on, and a slider for how much of it, like a volume control. Add it
where you want it in the page:

```html
<season-controls></season-controls>
<script type="module">
  import { createSeasonFx } from 'snow-seasons'
  import { defineSeasonControls } from 'snow-seasons/controls'

  createSeasonFx()
  defineSeasonControls()
</script>
```

- It attaches to the newest `createSeasonFx()` (the `<SeasonFx>` component makes one too), also when that is created after the element. To drive another one, set `el.fx = instance`.
- The level and the mute are the instance's own, so they are stored under its `storageKey`; nothing else is kept. A site that already stores them under its own key keeps working: pass the same `storageKey` to `createSeasonFx`.
- It shows only while a season is due, and hides under reduced motion, so a page out of season has no dead button.
- With a mouse the slider opens on hover or keyboard focus and the button switches the effect; with a finger the button opens the panel, which has its own switch. Escape closes it. Targets are 44 px, and the panel opens toward the side with room, and away from a fixed or sticky bar that would sit under it. It is shown in the top layer (Popover API), so the page's own z-index or stacking contexts cannot cover it.
- Colours: the button takes the page's text colour (`--season-controls-color`); the panel follows the background behind it, light or dark, and `--season-controls-panel-bg`, `--season-controls-panel-color`, `--season-controls-border` and `--season-controls-accent` override it.
- Labels come in 16 languages (the credit speaks the same ones) and follow `<html lang>` like the credit; the markup is built without `innerHTML`, so it works under `require-trusted-types-for 'script'`.
- With a plain page and no bundler, `import { createSeasonFx, defineSeasonControls } from 'snow-seasons/bundle'` has both.

In Vue, tell the compiler the tag is a custom element (`isCustomElement: (tag) => tag === 'season-controls'`); in React, `<season-controls />` works as is after `defineSeasonControls()`.

## Accessibility

- Respects `prefers-reduced-motion` and follows it live.
- Decorative only: `aria-hidden`, no focusable elements, never captures pointer events, so links and text selection work through it. The one exception is a press that starts on a pile of snow when you have set `snowballs: true`: it scoops a [snowball](#snowballs).
- Pauses in a hidden tab instead of burning CPU.
- Pointer reaction is mouse and trackpad only. Touch screens get the falling snow without the hover logic.
- The off switch and the amount slider are `<season-controls>` (next section): offer it.

## Size

Measured with `npm run size` (gzip, minified):

| What                                          | Size         | When it loads                    |
| --------------------------------------------- | ------------ | -------------------------------- |
| snow-seasons core (dates, looks, piles, gate)    | 18.0 kB      | with your app                    |
| tsParticles engine, slim bundle and roll updater, 13 chunks | 71.5 kB | only inside a season window |
| Bat and pumpkin shapes                        | 0.9 kB       | only inside a season window      |
| Snowflake outlines                            | 6.0 kB       | only for Christmas               |
| Icons and shapes of the other seasons         | 1.9 kB       | only in those seasons            |

## Heading piles

Each matching heading is painted once on an offscreen canvas where the browser laid it out, so wraps, fonts, letter spacing and
`text-transform: uppercase` are followed. A flake that reaches a glyph pixel from above settles there and respawns at the top, so the
number of flakes stays constant. The pile is a canvas inside the heading, so it scrolls with the text. The heading gets
`position: relative` while the effect runs, and its own value back when it stops.

A pile takes its colour from what is behind its own heading, not from the page: a white heading on a dark band gets the light pile and the next heading on a white page gets the slate one. The colour is the first painted background above the heading; for a band painted with an image or a gradient put `data-snow-tone="dark"` (or `"light"`) on the heading or its band. The flakes keep the page-level choice.

The Christmas pile is the snow colour. Its edge is a `drop-shadow` in `--season-snow-edge`. In the other seasons the drift is a row of the
season's own pieces (maple leaves and leaves, hearts, flowers and petals, confetti and ribbons), tilted at random but the same on every redraw.

## Snowballs

Press on the snow of a heading or a roof and drag: the snow around the press comes away as a ball that follows the pointer. Let go and it is
thrown with the speed of the drag, falls under gravity and bounces off the headings and roofs (off the letters, not the empty line box) and the
edges of the screen. A ball picks up the snow it passes over, up to 72 px across, and melts away a few seconds after it lies still; two balls
that meet hard burst into crumbs that fade. It works with a mouse and with a finger, takes its colours from the pile it was scooped from and the
snow edge token, and is off under `prefers-reduced-motion`, in a band and in the other seasons. It is off until you set `snowballs: true`, so an update changes nothing on a page that has not asked for it.

Only a press on the snow itself starts a scoop, and only once the pointer has moved more than 6 px; a click on a heading stays a click, and the click that ends a scooping drag is swallowed once, so a heading inside a link does not navigate. While such a
press is down the page cannot select text or start a native drag from it, and a finger on the snow does not scroll the page. Nothing else on the
page is stopped.

## Roofs

`roofs: '.card'` puts a thicker drift on the top edge of every matching box. It follows the rounded corners, hangs a few pixels
over the sides, grows in about twenty seconds in the open (a heading above catches the flakes over its text, so a card under it takes two to four times longer) and leaves a few short icicles at the ends. Every so often a chunk of a full roof
breaks off and falls, and a few flakes burst up where it lands. The `melt` and `keepPiles` options apply to roofs too. Roofs are
snow only; in the other seasons the option does nothing.

## Deeper snow

`pileMax: 0` leaves the headings bare; roofs keep their own default of 10. `pileMax: 24` lets the drifts on headings rise to 24 px, and the roofs 20 px more than their default of 10. `pileMax: 'infinite'` has no number: a pile rises
as high as its element is tall and never past the top of the viewport, so a page can keep snowing until it is buried. The cost does not grow with the height: a pile
is drawn as one curve over its columns, a few times a second at most. Snow stands no steeper than 45 degrees, so a narrow ledge such as the top of a letter holds a low mound, never a tower. Kept piles (`keepPiles`) restore up to 10 px, as before.

## Development

```sh
npm ci
npm test                 # vitest, at most two workers
npm run typecheck
npm run build            # dist/, with .d.ts and the self-contained bundles
npm run demo             # the playground at http://localhost:5173
npm run size             # the gzip numbers above
```

`scripts/evidence.mjs` drives the demo in headless Chromium and prints the numbers behind the guarantees (flakes near a parked cursor
with the button free and held, flake count after off then on, pile pixels during a drag, frames per second). It needs a
`playwright-core` install; see the header of the script.

Releasing: bump `version` in `package.json` and put the version's entries in `CHANGELOG.md` (every user-visible change gets its line in
the same commit as the change). When `main` is green, CI tags that commit and publishes: the `publish` workflow runs after `tests` and
`build` pass, skips a version that is already tagged, fails on a CHANGELOG section with no entries, then runs typecheck, tests and build,
publishes with `npm publish --provenance` (npm trusted publishing) and opens a GitHub release from the CHANGELOG section.
`task release` does the same check and tags by hand (`scripts/release.sh`); a pushed `v*` tag starts the same publish.
The very first publish is manual, because the trusted publisher can only be set up once the package exists.

## Credits

- [tsParticles](https://github.com/tsparticles/tsparticles) (MIT) draws the particles.
- The heading piles follow an idea from [Catchy snow text and elements](https://codump.github.io/code/catchy-snow-text-and-elements) by
  codump, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): a hidden collision mask of the text, where a flake that
  reaches a glyph pixel stays. The code here is written from scratch, and the algorithm is adapted: columns, a capped height and a
  landing line instead of a pixel-exact mask.
- The hearts and blossoms, and the bat on the header control, are filled icons from [Tabler Icons](https://github.com/tabler/tabler-icons) (MIT); the falling bats, pumpkins, leaves, petals and confetti are drawn here.
- The handwriting font in the package is [Caveat](https://github.com/googlefonts/caveat) by The Caveat Project Authors, under the
  [SIL Open Font License 1.1](src/caveat-OFL.txt); the licence ships beside the font in the package.
- The standalone bundles inline tsParticles (MIT); its licence, with the Tabler Icons one, ships in `dist/THIRD-PARTY-LICENSES.txt`.
- The six snowflake outlines are from [magic-snowflakes](https://github.com/hcodes/snowflakes) 7.1.0 by hcodes (MIT).

## License

[MIT](LICENSE)
