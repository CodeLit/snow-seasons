# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.3.6] - 2026-12-31

### Added

- `flakes` option: the shapes of the Christmas flakes, `'round'`, `'simple'`, `'lace'` (the six outlines), one of `'lace-1'` to `'lace-6'`, a list of these, or `'mixed'` (the default). Colour, rim and contrast follow every shape. Also a `flakes` prop in the Vue component and the `FlakeKind` type. Changing it restarts the flakes in place. The default now adds a round and a plain flake to the six outlines.
- `pileMax: 0` leaves the headings bare. Roofs keep their own default.
- Demo: a Flakes tab with a tick box and a small preview for each shape (at least one stays ticked), holding the size slider that moved from Look. The pile height slider has a 0 stop. The choices are written into the code panel.

### Fixed

- The snow layer keeps the full width of the window when a script clears its `left`, as an editor overlay in a dev server does for every fixed element. The layer used to collapse to nothing wide, and the snow sat frozen or never showed.
- An unlimited pile no longer rises into towers on the narrow top of a letter: snow stands no steeper than 45 degrees, so a ledge holds a mound as wide as it is.

- Snow no longer runs down the side of a letter in a thin strip. A column at the foot of a wall (a step steeper than about 63 degrees, like the side of a round letter or the stem of an L) gets no snow and none is drawn there, also after a long fall and with an unlimited pile.
- A snowball no longer takes the snow of a lower letter when the press is on the taller letter beside it, or on the top of a rounded letter.

## [1.3.5] - 2026-12-27

### Fixed

- The garland carries the class `season-fx-garland` next to its `data-season-garland` attribute, so a probe by class finds it. It is hung on every load at Christmas, also when the particle engine never loads.
- Snowballs no longer take snow that is hidden behind a sheet or a player: a press there scrolls that layer as usual. The same goes for melting a pile by hovering over it.
- Snowballs start only on the snow, never on the letters under it: a swipe that starts on a heading's letters scrolls the page, and a mouse selection can start on their top.

## [1.3.4] - 2026-12-27

### Added

- A Christmas garland: a still 10 px string of lights along the top edge, below the safe area, on by default at Christmas. `garland: false` leaves it out and `garland: '.app-header'` hangs it inside that element. It goes with mute, the season and reduced motion, and takes its colours from `--season-garland-wire`, `-red`, `-gold`, `-pine` and `-brand`, with defaults for light and dark pages.
- Demo: a Garland switch, remembered like the other settings and written into the code only when off.
- `pileMax`: how high snow may pile up, in px (default 4) or `'infinite'` for as high as the element and the screen allow. It reaches roofs too, and is a prop of the Vue component.
- Demo: a Pile height slider, remembered like the other settings and written into the code only when changed.

### Changed

- Halloween looks like Halloween: bats flap and fly across the screen, a few jack-o'-lanterns sink among the leaves, the orange glow reaches higher and a faint dusk tints the top of the page. Colours come from `--season-bat`, `--season-pumpkin`, `--season-pumpkin-face` and `--season-dusk` (also `tokens`), with defaults for light and dark pages.
- Valentine's hearts stay upright with a slight tilt, so they read as hearts.
- Easter petals are notched blossom petals instead of ellipses.
- Carnival confetti has squares, dots and curled streamers, and more of it.
- Demo panel: split into four sections (Season, Page, Look, Code) with a switcher on top that remembers its choice. The panel is wider on large screens and sits above the snow, so no flake crosses the controls.

### Fixed

- Snow on a very light blue or grey page (such as `#d4e6f9`) was nearly invisible: when neither white nor sky blue shows on the page with at least 1.3:1, the default snow is a deeper ice blue, `#8fc3ea`. White on grey and blue mid-tones and sky blue on white are unchanged.
- Demo panel: at narrow widths the effect button no longer runs past its row, the code box shows its last line without a stray bar, and slider values such as 100% are not clipped, in all 12 languages.

## [1.3.3] - 2026-12-27

### Fixed

