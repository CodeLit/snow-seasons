import { defineComponent, onBeforeUnmount, onMounted, watch, type PropType } from 'vue'
import { createSeasonFx, type SeasonFx as Controller, type SeasonFxOptions } from './controller.js'
import type { FlakeKind } from './glyphs.js'
import { DEFAULT_Z_INDEX, type Tokens } from './looks.js'
import type { MeltOption } from './melt.js'
import type { PileMax } from './pile.js'
import type { SeasonList, SeasonOverride } from './season.js'

/**
 * Renders nothing: the effect lives in its own fixed layer on `<body>`. Safe in SSR, since everything starts in `onMounted`.
 * `v-model:intensity` (0 to 1) and `v-model:muted` work like a volume control; leave them unbound to use the persisted ones.
 */
export const SeasonFx = defineComponent({
  name: 'SeasonFx',
  props: {
    intensity: { type: Number, default: undefined },
    muted: { type: Boolean, default: undefined },
    season: { type: String as PropType<SeasonOverride>, default: null },
    seasons: { type: [Array, Object] as PropType<SeasonList>, default: undefined },
    urlOverride: { type: Boolean, default: true },
    storageKey: { type: String, default: 'seasonFx' },
    tokens: { type: Object as PropType<Partial<Tokens>>, default: undefined },
    density: { type: Number, default: 1 },
    size: { type: Number, default: 1 },
    speed: { type: Number, default: 1 },
    cursor: { type: Boolean, default: true },
    area: { type: String as PropType<'page' | 'band'>, default: 'page' },
    bandHeight: { type: Number, default: 240 },
    bandAnchor: { type: String, default: undefined },
    zIndex: { type: Number, default: DEFAULT_Z_INDEX },
    piles: { type: Boolean, default: true },
    garland: { type: [Boolean, String] as PropType<boolean | string>, default: true },
    snowballs: { type: Boolean, default: false },
    melt: { type: [Boolean, String, Array] as PropType<MeltOption>, default: true },
    keepPiles: { type: [Boolean, String] as PropType<false | 'session' | 'local'>, default: 'session' },
    pileSelector: { type: String, default: 'main h1, main h2' },
    pileMax: { type: [Number, String] as PropType<PileMax>, default: undefined },
    flakes: { type: [String, Array] as PropType<FlakeKind | FlakeKind[]>, default: undefined },
    roofs: { type: String, default: undefined }
  },
  emits: { 'update:intensity': (_value: number) => true, 'update:muted': (_muted: boolean) => true },
  setup(props, { emit, expose }) {
    let fx: Controller | undefined
    const live = () => ({
      season: props.season,
      seasons: props.seasons,
      urlOverride: props.urlOverride,
      tokens: props.tokens,
      density: props.density,
      size: props.size,
      speed: props.speed,
      cursor: props.cursor,
      area: props.area,
      bandHeight: props.bandHeight,
      bandAnchor: props.bandAnchor,
      zIndex: props.zIndex,
      piles: props.piles,
      garland: props.garland,
      snowballs: props.snowballs,
      melt: props.melt,
      keepPiles: props.keepPiles,
      pileSelector: props.pileSelector,
      pileMax: props.pileMax,
      flakes: props.flakes,
      roofs: props.roofs
    })

    // Each model is emitted only when its value changed, so a bound parent never loops.
    let last: { intensity?: number; muted?: boolean } = {}
    const report = (state: { intensity: number; muted: boolean }) => {
      if (state.intensity !== last.intensity) emit('update:intensity', state.intensity)
      if (state.muted !== last.muted) emit('update:muted', state.muted)
      last = { intensity: state.intensity, muted: state.muted }
    }

    onMounted(() => {
      const options: SeasonFxOptions = {
        ...live(),
        intensity: props.intensity,
        muted: props.muted,
        storageKey: props.storageKey,
        onChange: report
      }
      fx = createSeasonFx(options)
      report(fx)
    })
    watch(live, (next) => fx?.setOptions(next), { deep: true })
    watch(
      () => props.intensity,
      (value) => value !== undefined && fx?.setIntensity(value)
    )
    watch(
      () => props.muted,
      (muted) => muted !== undefined && fx?.setMuted(muted)
    )
    onBeforeUnmount(() => {
      fx?.destroy()
      fx = undefined
    })

    expose({
      setIntensity: (value: number) => fx?.setIntensity(value),
      setMuted: (muted: boolean) => fx?.setMuted(muted),
      refreshTokens: () => fx?.refreshTokens(),
      /** The live tsParticles container, for diagnostics. */
      container: () => fx?.container
    })
    return () => null
  }
})
