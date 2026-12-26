import { defineComponent, onBeforeUnmount, onMounted, watch, type PropType } from 'vue'
import { createSeasonFx, type SeasonFx as Controller, type SeasonFxOptions } from './controller.js'
import type { Tokens } from './looks.js'
import type { SeasonOverride } from './season.js'

/**
 * Renders nothing: the effect lives in its own fixed layer on `<body>`. Safe in SSR, since everything starts in `onMounted`.
 * `v-model:enabled` is the on/off switch; leave it unbound to use the persisted one.
 */
export const SeasonFx = defineComponent({
  name: 'SeasonFx',
  props: {
    enabled: { type: Boolean, default: undefined },
    season: { type: String as PropType<SeasonOverride>, default: null },
    urlOverride: { type: Boolean, default: true },
    storageKey: { type: String, default: 'seasonFx' },
    tokens: { type: Object as PropType<Partial<Tokens>>, default: undefined },
    density: { type: Number, default: 1 },
    size: { type: Number, default: 1 },
    speed: { type: Number, default: 1 },
    cursor: { type: Boolean, default: true },
    piles: { type: Boolean, default: true },
    pileSelector: { type: String, default: 'main h1, main h2' }
  },
  emits: { 'update:enabled': (_on: boolean) => true },
  setup(props, { emit, expose }) {
    let fx: Controller | undefined
    const live = () => ({
      season: props.season,
      urlOverride: props.urlOverride,
      tokens: props.tokens,
      density: props.density,
      size: props.size,
      speed: props.speed,
      cursor: props.cursor,
      piles: props.piles,
      pileSelector: props.pileSelector
    })

    onMounted(() => {
      const options: SeasonFxOptions = {
        ...live(),
        enabled: props.enabled,
        storageKey: props.storageKey,
        onChange: (on) => emit('update:enabled', on)
      }
      fx = createSeasonFx(options)
      emit('update:enabled', fx.enabled)
    })
    watch(live, (next) => fx?.setOptions(next), { deep: true })
    watch(
      () => props.enabled,
      (on) => on !== undefined && fx?.setEnabled(on)
    )
    onBeforeUnmount(() => {
      fx?.destroy()
      fx = undefined
    })

    expose({
      setEnabled: (on: boolean) => fx?.setEnabled(on),
      refreshTokens: () => fx?.refreshTokens(),
      /** The live tsParticles container, for diagnostics. */
      container: () => fx?.container
    })
    return () => null
  }
})