- A button, link or other small element in the middle of the screen no longer sets the tone of the page: the flakes follow the background of the element that covers most of the screen (else the body), so a saturated button on a white page no longer turns the snow white.

## [1.3.2] - 2026-12-27

### Changed

- On a near-white page the piles are pale ice (`#cfe6f9`, edge `#a9d2ef`) under the sky-blue flakes, not the same saturated blue; they still stand out from white. A `--season-snow` the page chose is never swapped.
- The default sky-blue flakes of a near-white page are paler, `#b0def8` instead of `#68ccfb` (1.4:1 on white, was 1.8:1), so the snow stays a background touch.
- The default snow of a light page is white only where it shows well: the background needs a contrast of 1.4 against white (it was 1.25), so a light grey such as `#e2e8f0` now gets the sky blue and `#cbd5e1` and darker keep white.
- Demo: the panel is compact enough to fit a 1440 by 900 screen without scrolling. The check boxes are toggle chips with a short label and the full text on hover, and the season list and "On by date" are one list: a chip previews its season, its calendar icon sets whether the date starts it.
- Demo: the install snippet has a TS tab next to Vue, React and JS; the tabs mark the active one with a line and blue text only.
- Demo: the page-colour swatches gain a lighter blue, and `#dbe2ec` moves to the grey row, where it belongs.
- Demo: the texts are rewritten in all 12 languages. They no longer say the layer sits behind the page, selecting letters melts only those letters, the colour note covers the automatic white or blue, and the Carnival and Valentine's names read as holidays.

### Fixed

- Demo: a click on a colour swatch copies its hex and keeps the tip on screen for a moment ("#bcd4ee · Copied"), so the value can be read; it used to vanish at the click. The tip is one shared bubble that follows the page theme.
- Demo: the panel no longer overflows a 320 px screen with a wide font: chip labels wrap, and the headings and the code tab row (which cut off the copy button) wrap too.
- README: the layer sits over the content and lets clicks through, and the colours come from four custom properties, not three.

## [1.3.1] - 2026-12-27

### Added

- Demo: a page background picker (blue, grey, white and dark swatches, or any colour). The text and the snow follow the colour.

### Changed

- The default snow on a light page is picked from the page behind it, not slate grey: pure white (no rim, shadow or halo) where white shows on that background, and a pale sky blue (`#68ccfb`, 1.8:1 on white, with a deeper blue edge) on a white or near-white page. Piles take the colour of the flakes, however it was chosen (the first colour of a list), with an edge of the same hue a little deeper (pale grey-blue for white), not the dark slate shadow; a heading on a background of the other tone keeps the automatic choice for that background. `--season-snow-edge` still overrides the edge. A site that sets `--season-snow` (or the `snow` option) keeps its flake colour. The demo's light theme has a light blue page (`#a9c8e8`, 1.7:1 for white snow) behind white cards, so white snow shows.
- `<season-controls>`: the Christmas button is a real snowflake (three axes turned by 60 degrees, each with a V branch near both ends, 1.5 stroke) instead of three bare lines that read as an asterisk. Muted, it is struck from the top left to the bottom right.
- The snow starts with the page: the engine is requested as soon as `createSeasonFx` runs, no longer after the `load` event and an idle moment (that wait was up to 2 s). The season and reduced-motion checks still run first, so out of season nothing is downloaded.
- Demo: the install snippet is one card with Vue, React and JavaScript tabs under the code and a copy button in its corner.
- Demo: the tab and share title is "snow-seasons by Codelit".
- Demo: every panel control survives a reload; the season is kept in the URL.

### Fixed

- Autumn (Halloween): a rolling leaf is never narrower than 35% of its size. It used to pass edge-on as a 1 px stroke for about 100 ms, around a seventh of the time. The roll is now a flip about the vertical axis that snaps over the edge-on stretch (a small updater next to `@tsparticles/updater-roll`).
- Autumn (Halloween): the leaf is a whole leaf with a stem. The icon it used had a cut-out vein that split it into two crescents at 6 to 15 px.
- Autumn, Valentine, Easter and Carnaval: the pieces lying on a heading are spaced one piece apart (every fifth column, not every third), so they no longer pile into tight clumps.
- Selecting text melts only the snow on the selected letters. It used to melt the whole heading's pile, however little of it was selected. The columns under each text rect of the selection melt (on a wrapped heading, only the selected line's), the others keep their snow, letters that leave the selection while you drag stop melting and snow can settle on them again, and a selection across two headings melts each over its own letters.

