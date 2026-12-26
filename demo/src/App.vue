<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { SEASONS, type Season } from 'snow-seasons'
import { SeasonFx } from 'snow-seasons/vue'
import { siGithub, siNpm } from 'simple-icons'
import {
  CalendarDays, Check, Code, Copy, Droplets, Egg, Feather, Gauge, Ghost, Grid2x2, Heart, History, Home, Layers, Maximize2, Monitor, Moon, Mountain, MousePointer2,
  LayoutPanelTop, Palette, PartyPopper, SlidersHorizontal, Snowflake, Sun, SunMoon, Volume2, VolumeX, Wind, Zap
} from 'lucide-vue-next'
import { highlight } from './highlight'
import LangSwitch from './LangSwitch.vue'
import { t } from './i18n/runtime'

const SEASON_ICON = { christmas: Snowflake, halloween: Ghost, valentine: Heart, easter: Egg, carnaval: PartyPopper }

const fx = ref<InstanceType<typeof SeasonFx>>()
const intensity = ref<number>()
const muted = ref<boolean>()
// `?calendar` leaves the choice to the date, the way a site that sets no season runs.
const season = ref<Season | null>(new URLSearchParams(location.search).has('calendar') ? null : 'christmas')
const theme = ref<'light' | 'dark'>(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
const band = ref(false)
const brand = ref(false)
// A page's own palette: three brand colours, each with a darker edge so the flakes read on light and dark.
const BRAND = { snow: ['#2563eb', '#7c3aed', '#ffffff'], snowRim: ['#1e3a8a', '#4c1d95', '#64748b'] }
const density = ref(1)
const size = ref(1)
const speed = ref(1)
const cursor = ref(true)
const piles = ref(true)
const melt = ref(true)
const meltHover = ref(false)
const keep = ref(true)
const roofs = ref(true)
const copied = ref(false)

watch(theme, (value) => (document.documentElement.dataset.theme = value), { immediate: true })
// For the headless checks in scripts/evidence.mjs.
onMounted(() => ((window as unknown as { __seasonFx: unknown }).__seasonFx = fx.value))

const sliders = [
  { key: 'density', icon: Grid2x2, model: density, min: 0.25, max: 3, step: 0.25 },
  { key: 'size', icon: Maximize2, model: size, min: 0.5, max: 2, step: 0.25 },
  { key: 'speed', icon: Zap, model: speed, min: 0.25, max: 3, step: 0.25 }
] as const

// Only what differs from the defaults, so the snippet stays the shortest that reproduces the page.
const snippet = computed(() => {
  const props = season.value ? [`season="${season.value}"`] : []
  if (intensity.value !== undefined && intensity.value !== 0.5) props.push(`:intensity="${intensity.value}"`)
  if (density.value !== 1) props.push(`:density="${density.value}"`)
  if (size.value !== 1) props.push(`:size="${size.value}"`)
  if (speed.value !== 1) props.push(`:speed="${speed.value}"`)
  if (!cursor.value) props.push(':cursor="false"')
  if (!piles.value) props.push(':piles="false"')
  if (!melt.value) props.push(':melt="false"')
  else if (meltHover.value) props.push('melt="hover"')
  if (!keep.value) props.push(':keep-piles="false"')
  if (roofs.value) props.push('roofs=".card"')
  if (band.value) props.push('area="band"')
  if (brand.value) props.push(`:tokens="{ snow: ['#2563eb', '#7c3aed', '#fff'], snowRim: ['#1e3a8a', '#4c1d95', '#64748b'] }"`)
  return `<script setup>\nimport { SeasonFx } from 'snow-seasons/vue'\n<\/script>\n\n<template>\n  <SeasonFx ${props.join(' ')} />\n</template>`
})

const highlighted = computed(() => highlight(snippet.value))

const copy = async () => {
  await navigator.clipboard.writeText(snippet.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}
</script>

<template>
  <SeasonFx ref="fx" v-model:intensity="intensity" v-model:muted="muted" :season="season" :density="density" :size="size" :speed="speed" :cursor="cursor" :piles="piles" :melt="melt && meltHover ? 'hover' : melt" :keep-piles="keep && 'session'" :roofs="roofs ? '.roof-card' : undefined" :area="band ? 'band' : 'page'" :tokens="brand ? BRAND : undefined" storage-key="seasonFxDemo" />

  <div class="layout">
    <main>
      <nav class="links" :aria-label="t.linksLabel">
        <a class="icon-link" href="https://github.com/CodeLit/snow-seasons" :aria-label="t.githubLabel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="siGithub.path" /></svg>
        </a>
        <a class="icon-link" href="https://www.npmjs.com/package/snow-seasons" :aria-label="t.npmLabel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="siNpm.path" /></svg>
        </a>
        <LangSwitch class="lang-slot" :dark="theme === 'dark'" />
      </nav>
      <div class="title">
        <h1>{{ t.title }}</h1>
        <codelit-credit class="byline" variant="byline"></codelit-credit>
      </div>
      <p class="lede">{{ t.lede }}</p>
      <p>{{ t.mouse }}</p>

      <h2><Layers class="ico" aria-hidden="true" />{{ t.pilesHead }}</h2>
      <p>{{ t.pilesText }}</p>

      <h2><Home class="ico" aria-hidden="true" />{{ t.roofsHead }}</h2>
      <p>{{ t.roofsText }}</p>
      <div class="roof-cards">
        <div class="roof-card"><strong>{{ t.themeHead }}</strong></div>
        <div class="roof-card"><strong>{{ t.kindHead }}</strong></div>
        <div class="roof-card"><strong>{{ t.codeHead }}</strong></div>
      </div>

      <h2><SunMoon class="ico" aria-hidden="true" />{{ t.themeHead }}</h2>
      <p>{{ t.themeText }}</p>

      <h2><Feather class="ico" aria-hidden="true" />{{ t.kindHead }}</h2>
      <p>{{ t.kindText }}</p>

      <h2><Code class="ico" aria-hidden="true" />{{ t.codeHead }}</h2>
      <p>{{ t.codeText }}</p>
    </main>

    <div class="panel-slot">
      <aside class="panel" :aria-label="t.playground">
        <section>
          <h3><CalendarDays class="ico" aria-hidden="true" />{{ t.seasonHead }}</h3>
          <div class="row">
            <button v-for="id in SEASONS" :key="id" class="btn" type="button" :aria-pressed="season === id" @click="season = id"><component :is="SEASON_ICON[id]" class="ico" aria-hidden="true" />{{ t[id] }}</button>
          </div>
        </section>

        <section>
          <h3><Monitor class="ico" aria-hidden="true" />{{ t.pageHead }}</h3>
          <div class="row">
            <button class="btn" type="button" :aria-pressed="theme === 'light'" @click="theme = 'light'"><Sun class="ico" aria-hidden="true" />{{ t.light }}</button>
            <button class="btn" type="button" :aria-pressed="theme === 'dark'" @click="theme = 'dark'"><Moon class="ico" aria-hidden="true" />{{ t.dark }}</button>
            <button class="btn" type="button" :aria-pressed="!muted" data-testid="toggle" @click="muted = !muted"><component :is="muted ? VolumeX : Volume2" class="ico" aria-hidden="true" />{{ muted ? t.effectOff : t.effectOn }}</button>
          </div>
        </section>

        <section class="sliders">
          <h3><SlidersHorizontal class="ico" aria-hidden="true" />{{ t.lookHead }}</h3>
          <label class="slider">
            <span class="label"><Gauge class="ico" aria-hidden="true" />{{ t.intensity }}</span>
            <input v-model.number="intensity" type="range" min="0" max="1" step="0.05" data-testid="intensity" />
            <output>{{ Math.round((intensity ?? 0.5) * 100) }}%</output>
          </label>
          <label v-for="s in sliders" :key="s.key" class="slider">
            <span class="label"><component :is="s.icon" class="ico" aria-hidden="true" />{{ t[s.key] }}</span>
            <input v-model.number="s.model.value" type="range" :min="s.min" :max="s.max" :step="s.step" :data-testid="s.key" />
            <output>{{ s.model.value }}×</output>
          </label>
          <label class="check"><input v-model="cursor" type="checkbox" data-testid="cursor" /><MousePointer2 class="ico" aria-hidden="true" />{{ t.cursor }}</label>
          <label class="check"><input v-model="piles" type="checkbox" data-testid="piles" /><Mountain class="ico" aria-hidden="true" />{{ t.pilesOption }}</label>
          <label class="check"><input v-model="melt" type="checkbox" data-testid="melt" /><Droplets class="ico" aria-hidden="true" />{{ t.melt }}</label>
          <label class="check"><input v-model="meltHover" type="checkbox" :disabled="!melt" data-testid="melt-hover" /><Wind class="ico" aria-hidden="true" />{{ t.meltHover }}</label>
          <label class="check"><input v-model="roofs" type="checkbox" data-testid="roofs" /><Home class="ico" aria-hidden="true" />{{ t.roofsOption }}</label>
          <label class="check"><input v-model="keep" type="checkbox" data-testid="keep" /><History class="ico" aria-hidden="true" />{{ t.keepPiles }}</label>
          <label class="check"><input v-model="band" type="checkbox" data-testid="band" /><LayoutPanelTop class="ico" aria-hidden="true" />{{ t.band }}</label>
          <label class="check"><input v-model="brand" type="checkbox" :disabled="season !== 'christmas'" data-testid="brand" /><Palette class="ico" aria-hidden="true" />{{ t.brand }}</label>
        </section>

        <section>
          <div class="code-head">
            <h3><Code class="ico" aria-hidden="true" />{{ t.codePanel }}</h3>
            <button class="btn" type="button" data-testid="copy" @click="copy"><component :is="copied ? Check : Copy" class="ico" aria-hidden="true" />{{ copied ? t.copied : t.copy }}</button>
          </div>
          <pre data-testid="snippet"><code class="hljs" v-html="highlighted" /></pre>
        </section>
      </aside>
    </div>
  </div>
  <footer class="foot"><codelit-credit variant="foot"></codelit-credit></footer>
</template>
