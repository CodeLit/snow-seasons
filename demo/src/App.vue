<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { SEASONS, type Season } from 'season-fx'
import { SeasonFx } from 'season-fx/vue'

const SEASON_LABEL: Record<Season, string> = { christmas: 'Christmas', halloween: 'Halloween', valentine: 'Valentine', easter: 'Easter', carnaval: 'Carnaval' }

const fx = ref<InstanceType<typeof SeasonFx>>()
const intensity = ref<number>()
const muted = ref<boolean>()
const season = ref<Season>('christmas')
const theme = ref<'light' | 'dark'>(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
const density = ref(1)
const size = ref(1)
const speed = ref(1)
const cursor = ref(true)
const piles = ref(true)
const copied = ref(false)

watch(theme, (value) => (document.documentElement.dataset.theme = value), { immediate: true })
// For the headless checks in scripts/evidence.mjs.
onMounted(() => ((window as unknown as { __seasonFx: unknown }).__seasonFx = fx.value))

const sliders = [
  { key: 'density', label: 'Density', model: density, min: 0.25, max: 3, step: 0.25 },
  { key: 'size', label: 'Size', model: size, min: 0.5, max: 2, step: 0.25 },
  { key: 'speed', label: 'Speed', model: speed, min: 0.25, max: 3, step: 0.25 }
] as const

// Only what differs from the defaults, so the snippet stays the shortest that reproduces the page.
const snippet = computed(() => {
  const props = [`season="${season.value}"`]
  if (intensity.value !== undefined && intensity.value !== 0.5) props.push(`:intensity="${intensity.value}"`)
  if (density.value !== 1) props.push(`:density="${density.value}"`)
  if (size.value !== 1) props.push(`:size="${size.value}"`)
  if (speed.value !== 1) props.push(`:speed="${speed.value}"`)
  if (!cursor.value) props.push(':cursor="false"')
  if (!piles.value && season.value === 'christmas') props.push(':piles="false"')
  return `<script setup>\nimport { SeasonFx } from 'season-fx/vue'\n<\/script>\n\n<template>\n  <SeasonFx ${props.join(' ')} />\n</template>`
})

const copy = async () => {
  await navigator.clipboard.writeText(snippet.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}
</script>

<template>
  <SeasonFx ref="fx" v-model:intensity="intensity" v-model:muted="muted" :season="season" :density="density" :size="size" :speed="speed" :cursor="cursor" :piles="piles" storage-key="seasonFxDemo" />

  <div class="layout">
    <main>
      <h1>Snow that sticks</h1>
      <p class="lede">
        season-fx puts a seasonal effect behind your page: falling flakes at Christmas, bats at Halloween, hearts, petals. At Christmas the
        flakes settle on the tops of your headings.
      </p>
      <p>Move the mouse through the flakes. Hold a button and drag: they hold still. Scroll or zoom: still. Let go and they glide again.</p>

      <h2>Piles on headings</h2>
      <p>
        Each heading is painted once on a hidden canvas. A flake that reaches a letter stays, up to four pixels high. Change the text or the
        font and the pile starts over; it never redraws while you scroll.
      </p>

      <h2>Light and dark</h2>
      <p>The colours come from three CSS custom properties. Switch the theme on the right: the flakes are recoloured in place, not respawned.</p>

      <h2>Kind to the page</h2>
      <p>
        The layer sits behind the content and ignores the pointer. It stops under reduced motion, pauses in a hidden tab and keeps off touch
        screens' cursor logic. Outside a season window nothing is even downloaded.
      </p>

      <h2>Your code</h2>
      <p>The snippet in the panel always matches the settings. Copy it into a Vue or Nuxt app and you have this page's effect.</p>
    </main>

    <div class="panel-slot">
      <aside class="panel" aria-label="Playground">
        <section>
          <h3>Season</h3>
          <div class="row">
            <button v-for="id in SEASONS" :key="id" class="btn" type="button" :aria-pressed="season === id" @click="season = id">{{ SEASON_LABEL[id] }}</button>
          </div>
        </section>

        <section>
          <h3>Page</h3>
          <div class="row">
            <button class="btn" type="button" :aria-pressed="theme === 'light'" @click="theme = 'light'">Light</button>
            <button class="btn" type="button" :aria-pressed="theme === 'dark'" @click="theme = 'dark'">Dark</button>
            <button class="btn" type="button" :aria-pressed="!muted" data-testid="toggle" @click="muted = !muted">{{ muted ? 'Effect off' : 'Effect on' }}</button>
          </div>
        </section>

        <section class="sliders">
          <h3>Look</h3>
          <label class="slider">
            Intensity
            <input v-model.number="intensity" type="range" min="0" max="1" step="0.05" data-testid="intensity" />
            <output>{{ Math.round((intensity ?? 0.5) * 100) }}%</output>
          </label>
          <label v-for="s in sliders" :key="s.key" class="slider">
            {{ s.label }}
            <input v-model.number="s.model.value" type="range" :min="s.min" :max="s.max" :step="s.step" :data-testid="s.key" />
            <output>{{ s.model.value }}×</output>
          </label>
          <label class="check"><input v-model="cursor" type="checkbox" data-testid="cursor" /> Flakes react to the cursor</label>
          <label class="check"><input v-model="piles" type="checkbox" :disabled="season !== 'christmas'" data-testid="piles" /> Snow piles up on headings</label>
          <p v-if="season !== 'christmas'" class="hint">Piles are a Christmas thing.</p>
        </section>

        <section>
          <div class="code-head">
            <h3>Code</h3>
            <button class="btn" type="button" data-testid="copy" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
          </div>
          <pre data-testid="snippet">{{ snippet }}</pre>
        </section>
      </aside>
    </div>
  </div>
</template>