## [1.3.0] - 2026-12-27

### Added

- Snowballs. Press on the snow of a heading or a roof and drag to scoop a ball out of the pile; let go to throw it. It falls under gravity, bounces off the headings, roofs and the edges of the screen, grows up to 72 px as it rolls over more snow, and melts away once it lies still. Two balls that meet hard burst into crumbs that fade. Mouse and touch; off under reduced motion; coloured from the pile and the snow edge token. Opt in with `snowballs: true` (a Vue prop too): it is off by default, so nothing changes for a site that does not ask. With it on, a press on snow does not select text or start a native drag, and a finger on snow does not scroll the page; a plain click is untouched. The demo has it on. A drag that scooped snow does not also click the heading it started on, so a heading inside a link no longer navigates.

### Fixed

- `<season-controls>`: the panel is shown in the top layer (the Popover API), so no z-index or stacking context of the page can paint over it. Where the API is missing it stays in the flow of the control as before. It also opens upward, or downward, away from a fixed or sticky bar (a player bar, a header) that would sit under it, not only away from the screen edge.
- `keepPiles`: snow kept on a heading follows it from section to section. The key of a heading no longer holds the page path (its id, or its tag and text, numbered when several are alike), so a heading found on every page (a header brand, a nav title) keeps one pile across pages and links. A single-page app that swaps its headings without a reload is covered too: a pile is saved when its heading leaves the page and looked up when a heading is built, not read once at start. Piles stored by an earlier version are not reused and expire within a day.
- `<season-controls>` on a phone in Safari (WebKit): a tap outside the panel closes it, and a tap on mute while the slider has focus mutes instead of closing the panel first. Safari gives no focus to a tapped button and none to bare page, so the panel no longer depends on focus events for either; a press outside it closes it. Pinned by WebKit e2e tests (an iPhone 13 profile).

## [1.2.1] - 2026-12-27

### Fixed

- `<season-controls>`: the panel no longer runs off the screen on a phone. Its side and direction are chosen before it opens, against the layout viewport (`clientWidth`) and the visual viewport, so an overflowing panel could not widen the page and hide itself from the check. It opens to the left when there is no room on the right, and upward when there is none below, so a control in a bottom corner needs no move.
- `<season-controls>`: in Chromium with a mouse the second and later clicks were lost. A render replaced the icon under the pointer, Chromium fired `pointerenter` again, and that rendered again, about 90 times a second. The icon is now replaced only when the season or the switched-off state changes, and opening an open panel does nothing.
- `data-snow-tone` decides the colour of piles only. A band marked with it no longer turns the flakes dark or light too; their tone follows the page.

### Added

- Control and credit labels in Polish, Turkish, Hindi and Indonesian (16 languages in all).
- `dist/THIRD-PARTY-LICENSES.txt` also carries the licence of magic-snowflakes, whose snowflake outlines the package uses. The generator reads it from `licenses/magic-snowflakes.txt`.

## [1.2.0] - 2026-12-27

### Added

- `snow-seasons/controls`: `defineSeasonControls()` registers `<season-controls>`, a button that switches the effect off and on and a slider for the amount, like a volume control. It attaches to the newest `createSeasonFx()` instance (or `el.fx`), reads and writes the level and mute through it, so they are stored under that instance's `storageKey`, and shows only while a season is due. Hover or keyboard focus opens the slider with a mouse, a tap opens it on a touch screen; 44 px targets, aria labels, labels in 12 languages following `<html lang>`, light and dark, colours through `--season-controls-*` variables, no `innerHTML`. `snow-seasons/bundle` has it too. The demo shows it.
- `SeasonFx.on(listener)` reports every change of level, mute, season or options and returns a function that stops it; `SeasonFx.scheduled` is the season that is due even while muted.
- `data-snow-tone="light|dark"` on a heading or one of its ancestors tells the piles what colour is behind it, for bands painted with an image or a gradient.
- `dist/THIRD-PARTY-LICENSES.txt` carries the MIT licence of the tsParticles packages and Tabler Icons that the standalone bundles inline, plus the codump attribution. The build writes it (`scripts/licenses.mjs`) and it ships in the package.

