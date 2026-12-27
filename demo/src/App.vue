<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { SEASONS, seasonOverride, type MeltOption, type Season, type SeasonList, type SeasonOverride } from 'snow-seasons'
import { SeasonFx } from 'snow-seasons/vue'
import { siGithub, siJavascript, siNpm, siReact, siVuedotjs } from 'simple-icons'
import {
  CalendarDays, Check, Circle, Code, Copy, Droplets, Egg, Feather, Gauge, Ghost, Grid2x2, Heart, History, Home, Layers, Maximize2, Monitor, Moon, Mountain, MousePointer2,
  LayoutPanelTop, Palette, PartyPopper, SlidersHorizontal, Snowflake, Sparkles, Sun, SunMoon, TextCursorInput, Volume2, VolumeX, Wind, Zap
} from 'lucide-vue-next'
import changelog from '../../CHANGELOG.md?raw'
import { DEFAULT_BG, SWATCHES, paintPage, toneOf, type Tone } from './background'
import { entryHtml, parseChangelog } from './changelog'
import { highlight } from './highlight'
import LangSwitch from './LangSwitch.vue'
import { t } from './i18n/runtime'

const SEASON_ICON = { christmas: Snowflake, halloween: Ghost, valentine: Heart, easter: Egg, carnaval: PartyPopper }

