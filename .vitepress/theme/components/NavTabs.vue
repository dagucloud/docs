<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import { VPLink } from 'vitepress/theme'

const { page, theme } = useData()
const row = ref()

const tabs = computed(() => {
  const path = `/${page.value.relativePath}`.replace(/(?:(\/)index)?\.md$/, '$1')
  return theme.value.nav.map((item) => ({
    ...item,
    active: item.activeMatch
      ? new RegExp(item.activeMatch).test(path)
      : item.link === path,
  }))
})

// On a narrow screen the row scrolls sideways; keep the current tab in view.
function showActive() {
  const active = row.value?.querySelector('.active')
  if (active) row.value.scrollLeft = active.offsetLeft - 24
}

onMounted(showActive)
watch(tabs, () => nextTick(showActive))
</script>

<template>
  <nav ref="row" class="NavTabs" aria-label="Sections">
    <VPLink
      v-for="tab in tabs"
      :key="tab.text"
      class="tab"
      :class="{ active: tab.active }"
      :href="tab.link"
      :aria-current="tab.active ? 'true' : undefined"
      no-icon
    >
      {{ tab.text }}
    </VPLink>
  </nav>
</template>

<style scoped>
.NavTabs {
  position: relative;
  display: flex;
  flex-shrink: 0;
  gap: 28px;
  height: var(--nav-tabs-height);
  padding: 0 24px;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 1px solid var(--vp-c-divider);
  background-color: var(--vp-nav-bg-color);
}

.tab {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  border-bottom: 2px solid transparent;
  font-size: 15px;
  font-weight: 500;
  color: var(--vp-c-text-1);
  transition: color 0.25s;
}

.tab:hover,
.tab.active {
  color: var(--vp-c-brand-1);
}

.tab.active {
  border-bottom-color: var(--vp-c-brand-1);
}

@media (min-width: 768px) {
  .NavTabs {
    padding: 0 32px;
  }
}

@media (min-width: 960px) {
  .NavTabs {
    position: fixed;
    top: var(--vp-nav-height);
    right: 0;
    left: 0;
    z-index: var(--vp-z-index-nav);
  }
}

/* Start where the side menu starts. */
@media (min-width: 1440px) {
  .NavTabs {
    padding-left: max(32px, calc((100% - (var(--vp-layout-max-width) - 64px)) / 2));
  }
}
</style>
