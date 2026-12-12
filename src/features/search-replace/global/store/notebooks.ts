import type { NotebookInfo } from '../kernel-query'
import { ref } from 'vue'
import { fetchNotebooksResult } from '../kernel-query'
import { executeGlobalSearch } from './search-actions'
import { globalSearchState } from './state'

/** 当前已打开的笔记本列表（由 store 统一维护，供 Dock 与筛选栏响应式共享） */
export const globalNotebooks = ref<NotebookInfo[]>([])

let refreshSeq = 0
let debounceTimer: ReturnType<typeof setTimeout> | null = null

export interface RefreshGlobalNotebooksOptions {
  /** 失效的 notebookId 被自动清理且当前存在已执行搜索时，是否自动重跑检索 */
  reSearchOnPrune?: boolean
}

function pruneStaleNotebookFilter(openNotebooks: NotebookInfo[]): boolean {
  const currentNotebookId = globalSearchState.filters.notebookId
  if (!currentNotebookId) {
    return false
  }
  const stillOpen = openNotebooks.some((nb) => nb.id === currentNotebookId)
  if (stillOpen) {
    return false
  }
  globalSearchState.filters.notebookId = undefined
  return true
}

/**
 * 从思源内核拉取最新打开的笔记本列表，并清理已关闭或已删除的失效 notebookId。
 * 请求失败或响应结构异常时保留现有列表与选中态，避免瞬时故障误清空过滤条件。
 */
export async function refreshGlobalNotebooks(
  options: RefreshGlobalNotebooksOptions = {},
): Promise<NotebookInfo[]> {
  cancelGlobalNotebooksRefresh()
  const seq = ++refreshSeq
  const result = await fetchNotebooksResult()
  if (seq !== refreshSeq) {
    return globalNotebooks.value
  }
  if (!result.ok) {
    return globalNotebooks.value
  }

  globalNotebooks.value = result.notebooks
  const pruned = pruneStaleNotebookFilter(result.notebooks)
  if (pruned && options.reSearchOnPrune) {
    const currentQuery = globalSearchState.query.trim()
    if (currentQuery && currentQuery === globalSearchState.searchedQuery) {
      void executeGlobalSearch()
    }
  }
  return globalNotebooks.value
}

/**
 * 防抖调度一次笔记本列表刷新，合并短时间内的连续内核/文档树事件。
 */
export function scheduleRefreshGlobalNotebooks(delayMs = 120): void {
  cancelGlobalNotebooksRefresh()
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void refreshGlobalNotebooks({ reSearchOnPrune: true })
  }, delayMs)
}

/**
 * 取消尚未触发的防抖刷新定时器。
 */
export function cancelGlobalNotebooksRefresh(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
}

/**
 * 重置笔记本列表缓存（主要用于测试清理）。
 */
export function resetGlobalNotebooks(): void {
  cancelGlobalNotebooksRefresh()
  refreshSeq += 1
  globalNotebooks.value = []
}