### Fixed

- A heading's pile now takes its colour from the background behind that heading instead of the page: a white heading on a dark band of a light page got a slate pile that hardly showed. The flakes keep the page-level choice.

## [1.1.1] - 2026-12-26

### Added

- `snow-seasons/bundle` and `snow-seasons/credit/bundle`: self-contained ES modules with tsParticles inlined, for static pages with no bundler or import map (`<script type="module">import { createSeasonFx } from './node_modules/snow-seasons/dist/snow-seasons.bundle.js'</script>`). The engine stays a lazy chunk next to them in `dist/bundle/`, so nothing downloads outside a season.
- `?snow=0` switches the effect off, the mirror of `?snow=1` (`?season=off` still works).

### Fixed

- The flake layer sat at `z-index: -1`, which hid every flake behind an opaque background on `<main>`, a wrapper or a section (only a background on `<body>` let them through). It is now at `z-index: 40`, over the content, and still ignores the pointer. New `zIndex` option (Vue prop too) sets another level.
- `<codelit-credit>` rendered nothing on a page with the CSP directive `require-trusted-types-for 'script'`, because it assigned a string to `innerHTML`. It now builds its DOM with `createElement` and `textContent`; no part of the package uses `innerHTML` any more.

### Changed

- The engine is imported only after the page's `load` event and an idle moment (`requestIdleCallback`, at most 2 s), so the snow never competes with the page for the network while it loads. The season and reduced-motion checks still run first, so out of season nothing is downloaded.
- The credit link (`<codelit-credit>`) and the demo's GitHub and npm links open in a new tab with `rel="noopener noreferrer"`.

## [1.1.0] - 2026-12-26

First stable release: the public API (createSeasonFx, snow-seasons/vue, snow-seasons/react, options) now follows semver. Version 1.0.0 was skipped, so this entry covers everything since 0.1.1.

### Added

- `snow-seasons/react`: a `<SeasonFx {...options} />` component and a `useSeasonFx(options)` hook, marked `'use client'` for Next.js. React 18 or later is an optional peer dependency. The README also has a plain JavaScript section.
- `keepPiles` option (`false | 'session' | 'local'`, default `'session'`): piled snow comes back after a reload, on the same page and season, for 24 hours. Melted snow stays melted.
- `roofs` option: a CSS selector for boxes that get a thick snow roof on their top edge, following rounded corners, with a short overhang and a few icicles. A chunk of a full roof breaks off now and then and falls, and a few flakes burst up where it lands. Christmas only.
- Piles in every season: Halloween, Valentine, Easter and Carnaval leave a drift of their own pieces (maple leaves, hearts, flowers, confetti) on the headings. Halloween gains a filled maple leaf.
- `melt` takes `'click'` or `'hover'` as well as a boolean; selecting text melts the snow under the selection. It also takes a list of what melts, from `'click'`, `'hover'` and `'select'` (`melt: ['click']` leaves selected headings alone); `true`, `'click'` and `'hover'` keep their meaning, and `false` now turns selection melting off too.
- `seasons` option, also a Vue prop: the seasons that may start by date, as a list (`['christmas', 'halloween']`) or `{ except: ['valentine'] }`. A forced `season` or `?snow=1` ignores it; unknown names log a warning.
- The demo has a "What's new" section built from this file, a row of by-date season checkboxes, a toggle for selection melting, and tabs that show the generated snippet for Vue, React and plain JavaScript.
- Changing the season morphs the field: flakes stay where they are and take the new look.
- `area: 'band'` with `bandHeight` and `bandAnchor`: the effect stays in a strip at the top of the page (or of an element), fading in at its top and out over its last fifth, with the flake count scaled to the strip. Heading piles are off in a band.
- `snow` tokens take a list of colours, each flake picks one, and the new `snowRim` token adds a thin edge in the same order. Works in page mode too.
- The demo has a language picker in 12 languages; its label stops before the chevron and the field stays inside the screen from 320 px up.

