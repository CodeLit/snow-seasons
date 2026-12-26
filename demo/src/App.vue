<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { SEASONS, type Season } from 'snow-seasons'
import { SeasonFx } from 'snow-seasons/vue'
import { siGithub, siNpm } from 'simple-icons'
import {
  CalendarDays, Check, Code, Copy, Droplets, Egg, Feather, Gauge, Ghost, Grid2x2, Heart, Layers, Maximize2, Monitor, Moon, Mountain, MousePointer2,
  LayoutPanelTop, Palette, PartyPopper, SlidersHorizontal, Snowflake, Sun, SunMoon, Volume2, VolumeX, Zap
} from 'lucide-vue-next'
import { highlight } from './highlight'

const SEASON_ICON = { christmas: Snowflake, halloween: Ghost, valentine: Heart, easter: Egg, carnaval: PartyPopper }
const SEASON_LABEL: Record<Season, string> = { christmas: 'Christmas', halloween: 'Halloween', valentine: 'Valentine', easter: 'Easter', carnaval: 'Carnaval' }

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
const copied = ref(false)

watch(theme, (value) => (document.documentElement.dataset.theme = value), { immediate: true })
// For the headless checks in scripts/evidence.mjs.
onMounted(() => ((window as unknown as { __seasonFx: unknown }).__seasonFx = fx.value))

const sliders = [
  { key: 'density', label: 'Density', icon: Grid2x2, model: density, min: 0.25, max: 3, step: 0.25 },
  { key: 'size', label: 'Size', icon: Maximize2, model: size, min: 0.5, max: 2, step: 0.25 },
  { key: 'speed', label: 'Speed', icon: Zap, model: speed, min: 0.25, max: 3, step: 0.25 }
] as const

