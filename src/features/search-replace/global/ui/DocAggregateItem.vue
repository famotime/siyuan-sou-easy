<template>
  <div
    class="sfsr-doc-item"
    :class="{ 'sfsr-doc-item--collapsed': doc.collapsed }"
  >
    <div
      class="sfsr-doc-item__header"
      @click="onToggleCollapse"
    >
      <span
        class="sfsr-doc-item__arrow"
        :class="{ 'sfsr-doc-item__arrow--expanded': !doc.collapsed }"
      >
        <WireframeIcon
          name="chevron"
          :size="11"
        />
      </span>

      <span class="sfsr-doc-item__icon">
        <WireframeIcon
          name="document"
          :size="13"
        />
      </span>

      <span
        class="sfsr-doc-item__title ariaLabel"
        data-position="parentE"
        :aria-label="docTooltip || undefined"
      >
        {{ doc.docTitle }}
      </span>

      <span
        v-if="doc.hpath"
        class="sfsr-doc-item__path ariaLabel"
        data-position="parentE"
        :aria-label="docTooltip || undefined"
      >
        {{ doc.hpath }}
      </span>

      <span class="sfsr-doc-item__count">
        {{ doc.totalCount }}
      </span>
    </div>

    <div
      v-if="!doc.collapsed"
      class="sfsr-doc-item__matches"
    >
      <div
        v-for="match in doc.matches"
        :key="match.matchId"
        class="sfsr-match-item"
        :class="{
          'sfsr-match-item--selected': isSelected(match.matchId),
          'sfsr-match-item--visited': isVisited(match.matchId),
        }"
        @click="onClickMatch(match)"
      >
        <span
          class="sfsr-match-item__type-badge"
          :class="`sfsr-match-item__type-badge--${match.blockType || 'p'}`"
        >
          {{ formatBlockType(match.blockType, match) }}
        </span>

        <span class="sfsr-match-item__snippet">
          <template
            v-for="(seg, idx) in match.segments"
            :key="idx"
          >
            <mark
              v-if="seg.isMatch"
              class="sfsr-match-item__highlight"
            >{{ seg.text }}</mark>
            <span v-else>{{ seg.text }}</span>
          </template>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  DocAggregateNode,
  GlobalBlockType,
  GlobalMatchSnippet,
} from '../types'
import { computed } from 'vue'
import WireframeIcon from '@/components/SiyuanTheme/WireframeIcon.vue'
import { t } from '@/i18n/runtime'
import {
  globalSearchState,
  navigateToGlobalMatch,
  toggleDocCollapse,
} from '../store'

const props = defineProps<{
  doc: DocAggregateNode
}>()

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const docTooltip = computed(() => {
  const rawTitle = props.doc.docTitle?.trim() || ''
  const rawPath = props.doc.hpath?.trim() || ''

  const titleHtml = rawTitle ? `<b>${escapeHtml(rawTitle)}</b>` : ''
  const pathHtml = rawPath ? `<small class="ft__on-surface" style="font-size: 11px;">${escapeHtml(rawPath)}</small>` : ''

  if (rawTitle && rawPath && rawTitle !== rawPath) {
    return `${titleHtml}<br>${pathHtml}`
  }
  return titleHtml || pathHtml
})

function onToggleCollapse() {
  toggleDocCollapse(props.doc.rootId)
}

function onClickMatch(match: GlobalMatchSnippet) {
  navigateToGlobalMatch(match)
}

function isSelected(matchId: string) {
  return globalSearchState.selectedMatchId === matchId
}

function isVisited(matchId: string) {
  return globalSearchState.visitedMatchIds?.has(matchId) ?? false
}

