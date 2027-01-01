<script setup>
import { computed, ref, watch } from 'vue'
import { useData } from 'vitepress'

const { page, lang } = useData()
const state = ref('idle')

// The English home page comes from a route with parameters.
const isHome = computed(
  () => page.value.params || /^[a-z]{2}\/(overview\/)?index\.md$/.test(page.value.relativePath)
)

const labels = computed(() =>
  lang.value === 'ja'
    ? { idle: 'Markdown でコピー', copied: 'コピーしました', failed: 'コピーできませんでした' }
    : { idle: 'Copy as Markdown', copied: 'Copied', failed: 'Could not copy' }
)

async function load() {
  const response = await fetch(`/${page.value.relativePath}`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return new Blob([await response.text()], { type: 'text/plain' })
}

// Safari allows the copy only when it starts within the click, so the text is
// handed over as a promise.
async function copy() {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': load() })])
    state.value = 'copied'
  } catch {
    state.value = 'failed'
  }
  setTimeout(() => (state.value = 'idle'), 2000)
}

watch(() => page.value.relativePath, () => (state.value = 'idle'))
</script>

<template>
  <button v-if="!isHome" class="CopyMarkdown" type="button" @click="copy">
    <span aria-live="polite">{{ labels[state] }}</span>
  </button>
</template>

<style scoped>
.CopyMarkdown {
  align-self: flex-start;
  margin-bottom: 16px;
  padding: 0 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  line-height: 30px;
  color: var(--vp-c-text-2);
  transition: color 0.25s, border-color 0.25s;
}

.CopyMarkdown:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}
</style>