### Changed

- Snow falls at about 60 px/s by default and speeds up with intensity, to about 209 px/s at the top, at a 1728 px wide window. The other seasons stay calmer. Before, intensity changed the count only.
- Pile runs thinner than two pixels are dropped, and a pile on a wrapped heading no longer streaks.
- Tests: a coverage gate on `src` (lines and functions 90, branches 85) and a larger Playwright suite.

### Fixed

- The demo's credit follows the last line of the title, and drops under it only when the line is full. Its page description now names plain JS, React and Vue.
- Flakes added after the field was thinned out came in with the size, opacity and speed of the far layer; the near layer now keeps its own.
- A heading that wraps onto several lines gets a pile on every line, and the hover melt sweeps along the path the pointer took.
- On a light page the default snow was invisible: the flakes were pale grey and the piles were the same white as the page. When the page leaves the colours out, a light page (read from its own background) now gets slate-grey flakes with a darker rim and a matching pile, about 4.5:1 against white. The default dark-page snow is a little whiter (`#f8fafc`). Colours a page sets itself are kept.
- `setOptions({ tokens: undefined })` (and a React or Vue `tokens` prop that goes away) now puts the colours back to the page's CSS variables; before, the old colours stayed.

## [0.1.1] - 2026-12-25

### Added

- `melt` option (default on): a click or tap on a flake melts it away in 0.4 s. The page still gets the click, and a drag never melts anything.
- Christmas flakes are six snowflake outlines at random angles and slow spin, in two depths, instead of one shape.

### Changed

- Halloween, Valentine, Easter and Carnaval are drawn from filled icons and plain shapes, tinted from a palette per season, instead of emoji, which look different on every platform. Carnaval is now confetti: small rectangles and thin ribbons tumbling in green, yellow, blue and pink. The `@tsparticles/updater-roll` package is a new dependency for the tumble.
- Heading piles are drawn as one smoothed, off-white outline with a soft shadow under it, redrawn at most every 100 ms and never measuring the page each frame. No dark rim on dark pages, no stair steps.
- The demo credit sits beside the title.
- The package, the repository and the demo are all called snow-seasons. The demo moved to https://codelit.github.io/snow-seasons/; the old Pages URL under `season-fx` no longer resolves.

### Fixed

- The field refills after a flake is removed from outside the intensity control (a melted flake no longer leaves a permanent gap).
- Snow no longer speeds up the longer the page stays open. The `move.drift` option was a constant sideways acceleration, so flakes kept gaining speed until they streaked across the screen; a reload hid it. The option is gone (flakes still start at a random angle). Playwright tests now check the speed after five minutes, after a pointer sweep and after a long hidden tab.

## [0.1.0] - 2026-12-25

First release.

### Added

- `createSeasonFx` (framework-agnostic core) and the `SeasonFx` Vue component (`snow-seasons/vue`).
- Five seasons: Christmas snow, Halloween, Valentine, Easter and Carnaval, resolved from the local date (Easter by the Meeus computus), with `?season=<id>|off` and `?snow=1` URL overrides.
- Snow that settles on page headings (4 px cap), rebuilt only when a heading's text, font or size changes.
- Cursor reaction that holds still while a button is down, during native drags, wheel, zoom and scroll, and on touch pointers.
- A volume control: `intensity` (0 to 1, live, no restart) and `muted`, which fades over 0.8 s. Both persist in `localStorage`, and rapid changes end in the right state.
- Theme tokens (`--season-snow`, `--season-snow-edge`, `--season-glow`) re-applied on theme change without reseeding the flakes.
- Playground props: `density`, `size`, `speed`, `cursor`, `piles`, `pileSelector`.
- Demo page with a live playground, published to GitHub Pages.
