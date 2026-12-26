<template>
  <div class="lang" role="group" :aria-label="t.language">
    <component :is="Select" v-if="Select" :languages="options" :model-value="current" :placeholder="t.language" :is-dark="dark" @update:model-value="pick" />
    <!-- Same size as the closed field, so the swap after mount moves nothing. -->
    <div v-else class="lang-field" aria-hidden="true">
      <img class="lang-flag" :src="current.flag_country" alt="" />
      <span class="lang-name">{{ current.search_alias }}</span>
      <ChevronDown class="lang-caret" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, markRaw, onMounted, shallowRef, type Component } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import { LANGS, isLang } from './i18n'
import { lang, setLang, t } from './i18n/runtime'

defineProps<{ dark: boolean }>()

// The picker (langie SDK, fuzzy search) is a separate chunk, fetched right after mount; its styles come in a separate file.
const Select = shallowRef<Component | null>(null)
onMounted(async () => {
  const [{ LanguageSelect }] = await Promise.all([import('langie/components'), import('langie/dist/index.css')])
  Select.value = markRaw(LanguageSelect)
})

// The SDK shows `search_alias` as the label and matches it, `native_name` follows in brackets: the label is the language's own
// name and the English one is still searchable.
const options = LANGS.map((l) => ({ code: l.code, name: l.english, native_name: l.english, search_alias: l.name, flag_country: `https://flagcdn.com/${l.flag}.svg` }))
const current = computed(() => options.find((o) => o.code === lang.value)!)

const pick = (picked: { code: string } | null) => {
  if (picked && isLang(picked.code)) setLang(picked.code)
}
</script>

<style scoped>
.lang {
  position: relative;
}
.lang-field {
  display: flex;
  height: 2.75rem;
  align-items: center;
  gap: 0.5rem;
  padding-inline: 0.75rem;
  border: 1px solid var(--line);
  border-radius: 0.5rem;
  background: var(--card);
  color: var(--text);
  font-size: 0.833rem;
  font-weight: 500;
}
.lang-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lang-caret {
  flex: none;
  width: 1em;
  height: 1em;
  color: var(--muted);
}
.lang-flag {
  flex: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--line);
  object-fit: cover;
}
/* The SDK paints with its own palette (vars set on the field, `!important` on the label colour): the site's tokens go on
   the same elements, so the picker follows light and dark with the rest of the page. */
.lang :deep(.multiselect) {
  --ms-bg: var(--card);
  --ms-bg-disabled: var(--card);
  --ms-color: var(--text);
  --ms-placeholder-color: var(--muted);
  --ms-border-color: var(--line);
  --ms-ring-color: color-mix(in srgb, var(--accent) 35%, transparent);
  --ms-caret-color: var(--muted);
  --ms-radius: 0.5rem;
  --ms-dropdown-radius: 0.5rem;
  --ms-max-height: 16rem;
  --ms-dropdown-bg: var(--card);
  --ms-dropdown-border-color: var(--line);
  --ms-dropdown-color: var(--text);
  --ms-option-bg-pointed: var(--accent-soft);
  --ms-option-color-pointed: var(--text);
  --ms-option-bg-selected: var(--accent);
  --ms-option-color-selected: var(--on-accent);
  --ms-empty-color: var(--muted);
  min-width: 0;
  min-height: 2.75rem;
  color: var(--text);
}
/* The field is narrower than a language name with its English spelling: the list opens wider, towards the page centre. */
.lang :deep(.multiselect-dropdown) {
  inset-inline: auto -1px;
  min-width: min(18rem, calc(100vw - 32px));
}
.lang :deep(.multiselect-search) {
  color: var(--text);
  font-size: 1rem;
}
.lang :deep(.multiselect-option) {
  min-height: 2.75rem;
}
/* The caret sits over the right end of the label: the label stops before it. The SDK's own padding is `!important`. */
.lang :deep(.multiselect-single-label) {
  padding-inline-end: 2.25rem !important;
}
.lang :deep(.language-text) {
  color: var(--text) !important;
  font-size: 0.833rem;
  font-weight: 500;
}
.lang :deep(.native-name),
.lang :deep(.multiselect-no-results) {
  color: var(--muted);
}
.lang :deep(.lang-flag) {
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--line);
}
</style>