const fx = ref<InstanceType<typeof SeasonFx>>()
const intensity = ref<number>()
const muted = ref<boolean>()
// `?calendar` leaves the choice to the date, the way a site that sets no season runs.
const season = ref<SeasonOverride>(seasonOverride(location.search) ?? (new URLSearchParams(location.search).has('calendar') ? null : 'christmas'))
const theme = ref<Tone>(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
// Each theme keeps its own page colour.
const bg = ref({ ...DEFAULT_BG })
const page = computed(() => bg.value[theme.value])
const pickBg = (color: string) => {
  const tone = toneOf(color)
  bg.value = { ...bg.value, [tone]: color }
  theme.value = tone
}
const band = ref(false)
// The seasons allowed by date. A forced season ignores the list, so ticking one hands the choice back to the date.
const onDate = ref<Season[]>([...SEASONS])
const toggleDate = (id: Season) => {
  onDate.value = onDate.value.includes(id) ? onDate.value.filter((s) => s !== id) : SEASONS.filter((s) => s === id || onDate.value.includes(s))
  season.value = null
}
// The shorter of the two forms: a short list, or all but a few.
const seasonsValue = computed<SeasonList | undefined>(() => {
  if (onDate.value.length === SEASONS.length) return undefined
  const left = SEASONS.filter((s) => !onDate.value.includes(s))
  return onDate.value.length <= left.length ? onDate.value : { except: left }
})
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
const meltSelect = ref(true)
const snowballs = ref(true)
// The shortest `melt` value for the three toggles: the default and the 0.x forms where they say the same thing, else the list.
const meltValue = computed<MeltOption>(() => {
  const on = (['click', 'hover', 'select'] as const).filter((k) => ({ click: melt.value, hover: meltHover.value, select: meltSelect.value })[k])
  const same = (list: string[]) => on.length === list.length && on.every((k, i) => k === list[i])
  return same(['click', 'select']) ? true : same(['click', 'hover', 'select']) ? 'hover' : on.length ? on : false
})
const keep = ref(true)
const roofs = ref(true)
const copied = ref(false)
const framework = ref<'vue' | 'react' | 'js'>('vue')

// Every panel control survives a reload: the season in the URL, level and mute in the package's own storage, the rest here.
const PANEL_KEY = 'seasonFxDemoPanel'
const panel = { onDate, theme, bg, brand, density, size, speed, cursor, piles, melt, meltHover, meltSelect, snowballs, keep, roofs, band, framework }
try {
  const saved = JSON.parse(localStorage.getItem(PANEL_KEY) ?? '{}')
  for (const [key, state] of Object.entries(panel)) if (typeof saved[key] === typeof state.value) state.value = saved[key]
} catch {
  // Private mode or a broken entry: the defaults.
}
watch(Object.values(panel), () => {
  try {
    localStorage.setItem(PANEL_KEY, JSON.stringify(Object.fromEntries(Object.entries(panel).map(([key, state]) => [key, state.value]))))
  } catch {
    // Private mode: the choice lasts until reload.
  }
})
watch(season, (value) => {
  const url = new URL(location.href)
  for (const key of ['season', 'snow', 'calendar']) url.searchParams.delete(key)
  url.searchParams.set(value ? 'season' : 'calendar', value ?? '')
  history.replaceState(history.state, '', url)
})

watch([theme, page], () => paintPage(theme.value, page.value), { immediate: true })
// For the headless checks in scripts/evidence.mjs.
onMounted(() => ((window as unknown as { __seasonFx: unknown }).__seasonFx = fx.value))

const sliders = [
  { key: 'density', icon: Grid2x2, model: density, min: 0.25, max: 3, step: 0.25 },
  { key: 'size', icon: Maximize2, model: size, min: 0.5, max: 2, step: 0.25 },
  { key: 'speed', icon: Zap, model: speed, min: 0.25, max: 3, step: 0.25 }
] as const

// Only what differs from the defaults, so the snippet stays the shortest that reproduces the page. Values are JavaScript source: a quoted string or an expression.
const settings = computed(() => {
  const list: [key: string, src: string][] = []
  if (season.value) list.push(['season', `'${season.value}'`])
  const names = (list: Season[]) => `[${list.map((s) => `'${s}'`).join(', ')}]`
  if (seasonsValue.value) list.push(['seasons', Array.isArray(seasonsValue.value) ? names(seasonsValue.value) : `{ except: ${names(seasonsValue.value.except)} }`])
  if (intensity.value !== undefined && intensity.value !== 0.5) list.push(['intensity', String(intensity.value)])
  if (density.value !== 1) list.push(['density', String(density.value)])
  if (size.value !== 1) list.push(['size', String(size.value)])
  if (speed.value !== 1) list.push(['speed', String(speed.value)])
  if (!cursor.value) list.push(['cursor', 'false'])
  if (!piles.value) list.push(['piles', 'false'])
  if (snowballs.value) list.push(['snowballs', 'true'])
  if (meltValue.value !== true) list.push(['melt', JSON.stringify(meltValue.value).replaceAll('"', "'")])
  if (!keep.value) list.push(['keepPiles', 'false'])
  if (roofs.value) list.push(['roofs', "'.card'"])
  if (band.value) list.push(['area', "'band'"])
  if (brand.value) list.push(['tokens', "{ snow: ['#2563eb', '#7c3aed', '#fff'], snowRim: ['#1e3a8a', '#4c1d95', '#64748b'] }"])
  return list
})

const releases = parseChangelog(changelog)
const CHANGELOG_URL = 'https://github.com/CodeLit/snow-seasons/blob/main/CHANGELOG.md'

const FRAMEWORKS = [
  { id: 'vue', label: 'Vue', language: 'xml', icon: siVuedotjs },
  { id: 'react', label: 'React', language: 'javascript', icon: siReact },
  { id: 'js', label: 'JavaScript', language: 'javascript', icon: siJavascript }
] as const

const snippet = computed(() => {
  const list = settings.value
  const quoted = (src: string) => src.startsWith("'")
  if (framework.value === 'react') {
    const props = list.map(([key, src]) => ` ${key}=${quoted(src) ? `"${src.slice(1, -1)}"` : `{${src}}`}`)
    return `import { SeasonFx } from 'snow-seasons/react'\n\nexport const Snow = () => <SeasonFx${props.join('')} />`
  }
  if (framework.value === 'js') {
    return `import { createSeasonFx } from 'snow-seasons'\n\ncreateSeasonFx(${list.length ? `{ ${list.map(([key, src]) => `${key}: ${src}`).join(', ')} }` : ''})`
  }
  const props = list.map(([key, src]) => {
    const name = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
    return ` ${quoted(src) ? `${name}="${src.slice(1, -1)}"` : `:${name}="${src}"`}`
  })
  return `<script setup>\nimport { SeasonFx } from 'snow-seasons/vue'\n<\/script>\n\n<template>\n  <SeasonFx${props.join('')} />\n</template>`
})

const highlighted = computed(() => highlight(snippet.value, FRAMEWORKS.find((f) => f.id === framework.value)!.language))

const copy = async () => {
  await navigator.clipboard.writeText(snippet.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
</script>

<template>
  <SeasonFx ref="fx" v-model:intensity="intensity" v-model:muted="muted" :season="season" :seasons="seasonsValue" :density="density" :size="size" :speed="speed" :cursor="cursor" :piles="piles" :snowballs="snowballs" :melt="meltValue" :keep-piles="keep && 'session'" :roofs="roofs ? '.roof-card' : undefined" :area="band ? 'band' : 'page'" :tokens="brand ? BRAND : undefined" storage-key="seasonFxDemo" />

  <div class="layout">
    <main>
      <nav class="links" :aria-label="t.linksLabel">
        <a class="icon-link" href="https://github.com/CodeLit/snow-seasons" target="_blank" rel="noopener noreferrer" :aria-label="t.githubLabel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="siGithub.path" /></svg>
        </a>
        <a class="icon-link" href="https://www.npmjs.com/package/snow-seasons" target="_blank" rel="noopener noreferrer" :aria-label="t.npmLabel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="siNpm.path" /></svg>
        </a>
        <season-controls></season-controls>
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
          <span class="label">{{ t.byDateHead }}</span>
          <div class="row">
            <label v-for="id in SEASONS" :key="id" class="check"><input type="checkbox" :checked="onDate.includes(id)" :data-testid="`date-${id}`" @change="toggleDate(id)" />{{ t[id] }}</label>
          </div>
        </section>

        <section>
          <h3><Monitor class="ico" aria-hidden="true" />{{ t.pageHead }}</h3>
          <div class="row">
            <button class="btn" type="button" :aria-pressed="theme === 'light'" @click="theme = 'light'"><Sun class="ico" aria-hidden="true" />{{ t.light }}</button>
            <button class="btn" type="button" :aria-pressed="theme === 'dark'" @click="theme = 'dark'"><Moon class="ico" aria-hidden="true" />{{ t.dark }}</button>
            <button class="btn" type="button" :aria-pressed="!muted" data-testid="toggle" @click="muted = !muted"><component :is="muted ? VolumeX : Volume2" class="ico" aria-hidden="true" />{{ muted ? t.effectOff : t.effectOn }}</button>
          </div>
          <div v-for="g in SWATCHES" :key="g.key" role="group" :aria-label="t[g.key]">
            <span class="label">{{ t[g.key] }}</span>
            <div class="swatches">
              <button v-for="c in g.colors" :key="c" class="swatch" type="button" :style="{ '--swatch': c }" :data-tip="c" :aria-label="`${t[g.key]} ${c}`" :aria-pressed="page === c" @click="pickBg(c)" />
            </div>
          </div>
          <div class="custom-bg">
            <span class="label">{{ t.bgCustom }}</span>
            <span class="swatch" :data-tip="page"><input type="color" :value="page" :aria-label="t.bgCustom" data-testid="bg-custom" @input="pickBg(($event.target as HTMLInputElement).value)" /></span>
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
          <label class="check"><input v-model="meltHover" type="checkbox" data-testid="melt-hover" /><Wind class="ico" aria-hidden="true" />{{ t.meltHover }}</label>
          <label class="check"><input v-model="meltSelect" type="checkbox" data-testid="melt-select" /><TextCursorInput class="ico" aria-hidden="true" />{{ t.meltSelect }}</label>
          <label class="check"><input v-model="snowballs" type="checkbox" data-testid="snowballs" /><Circle class="ico" aria-hidden="true" />{{ t.snowballs }}</label>
          <label class="check"><input v-model="roofs" type="checkbox" data-testid="roofs" /><Home class="ico" aria-hidden="true" />{{ t.roofsOption }}</label>
          <label class="check"><input v-model="keep" type="checkbox" data-testid="keep" /><History class="ico" aria-hidden="true" />{{ t.keepPiles }}</label>
          <label class="check"><input v-model="band" type="checkbox" data-testid="band" /><LayoutPanelTop class="ico" aria-hidden="true" />{{ t.band }}</label>
          <label class="check"><input v-model="brand" type="checkbox" :disabled="season !== 'christmas'" data-testid="brand" /><Palette class="ico" aria-hidden="true" />{{ t.brand }}</label>
        </section>

        <section>
          <h3><Code class="ico" aria-hidden="true" />{{ t.codePanel }}</h3>
          <div class="code-card">
            <div class="code-box">
              <pre data-testid="snippet"><code class="hljs" v-html="highlighted" /></pre>
              <button class="copy" type="button" data-testid="copy" @click="copy"><component :is="copied ? Check : Copy" class="ico" :class="{ done: copied }" aria-hidden="true" />{{ copied ? t.copied : t.copy }}</button>
            </div>
            <div class="code-tabs" role="group" :aria-label="t.codePanel">
              <button v-for="f in FRAMEWORKS" :key="f.id" type="button" :aria-pressed="framework === f.id" :data-testid="`code-${f.id}`" @click="framework = f.id">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <!-- The JavaScript mark has its letters cut out: a dark tile behind keeps the yellow readable on white. -->
                  <rect v-if="f.id === 'js'" width="24" height="24" fill="#1f2328" />
                  <path :d="f.icon.path" :fill="`#${f.icon.hex}`" />
                </svg>
                {{ f.label }}
              </button>
            </div>
          </div>
        </section>

        <section class="news" data-testid="whats-new">
          <h3><Sparkles class="ico" aria-hidden="true" />{{ t.whatsNew }}</h3>
          <details v-for="r in releases" :key="r.version">
            <summary>v{{ r.version }} <span class="hint">{{ r.date }}</span></summary>
            <template v-for="g in r.groups" :key="g.name">
              <span v-if="g.name" class="label">{{ g.name }}</span>
              <ul><li v-for="item in g.items" :key="item" v-html="entryHtml(item)" /></ul>
            </template>
          </details>
          <a :href="CHANGELOG_URL" target="_blank" rel="noopener noreferrer">{{ t.changelogLink }}</a>
        </section>
      </aside>
    </div>
  </div>
  <footer class="foot"><codelit-credit variant="foot"></codelit-credit></footer>
</template>
