import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  createApp,
  nextTick,
} from 'vue'
import {
  destroyGlobalSearchDock,
  initGlobalSearchDock,
  toggleGlobalSearchDock,
} from '@/features/search-replace/global/dock-manager'
import {
  cancelGlobalNotebooksRefresh,
  globalNotebooks,
  globalSearchState,
  refreshGlobalNotebooks,
  resetGlobalNotebooks,
  resetGlobalSearchState,
  scheduleRefreshGlobalNotebooks,
} from '@/features/search-replace/global/store'
import GlobalSearchDockView from '@/features/search-replace/global/ui/GlobalSearchDockView.vue'

const kernelMocks = vi.hoisted(() => ({
  listNotebooks: vi.fn(),
  querySql: vi.fn(),
}))

vi.mock('@/features/search-replace/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/search-replace/kernel')>()
  return {
    ...actual,
    listNotebooks: kernelMocks.listNotebooks,
    querySql: kernelMocks.querySql,
  }
})

async function flushMicrotasks() {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
}

describe('global notebooks auto sync and stale filter pruning', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetGlobalNotebooks()
    resetGlobalSearchState()
    kernelMocks.querySql.mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
    destroyGlobalSearchDock()
    resetGlobalNotebooks()
    resetGlobalSearchState()
    document.body.innerHTML = ''
  })

  it('prunes stale notebookId and re-runs active search when the selected notebook is closed or removed', async () => {
    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [
        {
          id: 'nb-1',
          name: '我的笔记本',
          icon: '',
          closed: false,
        },
        {
          id: 'nb-2',
          name: '题库测试',
          icon: '',
          closed: false,
        },
      ],
    })

    await refreshGlobalNotebooks()
    expect(globalNotebooks.value.map((n) => n.id)).toEqual(['nb-1', 'nb-2'])

    globalSearchState.query = '关键词'
    globalSearchState.searchedQuery = '关键词'
    globalSearchState.filters.notebookId = 'nb-2'

    // 模拟用户关闭/删除 nb-2
    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [
        {
          id: 'nb-1',
          name: '我的笔记本',
          icon: '',
          closed: false,
        },
        {
          id: 'nb-2',
          name: '题库测试',
          icon: '',
          closed: true,
        },
      ],
    })

    await refreshGlobalNotebooks({ reSearchOnPrune: true })
    await flushMicrotasks()

    expect(globalNotebooks.value.map((n) => n.id)).toEqual(['nb-1'])
    expect(globalSearchState.filters.notebookId).toBeUndefined()
    // 失效筛选被清理后应自动重跑当前激活的检索
    expect(kernelMocks.querySql).toHaveBeenCalledTimes(1)
    expect(kernelMocks.querySql.mock.calls[0][0]).not.toContain('nb-2')
  })

  it('keeps existing notebooks and selected filter when kernel request fails, but clears them when all notebooks are genuinely closed', async () => {
    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [{
        id: 'nb-1',
        name: '我的笔记本',
        icon: '',
        closed: false,
      }],
    })
    await refreshGlobalNotebooks()
    globalSearchState.filters.notebookId = 'nb-1'

    // 瞬时请求异常：不应破坏已有列表和选中态
    kernelMocks.listNotebooks.mockRejectedValueOnce(new Error('network error'))
    await refreshGlobalNotebooks({ reSearchOnPrune: true })
    expect(globalNotebooks.value.map((n) => n.id)).toEqual(['nb-1'])
    expect(globalSearchState.filters.notebookId).toBe('nb-1')

    // 所有笔记本都被真实关闭：应同步清空列表与失效选中态
    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [{
        id: 'nb-1',
        name: '我的笔记本',
        icon: '',
        closed: true,
      }],
    })
    await refreshGlobalNotebooks({ reSearchOnPrune: true })
    expect(globalNotebooks.value).toEqual([])
    expect(globalSearchState.filters.notebookId).toBeUndefined()
  })

  it('ignores out-of-order stale refresh responses', async () => {
    let resolveFirst!: (val: any) => void
    let resolveSecond!: (val: any) => void

    kernelMocks.listNotebooks
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirst = resolve
      }))
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveSecond = resolve
      }))

    const firstPromise = refreshGlobalNotebooks()
    const secondPromise = refreshGlobalNotebooks()

    resolveSecond({
      notebooks: [{
        id: 'nb-new',
        name: '最新笔记本',
        icon: '',
        closed: false,
      }],
    })
    await secondPromise

    resolveFirst({
      notebooks: [{
        id: 'nb-old',
        name: '旧笔记本',
        icon: '',
        closed: false,
      }],
    })
    await firstPromise

    expect(globalNotebooks.value.map((n) => n.id)).toEqual(['nb-new'])
  })

  it('debounces burst scheduleRefreshGlobalNotebooks calls and cancels cleanly', async () => {
    vi.useFakeTimers()
    kernelMocks.listNotebooks.mockResolvedValue({
      notebooks: [{
        id: 'nb-1',
        name: '我的笔记本',
        icon: '',
        closed: false,
      }],
    })

    scheduleRefreshGlobalNotebooks(120)
    scheduleRefreshGlobalNotebooks(120)
    scheduleRefreshGlobalNotebooks(120)

    await vi.advanceTimersByTimeAsync(119)
    expect(kernelMocks.listNotebooks).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(kernelMocks.listNotebooks).toHaveBeenCalledTimes(1)

    scheduleRefreshGlobalNotebooks(120)
    cancelGlobalNotebooksRefresh()
    await vi.advanceTimersByTimeAsync(200)
    expect(kernelMocks.listNotebooks).toHaveBeenCalledTimes(1)
  })

  it('refreshes notebook dropdown options when expanding advanced drawer and waking dock', async () => {
    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [
        {
          id: 'nb-1',
          name: '我的笔记本',
          icon: '',
          closed: false,
        },
        {
          id: 'nb-2',
          name: '222',
          icon: '',
          closed: false,
        },
        {
          id: 'nb-3',
          name: '题库测试',
          icon: '',
          closed: false,
        },
      ],
    })

    const container = document.createElement('div')
    document.body.appendChild(container)
    const app = createApp(GlobalSearchDockView)
    app.mount(container)
    await flushMicrotasks()

    expect(globalNotebooks.value.map((n) => n.name)).toEqual(['我的笔记本', '222', '题库测试'])

    // 模拟后续在文档树中关闭/删除了 222 和 题库测试，并选中过 nb-3
    globalSearchState.filters.notebookId = 'nb-3'
    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [
        {
          id: 'nb-1',
          name: '我的笔记本',
          icon: '',
          closed: false,
        },
      ],
    })

    const actionButtons = container.querySelectorAll('.sfsr-dock-action-btn')
    const filterBtn = actionButtons[3] as HTMLButtonElement
    filterBtn.click()
    await flushMicrotasks()

    const options = Array.from(container.querySelectorAll('.sfsr-pill-select option')).map((o) => o.textContent?.trim())
    expect(options).toEqual(['全部笔记本', '我的笔记本'])
    expect(globalSearchState.filters.notebookId).toBeUndefined()

    app.unmount()

    // 验证 toggleGlobalSearchDock 重新激活时也会兜底刷新列表
    const dockEl = document.createElement('div')
    document.body.appendChild(dockEl)
    const tabBtn = document.createElement('button')
    tabBtn.setAttribute('data-type', 'siyuan-sou-easy-dock-tab')
    document.body.appendChild(tabBtn)

    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [{
        id: 'nb-1',
        name: '我的笔记本',
        icon: '',
        closed: false,
      }],
    })
    initGlobalSearchDock(dockEl)
    await flushMicrotasks()

    kernelMocks.listNotebooks.mockResolvedValueOnce({
      notebooks: [
        {
          id: 'nb-1',
          name: '我的笔记本',
          icon: '',
          closed: false,
        },
        {
          id: 'nb-4',
          name: '新打开笔记本',
          icon: '',
          closed: false,
        },
      ],
    })
    toggleGlobalSearchDock(false)
    await flushMicrotasks()

    expect(globalNotebooks.value.map((n) => n.id)).toEqual(['nb-1', 'nb-4'])
  })
})
