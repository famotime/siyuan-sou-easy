import type { DocAggregateNode } from '@/features/search-replace/global/types'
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
import { globalSearchState } from '@/features/search-replace/global/store'
import ExportResultsModal from '@/features/search-replace/global/ui/ExportResultsModal.vue'

describe('exportResultsModal', () => {
  const sampleResults: DocAggregateNode[] = [
    {
      rootId: 'root-1',
      boxId: 'box-1',
      hpath: '/技术/Vue3',
      docTitle: 'Vue3实战',
      updated: '',
      created: '',
      collapsed: false,
      totalCount: 1,
      matches: [
        {
          matchId: 'm1',
          blockId: 'block-101',
          rootId: 'root-1',
          blockType: 'p',
          matchedText: '响应式',
          prefixText: 'Vue3 的核心是',
          suffixText: '机制',
          previewText: 'Vue3 的核心是响应式机制',
          segments: [],
          fullContent: 'Vue3 的核心是响应式机制，这里是超过三十六个字符的完整正文内容',
          sort: 0,
          updated: '',
          created: '',
          hpath: '',
          box: '',
          selectedForReplace: true,
          startOffset: 0,
          endOffset: 0,
        },
      ],
    },
  ]

  let originalResults: DocAggregateNode[]
  let originalSearchedQuery: string
  let originalQuery: string
  let originalStatusMessage: string | undefined
  let originalClipboard: Clipboard | undefined

  beforeEach(() => {
    originalResults = globalSearchState.results
    originalSearchedQuery = globalSearchState.searchedQuery
    originalQuery = globalSearchState.query
    originalStatusMessage = globalSearchState.statusMessage
    originalClipboard = navigator.clipboard

    globalSearchState.results = sampleResults
    globalSearchState.searchedQuery = '响应式'
    globalSearchState.query = '响应式'
    globalSearchState.statusMessage = undefined
  })

  afterEach(() => {
    globalSearchState.results = originalResults
    globalSearchState.searchedQuery = originalSearchedQuery
    globalSearchState.query = originalQuery
    globalSearchState.statusMessage = originalStatusMessage
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    })
    document.body.innerHTML = ''
  })

  it('renders plain text option as the fourth button and copies plain text without ids or markdown', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const onClose = vi.fn()
    const container = document.createElement('div')
    const app = createApp(ExportResultsModal, {
      visible: true,
      onClose,
    })
    app.mount(container)
    await nextTick()

    const buttons = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.sfsr-popup-btn'))
    expect(buttons.map((btn) => btn.textContent?.trim())).toEqual([
      '复制为 Markdown 链接列表',
      "复制为思源块引用列表 ((id '锚文本'))",
      '复制为思源 SQL 嵌入块',
      '复制为纯文本',
    ])

    buttons[3].click()
    await Promise.resolve()
    await nextTick()

    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith([
      '搜索结果：响应式',
      '',
      'Vue3实战',
      'Vue3 的核心是响应式机制，这里是超过三十六个字符的完整正文内容',
    ].join('\n'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(globalSearchState.statusMessage).toBe('已复制纯文本到剪贴板')

    app.unmount()
  })
})
