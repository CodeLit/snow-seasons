<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { SEASONS, seasonOverride, type FlakeKind, type MeltOption, type Season, type SeasonList, type SeasonOverride } from 'snow-seasons'
import { SeasonFx } from 'snow-seasons/vue'
import { FLAKES } from '../../src/glyphs'
import { siGithub, siJavascript, siNpm, siReact, siTypescript, siVuedotjs } from 'simple-icons'
import {
  CalendarCheck, CalendarDays, CalendarOff, Check, Circle, Code, Copy, Droplets, Egg, Feather, Gauge, Ghost, Grid2x2, Heart, History, Home, Layers, Maximize2, Monitor, Moon, Mountain, MousePointer2,
  LayoutPanelTop, Lightbulb, Palette, PartyPopper, SlidersHorizontal, Snowflake, Sparkles, Sun, SunMoon, TextCursorInput, Volume2, VolumeX, Wind, Zap
} from 'lucide-vue-next'
import changelog from '../../CHANGELOG.md?raw'
import { DEFAULT_BG, SWATCHES, paintPage, toneOf, type Tone } from './background'
import { entryHtml, parseChangelog } from './changelog'
import { highlight } from './highlight'
import LangSwitch from './LangSwitch.vue'
import { t } from './i18n/runtime'
import { installTooltips } from './tooltip'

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
// Pile height stops, in px: 0 leaves the headings bare, the last one has no limit. The slider holds the index so a stop is always a whole step.
const PILE_STOPS = [0, 4, 8, 16, 32, 64, 'infinite'] as const
const DEFAULT_PILE_STEP = 1
const pileStep = ref(DEFAULT_PILE_STEP)
const pileMax = computed(() => PILE_STOPS[pileStep.value] ?? PILE_STOPS[DEFAULT_PILE_STEP])
// The flake shapes on show; all of them is the default, and one always stays.
const flakes = ref(FLAKES.map((f) => f.id))
const flakeList = computed(() => (flakes.value.length === FLAKES.length ? undefined : (flakes.value as FlakeKind[])))
const flakeName = (id: string) => (id.startsWith('lace') ? `${t.flakeLace} ${id.slice(5)}` : t[id === 'round' ? 'flakeRound' : 'flakeSimple'])
const toggleFlake = (id: string, event: Event) => {
  const box = event.target as HTMLInputElement
  if (!box.checked && flakes.value.length === 1) box.checked = true
  else flakes.value = FLAKES.map((f) => f.id).filter((own) => (own === id ? box.checked : flakes.value.includes(own)))
}
const cursor = ref(true)
const piles = ref(true)
const garland = ref(true)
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
const framework = ref<'vue' | 'react' | 'js' | 'ts'>('vue')
// The panel shows one section at a time; the choice is kept like the other controls.
const SECTIONS = [
  { id: 'season', icon: CalendarDays, label: 'seasonHead' },
  { id: 'page', icon: Monitor, label: 'pageHead' },
  { id: 'look', icon: SlidersHorizontal, label: 'lookHead' },
  { id: 'flakes', icon: Snowflake, label: 'flakesHead' },
  { id: 'code', icon: Code, label: 'codePanel' }
] as const
const section = ref<(typeof SECTIONS)[number]['id']>('season')