function formatBlockType(type: GlobalBlockType, match?: GlobalMatchSnippet): string {
  // 1. 标题块：h1-h6 或 type 为 h，明确标识为“标题”
  if (type === 'h' || (match?.subType && /^h[1-6]$/i.test(match.subType))) {
    return t('globalBlockTypeH')
  }

  // 2. 文档根块：type 为 d/doc，或者块ID为根文档ID，标识为“文档”
  if (type === 'd' || type === 'doc' || (match && match.blockId === match.rootId)) {
    return t('globalBlockTypeD')
  }

  // 3. 具体已支持的细分块类型
  switch (type) {
    case 'p': return t('globalBlockTypeP')
    case 'c': return t('globalBlockTypeC')
    case 't': return t('globalBlockTypeT')
    case 'l': return t('globalBlockTypeL')
    case 'i': return t('globalBlockTypeI')
    case 'b': return t('globalBlockTypeB')
    case 'm': return t('globalBlockTypeM')
    case 's': return t('globalBlockTypeS')
    case 'av': return t('globalBlockTypeAv')
    // 4. 其余所有未细分的块类型标识为“块”
    default: return t('globalBlockTypeFallback')
  }
}
</script>

<style scoped>
.sfsr-doc-item {
  border-bottom: 1px solid var(--b3-border-color, rgba(128, 128, 128, 0.15));
}

.sfsr-doc-item__header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  cursor: pointer;
  user-select: none;
  background-color: var(--b3-theme-surface, transparent);
  transition: background-color 0.15s ease;
}

.sfsr-doc-item__header:hover {
  background-color: var(--b3-theme-surface-hover, var(--b3-list-hover, rgba(128, 128, 128, 0.08)));
}

.sfsr-doc-item__arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  color: var(--b3-theme-on-surface-light);
  transition: transform 0.15s cubic-bezier(0.4, 0, 0.2, 1);
}

.sfsr-doc-item__arrow--expanded {
  transform: rotate(90deg);
}

.sfsr-doc-item__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--b3-theme-primary);
  opacity: 0.85;
}

.sfsr-doc-item__title {
  font-weight: 600;
  font-size: 12px;
  color: var(--b3-theme-on-background);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sfsr-doc-item__path {
  font-size: 11px;
  color: var(--b3-theme-on-surface);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  margin-left: 4px;
}

.sfsr-doc-item__count {
  font-size: 11px;
  min-width: 18px;
  height: 18px;
  box-sizing: border-box;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--b3-theme-primary);
  color: var(--b3-theme-on-primary, #ffffff) !important;
  font-weight: bold;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.sfsr-doc-item__matches {
  padding-left: 20px;
}

.sfsr-match-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 5px 8px;
  font-size: 12px;
  cursor: pointer;
  line-height: 1.5;
  border-radius: 4px;
  transition: background-color 0.15s ease;
}

.sfsr-match-item:hover {
  background-color: var(--b3-theme-surface-hover, var(--b3-list-hover, rgba(128, 128, 128, 0.08)));
}

.sfsr-match-item--selected {
  background-color: var(--sfsr-primary-light, var(--b3-theme-primary-lightest, rgba(66, 133, 244, 0.15)));
}

.sfsr-match-item--visited .sfsr-match-item__snippet {
  color: var(--sfsr-text-visited, #7c3aed);
}

.sfsr-match-item__type-badge {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 3px;
  background: var(--b3-theme-surface-lighter, rgba(128, 128, 128, 0.12));
  color: var(--b3-theme-on-surface);
  white-space: nowrap;
  font-family: var(--sfsr-font-family-base, inherit);
}

.sfsr-match-item__type-badge--h {
  background: var(--sfsr-primary-light, rgba(66, 133, 244, 0.12));
  color: var(--b3-theme-primary);
}

.sfsr-match-item__type-badge--c {
  font-family: var(--sfsr-font-family-mono, monospace);
  background: rgba(128, 128, 128, 0.18);
}

.sfsr-match-item__snippet {
  color: var(--b3-theme-on-surface);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  transition: color 0.15s ease;
}

.sfsr-match-item__highlight {
  background-color: var(--sfsr-highlight-bg, color-mix(in srgb, var(--sfsr-highlight-color, #ffc400) 28%, transparent));
  color: var(--sfsr-text-primary, var(--b3-theme-on-background, #222222));
  box-shadow: inset 0 0 0 1px var(--sfsr-highlight-border, color-mix(in srgb, var(--sfsr-highlight-color, #ffc400) 56%, transparent));
  font-weight: 600;
  padding: 0 2px;
  border-radius: 2px;
}
</style>