// Only what differs from the defaults, so the snippet stays the shortest that reproduces the page.
const snippet = computed(() => {
  const props = season.value ? [`season="${season.value}"`] : []
  if (intensity.value !== undefined && intensity.value !== 0.5) props.push(`:intensity="${intensity.value}"`)
  if (density.value !== 1) props.push(`:density="${density.value}"`)
  if (size.value !== 1) props.push(`:size="${size.value}"`)
  if (speed.value !== 1) props.push(`:speed="${speed.value}"`)
  if (!cursor.value) props.push(':cursor="false"')
  if (!piles.value && season.value === 'christmas') props.push(':piles="false"')
  if (!melt.value) props.push(':melt="false"')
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
  <SeasonFx ref="fx" v-model:intensity="intensity" v-model:muted="muted" :season="season" :density="density" :size="size" :speed="speed" :cursor="cursor" :piles="piles" :melt="melt" :area="band ? 'band' : 'page'" :tokens="brand ? BRAND : undefined" storage-key="seasonFxDemo" />

  <div class="layout">
    <main>
      <nav class="links" aria-label="Project links">
        <a class="icon-link" href="https://github.com/CodeLit/snow-seasons" aria-label="snow-seasons on GitHub">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="siGithub.path" /></svg>
        </a>
        <a class="icon-link" href="https://www.npmjs.com/package/snow-seasons" aria-label="snow-seasons on npm">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="siNpm.path" /></svg>
        </a>
      </nav>
      <div class="title">
        <h1>Snow that sticks</h1>
        <p class="byline">by <a href="https://github.com/CodeLit">Codelit</a></p>
      </div>
      <p class="lede">
        snow-seasons puts a seasonal effect behind your page: falling flakes at Christmas, bats at Halloween, hearts, petals. At Christmas the
        flakes settle on the tops of your headings.
      </p>
      <p>Move the mouse through the flakes. Hold a button and drag: they hold still. Scroll or zoom: still. Let go and they glide again.</p>

      <h2><Layers class="ico" aria-hidden="true" />Piles on headings</h2>
      <p>
        Each heading is painted once on a hidden canvas. A flake that reaches a letter stays, up to four pixels high. Change the text or the
        font and the pile starts over; it never redraws while you scroll.
      </p>

      <h2><SunMoon class="ico" aria-hidden="true" />Light and dark</h2>
      <p>The colours come from three CSS custom properties. Switch the theme on the right: the flakes are recoloured in place, not respawned.</p>

      <h2><Feather class="ico" aria-hidden="true" />Kind to the page</h2>
      <p>
        The layer sits behind the content and ignores the pointer. It stops under reduced motion, pauses in a hidden tab and keeps off touch
        screens' cursor logic. Outside a season window nothing is even downloaded.
      </p>

      <h2><Code class="ico" aria-hidden="true" />Your code</h2>
      <p>The snippet in the panel always matches the settings. Copy it into a Vue or Nuxt app and you have this page's effect.</p>
    </main>

    <div class="panel-slot">
      <aside class="panel" aria-label="Playground">
        <section>
          <h3><CalendarDays class="ico" aria-hidden="true" />Season</h3>
          <div class="row">
            <button v-for="id in SEASONS" :key="id" class="btn" type="button" :aria-pressed="season === id" @click="season = id"><component :is="SEASON_ICON[id]" class="ico" aria-hidden="true" />{{ SEASON_LABEL[id] }}</button>
          </div>
        </section>

        <section>
          <h3><Monitor class="ico" aria-hidden="true" />Page</h3>
          <div class="row">
            <button class="btn" type="button" :aria-pressed="theme === 'light'" @click="theme = 'light'"><Sun class="ico" aria-hidden="true" />Light</button>
            <button class="btn" type="button" :aria-pressed="theme === 'dark'" @click="theme = 'dark'"><Moon class="ico" aria-hidden="true" />Dark</button>
            <button class="btn" type="button" :aria-pressed="!muted" data-testid="toggle" @click="muted = !muted"><component :is="muted ? VolumeX : Volume2" class="ico" aria-hidden="true" />{{ muted ? 'Effect off' : 'Effect on' }}</button>
          </div>
        </section>

        <section class="sliders">
          <h3><SlidersHorizontal class="ico" aria-hidden="true" />Look</h3>
          <label class="slider">
            <span class="label"><Gauge class="ico" aria-hidden="true" />Intensity</span>
            <input v-model.number="intensity" type="range" min="0" max="1" step="0.05" data-testid="intensity" />
            <output>{{ Math.round((intensity ?? 0.5) * 100) }}%</output>
          </label>
          <label v-for="s in sliders" :key="s.key" class="slider">
            <span class="label"><component :is="s.icon" class="ico" aria-hidden="true" />{{ s.label }}</span>
            <input v-model.number="s.model.value" type="range" :min="s.min" :max="s.max" :step="s.step" :data-testid="s.key" />
            <output>{{ s.model.value }}×</output>
          </label>
          <label class="check"><input v-model="cursor" type="checkbox" data-testid="cursor" /><MousePointer2 class="ico" aria-hidden="true" />Flakes react to the cursor</label>
          <label class="check"><input v-model="piles" type="checkbox" :disabled="season !== 'christmas'" data-testid="piles" /><Mountain class="ico" aria-hidden="true" />Snow piles up on headings</label>
          <p v-if="season !== 'christmas'" class="hint">Piles are a Christmas thing.</p>
          <label class="check"><input v-model="melt" type="checkbox" data-testid="melt" /><Droplets class="ico" aria-hidden="true" />Click a flake to melt it</label>
          <label class="check"><input v-model="band" type="checkbox" data-testid="band" /><LayoutPanelTop class="ico" aria-hidden="true" />Keep the effect in a strip at the top</label>
          <label class="check"><input v-model="brand" type="checkbox" :disabled="season !== 'christmas'" data-testid="brand" /><Palette class="ico" aria-hidden="true" />Use brand colours with a thin edge</label>
        </section>

        <section>
          <div class="code-head">
            <h3><Code class="ico" aria-hidden="true" />Code</h3>
            <button class="btn" type="button" data-testid="copy" @click="copy"><component :is="copied ? Check : Copy" class="ico" aria-hidden="true" />{{ copied ? 'Copied' : 'Copy' }}</button>
          </div>
          <pre data-testid="snippet"><code class="hljs" v-html="highlighted" /></pre>
        </section>
      </aside>
    </div>
  </div>
  <footer class="foot">by <a href="https://github.com/CodeLit">Codelit</a></footer>
</template>