// Every panel control survives a reload: the season in the URL, level and mute in the package's own storage, the rest here.
const PANEL_KEY = 'seasonFxDemoPanel'
const panel = { section, onDate, theme, bg, brand, density, size, speed, pileStep, flakes, cursor, piles, garland, melt, meltHover, meltSelect, snowballs, keep, roofs, band, framework }
try {
  const saved = JSON.parse(localStorage.getItem(PANEL_KEY) ?? '{}')
  for (const [key, state] of Object.entries(panel)) if (typeof saved[key] === typeof state.value) state.value = saved[key]
  if (!SECTIONS.some((s) => s.id === section.value)) section.value = 'season'
  flakes.value = FLAKES.map((f) => f.id).filter((id) => flakes.value.includes(id))
  if (!flakes.value.length) flakes.value = FLAKES.map((f) => f.id)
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

const options = [
  { id: 'cursor', model: cursor, icon: MousePointer2, label: 'cursorChip', tip: 'cursor' },
  { id: 'piles', model: piles, icon: Mountain, label: 'pilesChip', tip: 'pilesOption' },
  { id: 'melt', model: melt, icon: Droplets, label: 'meltChip', tip: 'melt' },
  { id: 'melt-hover', model: meltHover, icon: Wind, label: 'meltHoverChip', tip: 'meltHover' },
  { id: 'melt-select', model: meltSelect, icon: TextCursorInput, label: 'meltSelectChip', tip: 'meltSelect' },
  { id: 'snowballs', model: snowballs, icon: Circle, label: 'snowballsChip', tip: 'snowballs' },
  { id: 'roofs', model: roofs, icon: Home, label: 'roofsChip', tip: 'roofsOption' },
  { id: 'keep', model: keep, icon: History, label: 'keepChip', tip: 'keepPiles' },
  { id: 'band', model: band, icon: LayoutPanelTop, label: 'bandChip', tip: 'band' },
  { id: 'brand', model: brand, icon: Palette, label: 'brandChip', tip: 'brand' }
] as const

const sliders = [
  { key: 'density', icon: Grid2x2, model: density, min: 0.25, max: 3, step: 0.25 },
  { key: 'speed', icon: Zap, model: speed, min: 0.25, max: 3, step: 0.25 }
] as const

// Only what differs from the defaults, so the snippet stays the shortest that reproduces the page. Values are JavaScript source: a quoted string or an expression.
const settings = computed(() => {
  const list: [key: string, src: string][] = []
  if (season.value) list.push(['season', `'${season.value}'`])
  const names = (list: string[]) => `[${list.map((s) => `'${s}'`).join(', ')}]`
  if (seasonsValue.value) list.push(['seasons', Array.isArray(seasonsValue.value) ? names(seasonsValue.value) : `{ except: ${names(seasonsValue.value.except)} }`])
  if (intensity.value !== undefined && intensity.value !== 0.5) list.push(['intensity', String(intensity.value)])
  if (density.value !== 1) list.push(['density', String(density.value)])
  if (size.value !== 1) list.push(['size', String(size.value)])
  if (flakeList.value) list.push(['flakes', names(flakeList.value)])
  if (speed.value !== 1) list.push(['speed', String(speed.value)])
  if (pileStep.value !== DEFAULT_PILE_STEP) list.push(['pileMax', typeof pileMax.value === 'number' ? String(pileMax.value) : "'infinite'"])
  if (!cursor.value) list.push(['cursor', 'false'])
  if (!piles.value) list.push(['piles', 'false'])
  if (!garland.value) list.push(['garland', 'false'])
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
  { id: 'js', label: 'JS', language: 'javascript', icon: siJavascript },
  { id: 'ts', label: 'TS', language: 'typescript', icon: siTypescript }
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
  if (framework.value === 'ts') {
    return `import { createSeasonFx, type SeasonFxOptions } from 'snow-seasons'\n\nconst options: SeasonFxOptions = ${list.length ? `{ ${list.map(([key, src]) => `${key}: ${src}`).join(', ')} }` : '{}'}\n\ncreateSeasonFx(options)`
  }
  const props = list.map(([key, src]) => {
    const name = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
    return ` ${quoted(src) ? `${name}="${src.slice(1, -1)}"` : `:${name}="${src}"`}`
  })
  return `<script setup>\nimport { SeasonFx } from 'snow-seasons/vue'\n<\/script>\n\n<template>\n  <SeasonFx${props.join('')} />\n</template>`
})

const highlighted = computed(() => highlight(snippet.value, FRAMEWORKS.find((f) => f.id === framework.value)!.language))

const showTip = ref<(el: HTMLElement, text: string) => void>()
onMounted(() => (showTip.value = installTooltips()))
// A swatch applies its colour and copies the hex; the bubble says so for a moment instead of hiding.
const pickSwatch = async (color: string, el: HTMLElement) => {
  pickBg(color)
  try {
    await navigator.clipboard.writeText(color)
    showTip.value?.(el, `${color} · ${t.copied}`)
  } catch {
    // No clipboard (insecure page, denied): the colour is applied all the same.
  }
}

const copy = async () => {
  await navigator.clipboard.writeText(snippet.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
</script>

<template>
  <SeasonFx ref="fx" v-model:intensity="intensity" v-model:muted="muted" :season="season" :seasons="seasonsValue" :density="density" :size="size" :flakes="flakeList" :speed="speed" :pile-max="pileStep !== DEFAULT_PILE_STEP ? pileMax : undefined" :cursor="cursor" :piles="piles" :garland="garland" :snowballs="snowballs" :melt="meltValue" :keep-piles="keep && 'session'" :roofs="roofs ? '.roof-card' : undefined" :area="band ? 'band' : 'page'" :tokens="brand ? BRAND : undefined" storage-key="seasonFxDemo" />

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
      <div class="roof-cards" aria-hidden="true">
        <div class="roof-card"><SunMoon class="ico" aria-hidden="true" /></div>
        <div class="roof-card"><Feather class="ico" aria-hidden="true" /></div>
        <div class="roof-card"><Code class="ico" aria-hidden="true" /></div>
      </div>

      <h2><SunMoon class="ico" aria-hidden="true" />{{ t.themeHead }}</h2>
      <p>{{ t.themeText }}</p>

      <h2><Feather class="ico" aria-hidden="true" />{{ t.kindHead }}</h2>
      <p>{{ t.kindText }}</p>

      <h2><Code class="ico" aria-hidden="true" />{{ t.codeHead }}</h2>
      <p>{{ t.codeText }}</p>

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
    </main>

    <div class="panel-slot">
      <aside class="panel" :aria-label="t.playground">
        <div class="sections" role="tablist" :aria-label="t.playground">
          <button v-for="s in SECTIONS" :key="s.id" class="section-tab" type="button" role="tab" :aria-selected="section === s.id" :data-testid="`tab-${s.id}`" @click="section = s.id">
            <component :is="s.icon" class="ico" aria-hidden="true" />{{ t[s.label] }}
          </button>
        </div>

        <section v-show="section === 'season'" role="tabpanel" :aria-label="t.seasonHead">
          <div class="chips">
            <div v-for="id in SEASONS" :key="id" class="chip season">
              <button class="chip-main" type="button" :aria-pressed="season === id" @click="season = id"><component :is="SEASON_ICON[id]" class="ico" aria-hidden="true" />{{ t[id] }}</button>
              <label class="cal" :data-tip="t.byDateHead">
                <input type="checkbox" :checked="onDate.includes(id)" :aria-label="`${t.byDateHead}: ${t[id]}`" :data-testid="`date-${id}`" @change="toggleDate(id)" />
                <component :is="onDate.includes(id) ? CalendarCheck : CalendarOff" class="ico" aria-hidden="true" />
              </label>
            </div>
            <label class="chip" :data-tip="t.garland">
              <input v-model="garland" type="checkbox" data-testid="garland" />
              <Lightbulb class="ico" aria-hidden="true" />{{ t.garlandChip }}
            </label>
          </div>
        </section>

        <section v-show="section === 'page'" role="tabpanel" :aria-label="t.pageHead">
          <div class="custom-bg">
          <span class="label">{{ t.bgCustom }}</span>
          <span class="swatch" :data-tip="page"><input type="color" :value="page" :aria-label="t.bgCustom" data-testid="bg-custom" @input="pickBg(($event.target as HTMLInputElement).value)" @change="pickSwatch(($event.target as HTMLInputElement).value, ($event.target as HTMLElement).parentElement!)" /></span>
        </div>
          <div class="row">
            <button class="btn" type="button" :aria-pressed="theme === 'light'" @click="theme = 'light'"><Sun class="ico" aria-hidden="true" />{{ t.light }}</button>
            <button class="btn" type="button" :aria-pressed="theme === 'dark'" @click="theme = 'dark'"><Moon class="ico" aria-hidden="true" />{{ t.dark }}</button>
            <button class="btn" type="button" :aria-pressed="!muted" data-testid="toggle" @click="muted = !muted"><component :is="muted ? VolumeX : Volume2" class="ico" aria-hidden="true" />{{ muted ? t.effectOff : t.effectOn }}</button>
          </div>
          <div v-for="g in SWATCHES" :key="g.key" class="swatch-group" role="group" :aria-label="t[g.key]">
            <span class="label">{{ t[g.key] }}</span>
            <div class="swatches">
              <button v-for="c in g.colors" :key="c" class="swatch" type="button" :style="{ '--swatch': c }" :data-tip="c" :aria-label="`${t[g.key]} ${c}`" :aria-pressed="page === c" @click="pickSwatch(c, $event.currentTarget as HTMLElement)" />
            </div>
          </div>
        </section>

        <section v-show="section === 'look'" class="sliders" role="tabpanel" :aria-label="t.lookHead">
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
          <label class="slider">
            <span class="label"><Mountain class="ico" aria-hidden="true" />{{ t.pileHeight }}</span>
            <input v-model.number="pileStep" type="range" min="0" :max="PILE_STOPS.length - 1" step="1" data-testid="pile-height" />
            <output>{{ pileMax === 'infinite' ? '∞' : `${pileMax} px` }}</output>
          </label>
          <div class="chips">
            <label v-for="o in options" :key="o.id" class="chip" :data-tip="t[o.tip]">
              <input v-model="o.model.value" type="checkbox" :disabled="o.id === 'brand' && season !== 'christmas'" :data-testid="o.id" />
              <component :is="o.icon" class="ico" aria-hidden="true" />{{ t[o.label] }}
            </label>
          </div>
        </section>

        <section v-show="section === 'flakes'" class="sliders" role="tabpanel" :aria-label="t.flakesHead">
          <div class="flake-tiles" role="group" :aria-label="t.flakesHead">
            <label v-for="f in FLAKES" :key="f.id" class="chip" :data-tip="flakeName(f.id)">
              <input type="checkbox" :checked="flakes.includes(f.id)" :aria-label="flakeName(f.id)" :data-testid="`flake-${f.id}`" @change="toggleFlake(f.id, $event)" />
              <svg aria-hidden="true" :viewBox="`0 0 ${f.size} ${f.size}`"><path :d="f.path" fill="currentColor" /></svg>
            </label>
          </div>
          <label class="slider">
            <span class="label"><Maximize2 class="ico" aria-hidden="true" />{{ t.size }}</span>
            <input v-model.number="size" type="range" min="0.5" max="2" step="0.25" data-testid="size" />
            <output>{{ size }}×</output>
          </label>
        </section>

        <section v-show="section === 'code'" role="tabpanel" :aria-label="t.codePanel">
          <div class="code-card">
            <div class="code-box">
              <pre data-testid="snippet"><code class="hljs" v-html="highlighted" /></pre>
            </div>
            <div class="code-tabs" role="group" :aria-label="t.codePanel">
              <button v-for="f in FRAMEWORKS" :key="f.id" type="button" :aria-pressed="framework === f.id" :data-testid="`code-${f.id}`" @click="framework = f.id">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <!-- The JavaScript and TypeScript marks have their letters cut out: a tile behind them shows the glyph, dark under the yellow, white under the blue. -->
                  <rect v-if="f.id === 'js' || f.id === 'ts'" width="24" height="24" :fill="f.id === 'js' ? '#1f2328' : '#ffffff'" />
                  <path :d="f.icon.path" :fill="`#${f.icon.hex}`" />
                </svg>
                {{ f.label }}
              </button>
              <button class="copy" type="button" data-testid="copy" @click="copy"><component :is="copied ? Check : Copy" class="ico" :class="{ done: copied }" aria-hidden="true" />{{ copied ? t.copied : t.copy }}</button>
            </div>
          </div>
        </section>
      </aside>
    </div>
  </div>
  <footer class="foot"><codelit-credit variant="foot"></codelit-credit></footer>
</template>
