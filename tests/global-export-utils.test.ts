// @vitest-environment node

import type { DocAggregateNode } from '@/features/search-replace/global/types'
import {
  describe,
  expect,
  it,
} from 'vitest'
import {
  exportAsBlockRefs,
  exportAsEmbedQuery,
  exportAsMarkdownLinks,
  exportAsPlainText,
} from '@/features/search-replace/global/export-utils'

describe('export-utils', () => {
  const sampleDocs: DocAggregateNode[] = [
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
          fullContent: 'Vue3 的核心是响应式机制',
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

  it('exports block matches with group heading and truncated preview without keyword prefix', () => {
    const md = exportAsMarkdownLinks(sampleDocs, '响应式')
    expect(md).toBe([
      '## 搜索结果：响应式',
      '',
      '### Vue3实战',
      '- [Vue3 的核心是响应式机制](siyuan://blocks/block-101)',
    ].join('\n'))

    const refs = exportAsBlockRefs(sampleDocs, '响应式')
    expect(refs).toBe([
      '## 搜索结果：响应式',
      '',
      '### Vue3实战',
      "- ((block-101 'Vue3 的核心是响应式机制'))",
    ].join('\n'))
  })

  it('exports doc-only matches as flat list of document title links/refs without group headings', () => {
    const docOnlyResults: DocAggregateNode[] = [
      {
        rootId: 'doc-1',
        boxId: 'box-1',
        hpath: '/Builder 的美好时代 20261025',
        docTitle: 'Builder 的美好时代 20261025',
        updated: '',
        created: '',
        collapsed: false,
        totalCount: 1,
        matches: [
          {
            ...sampleDocs[0].matches[0],
            matchId: 'm-doc-1',
            blockId: 'doc-1',
            rootId: 'doc-1',
            blockType: 'd',
            matchedText: '美好时代',
            previewText: 'Builder 的美好时代 20261025',
            fullContent: 'Builder 的美好时代 20261025',
          },
        ],
      },
      {
        rootId: 'doc-2',
        boxId: 'box-1',
        hpath: '/Builder 的美好时代 20261008',
        docTitle: 'Builder 的美好时代 20261008',
        updated: '',
        created: '',
        collapsed: false,
        totalCount: 1,
        matches: [
          {
            ...sampleDocs[0].matches[0],
            matchId: 'm-doc-2',
            blockId: 'doc-2',
            rootId: 'doc-2',
            blockType: 'd',
            matchedText: '美好时代',
            previewText: 'Builder 的美好时代 20261008',
            fullContent: 'Builder 的美好时代 20261008',
          },
        ],
      },
    ]

    const refs = exportAsBlockRefs(docOnlyResults, '美好时代')
    expect(refs).toBe([
      '## 搜索结果：美好时代',
      '',
      "- ((doc-1 'Builder 的美好时代 20261025'))",
      "- ((doc-2 'Builder 的美好时代 20261008'))",
    ].join('\n'))

    const md = exportAsMarkdownLinks(docOnlyResults, '美好时代')
    expect(md).toBe([
      '## 搜索结果：美好时代',
      '',
      '- [Builder 的美好时代 20261025](siyuan://blocks/doc-1)',
      '- [Builder 的美好时代 20261008](siyuan://blocks/doc-2)',
    ].join('\n'))
  })

  it('truncates long block previews and sanitizes quotes/brackets/newlines', () => {
    const longDocs: DocAggregateNode[] = [
      {
        ...sampleDocs[0],
        docTitle: "Doc [1] 'Test'",
        matches: [
          {
            ...sampleDocs[0].matches[0],
            blockId: 'block-long',
            blockType: 'p',
            previewText: "这是一段包含 [方括号] 和 '单引号' 以及\n换行符并且长度显著超过三十六个字符限制的超级长正文内容",
          },
        ],
      },
    ]

    const refs = exportAsBlockRefs(longDocs)
    expect(refs).toContain('- ((block-long \'这是一段包含 [方括号] 和 "单引号" 以及 换行符并且长度显著超过三...\'))')

    const md = exportAsMarkdownLinks(longDocs)
    expect(md).toContain('### Doc [1] \'Test\'')
    expect(md).toContain("- [这是一段包含 \\[方括号\\] 和 '单引号' 以及 换行符并且长度显著超过三...](siyuan://blocks/block-long)")
  })

  it('supports mixed doc-only and block-level documents with clean blank-line separation', () => {
    const mixedDocs: DocAggregateNode[] = [
      {
        ...sampleDocs[0],
        rootId: 'doc-only-1',
        docTitle: '纯文档条目',
        matches: [
          {
            ...sampleDocs[0].matches[0],
            blockId: 'doc-only-1',
            rootId: 'doc-only-1',
            blockType: 'd',
            previewText: '纯文档条目',
          },
        ],
      },
      sampleDocs[0],
    ]

    const refs = exportAsBlockRefs(mixedDocs, '混排')
    expect(refs).toBe([
      '## 搜索结果：混排',
      '',
      "- ((doc-only-1 '纯文档条目'))",
      '',
      '### Vue3实战',
      "- ((block-101 'Vue3 的核心是响应式机制'))",
    ].join('\n'))
  })

  it('returns empty string when no exportable matches exist', () => {
    expect(exportAsBlockRefs([], '关键词')).toBe('')
    expect(exportAsMarkdownLinks([], '关键词')).toBe('')
    expect(exportAsPlainText([], '关键词')).toBe('')
  })

  it('exports as siyuan embed query syntax', () => {
    const embed = exportAsEmbedQuery(sampleDocs)
    expect(embed).toContain("{{select * from blocks where id in ('block-101')}}")
  })

  it('exports plain text with lightweight doc grouping, full content, preserved newlines, and no ids or markdown syntax', () => {
    const docs: DocAggregateNode[] = [
      {
        ...sampleDocs[0],
        rootId: 'root-1',
        docTitle: 'Vue3实战',
        matches: [
          {
            ...sampleDocs[0].matches[0],
            blockId: 'block-101',
            fullContent: '第一段包含超过三十六个字符限制的完整正文内容，不会被截断为省略号，也不附带块 ID',
            previewText: '第一段截断摘要',
          },
          {
            ...sampleDocs[0].matches[0],
            matchId: 'm2',
            blockId: 'block-102',
            fullContent: '  第一行代码\r\n第二行代码  ',
            previewText: '第一行代码...',
          },
        ],
      },
      {
        ...sampleDocs[0],
        rootId: 'root-2',
        docTitle: '表格笔记',
        matches: [
          {
            ...sampleDocs[0].matches[0],
            matchId: 'm3',
            blockId: 'table-1',
            blockType: 't',
            tableRowText: '名称 | 说明超过三十六个字符限制依然需要完整保留整行内容',
            fullContent: '名称 | 说明',
            previewText: '说明...',
          },
        ],
      },
    ]

    expect(exportAsPlainText(docs, '完整')).toBe([
      '搜索结果：完整',
      '',
      'Vue3实战',
      '第一段包含超过三十六个字符限制的完整正文内容，不会被截断为省略号，也不附带块 ID',
      '第一行代码\n第二行代码',
      '',
      '表格笔记',
      '名称 | 说明超过三十六个字符限制依然需要完整保留整行内容',
    ].join('\n'))

    expect(exportAsPlainText(docs)).toBe([
      'Vue3实战',
      '第一段包含超过三十六个字符限制的完整正文内容，不会被截断为省略号，也不附带块 ID',
      '第一行代码\n第二行代码',
      '',
      '表格笔记',
      '名称 | 说明超过三十六个字符限制依然需要完整保留整行内容',
    ].join('\n'))
  })

  it('exports plain text doc-only and mixed results without duplicating doc title', () => {
    const docOnlyResults: DocAggregateNode[] = [
      {
        ...sampleDocs[0],
        rootId: 'doc-1',
        docTitle: 'Builder 的美好时代 20261025',
        matches: [
          {
            ...sampleDocs[0].matches[0],
            matchId: 'm-doc-1',
            blockId: 'doc-1',
            rootId: 'doc-1',
            blockType: 'd',
            fullContent: 'Builder 的美好时代 20261025',
            previewText: 'Builder 的美好时代 20261025',
          },
        ],
      },
      {
        ...sampleDocs[0],
        rootId: 'doc-2',
        docTitle: 'Builder 的美好时代 20261008',
        matches: [
          {
            ...sampleDocs[0].matches[0],
            matchId: 'm-doc-2',
            blockId: 'doc-2',
            rootId: 'doc-2',
            blockType: 'doc',
            fullContent: 'Builder 的美好时代 20261008',
            previewText: 'Builder 的美好时代 20261008',
          },
        ],
      },
    ]

    expect(exportAsPlainText(docOnlyResults, '美好时代')).toBe([
      '搜索结果：美好时代',
      '',
      'Builder 的美好时代 20261025',
      'Builder 的美好时代 20261008',
    ].join('\n'))

    const mixedWithSameDocTitleMatch: DocAggregateNode[] = [
      docOnlyResults[0],
      {
        ...sampleDocs[0],
        rootId: 'root-mixed',
        docTitle: 'Vue3实战',
        matches: [
          {
            ...sampleDocs[0].matches[0],
            matchId: 'm-root-d',
            blockId: 'root-mixed',
            rootId: 'root-mixed',
            blockType: 'd',
            fullContent: 'Vue3实战',
            previewText: 'Vue3实战',
          },
          sampleDocs[0].matches[0],
        ],
      },
    ]

    expect(exportAsPlainText(mixedWithSameDocTitleMatch, '混排')).toBe([
      '搜索结果：混排',
      '',
      'Builder 的美好时代 20261025',
      '',
      'Vue3实战',
      'Vue3 的核心是响应式机制',
    ].join('\n'))
  })
})
