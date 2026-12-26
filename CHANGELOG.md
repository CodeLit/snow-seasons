# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- `area: 'band'` with `bandHeight` and `bandAnchor`: the effect stays in a strip at the top of the page (or of an element), fading in at its top and out over its last fifth, with the flake count scaled to the strip. Heading piles are off in a band.
- `snow` tokens take a list of colours, each flake picks one, and the new `snowRim` token adds a thin edge in the same order. Works in page mode too.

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
