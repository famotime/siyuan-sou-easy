const EDITOR_CONTEXT_EVENT_NAMES = [
  'switch-protyle',
  'click-editorcontent',
  'loaded-protyle-dynamic',
  'loaded-protyle-static',
  'destroy-protyle',
] as const

/** 思源内核/前端会改变笔记本列表或打开状态的 ws-main cmd 集合 */
export const NOTEBOOK_CHANGE_WS_COMMANDS = new Set([
  'mount',
  'closeBox',
  'removeBox',
  'createnotebook',
  'renamenotebook',
  'reloadNotebookInfo',
  'reloadFiletree',
  'syncMergeResult',
  'notebookSortChanged',
])

const NOTEBOOK_SYNC_DIRECT_EVENTS = [
  'opened-notebook',
  'closed-notebook',
  'sync-end',
] as const

interface EventBusLike {
  off: (eventName: string, handler: (...args: any[]) => void) => void
  on: (eventName: string, handler: (...args: any[]) => void) => void
}

export function isNotebookChangeWsCommand(cmd: unknown): boolean {
  return typeof cmd === 'string' && NOTEBOOK_CHANGE_WS_COMMANDS.has(cmd)
}

export function bindEditorContextEvents(eventBus: EventBusLike, handler: (...args: any[]) => void) {
  EDITOR_CONTEXT_EVENT_NAMES.forEach((eventName) => {
    eventBus.on(eventName, handler)
  })
}

export function unbindEditorContextEvents(eventBus: EventBusLike, handler: (...args: any[]) => void) {
  EDITOR_CONTEXT_EVENT_NAMES.forEach((eventName) => {
    eventBus.off(eventName, handler)
  })
}

/**
 * 订阅思源笔记本列表变更与同步事件（在插件卸载时需成对调用 unbindNotebookSyncEvents）
 */
export function bindNotebookSyncEvents(
  eventBus: EventBusLike,
  wsMainHandler: (...args: any[]) => void,
  directHandler: (...args: any[]) => void,
) {
  eventBus.on('ws-main', wsMainHandler)
  NOTEBOOK_SYNC_DIRECT_EVENTS.forEach((eventName) => {
    eventBus.on(eventName, directHandler)
  })
}

export function unbindNotebookSyncEvents(
  eventBus: EventBusLike,
  wsMainHandler: (...args: any[]) => void,
  directHandler: (...args: any[]) => void,
) {
  eventBus.off('ws-main', wsMainHandler)
  NOTEBOOK_SYNC_DIRECT_EVENTS.forEach((eventName) => {
    eventBus.off(eventName, directHandler)
  })
}
