// @vitest-environment node

import type { RawBlockRecord } from '@/features/search-replace/global/types'
import {
  describe,
  expect,
  it,
} from 'vitest'
import {
  aggregateBlocksToDocs,
  extractContextSnippet,
  extractDocTitleFromHpath,
  findMatchesInBlock,
  sortDocAggregateNodes,
} from '@/features/search-replace/global/doc-aggregator'

describe('doc-aggregator', () => {
  describe('extractDocTitleFromHpath', () => {
    it('extracts title correctly from deep hpath', () => {
      expect(extractDocTitleFromHpath('/知识库/技术沉淀/Vue3核心原理')).toBe('Vue3核心原理')
      expect(extractDocTitleFromHpath('/单文档')).toBe('单文档')
      expect(extractDocTitleFromHpath('')).toBe('未命名文档')
    })
  })

  describe('extractContextSnippet', () => {
    it('extracts short text snippet cleanly', () => {
      const fullText = '这里是前文内容。目标关键词就在这里出现！后文继续阐述。'
      const start = fullText.indexOf('目标关键词')
      const end = start + '目标关键词'.length
      const snippet = extractContextSnippet(fullText, start, end)

      expect(snippet.matchedText).toBe('目标关键词')
      expect(snippet.prefixText).toContain('这里是前文内容')
      expect(snippet.suffixText).toContain('就在这里出现')
      expect(snippet.previewText).toContain('目标关键词')
    })

    it('adds ellipsis when surrounding text exceeds bounds', () => {
      const longPrefix = 'A'.repeat(80)
      const longSuffix = 'B'.repeat(80)
      const fullText = `${longPrefix}KEYWORD${longSuffix}`
      const start = longPrefix.length
      const end = start + 'KEYWORD'.length
      const snippet = extractContextSnippet(fullText, start, end, 30)

      expect(snippet.prefixText.startsWith('...')).toBe(true)
      expect(snippet.suffixText.endsWith('...')).toBe(true)
    })
  })

  describe('findMatchesInBlock', () => {
    it('finds all occurrences in a block and returns single consolidated match snippet', () => {
      const block: RawBlockRecord = {
        id: 'block-1',
        root_id: 'doc-1',
        box: 'box-1',
        path: '/d1.sy',
        hpath: '/测试/文档1',
        content: '思源笔记是一款优秀的笔记工具，思源支持本地双链。',
        type: 'p',
        created: '20261005120000',
        updated: '20261005120000',
      }

      const matches = findMatchesInBlock(block, '思源')
      // 同一内容块仅返回 1 条结果项，避免重复展示
      expect(matches).toHaveLength(1)
      expect(matches[0].blockId).toBe('block-1')
      expect(matches[0].occurrences).toHaveLength(2)
      expect(matches[0].occurrences![0].text).toBe('思源')
      expect(matches[0].occurrences![1].text).toBe('思源')
      // 同时在该条目内高亮所有命中关键词
      const matchedSegments = matches[0].segments.filter((s) => s.isMatch)
      expect(matchedSegments).toHaveLength(2)
    })

    it('supports regex and wholeWord options with block-level deduplication', () => {
      const block: RawBlockRecord = {
        id: 'block-2',
        root_id: 'doc-1',
        box: 'box-1',
        path: '/d1.sy',
        hpath: '/测试/文档1',
        content: 'apple apples apple',
        type: 'p',
        created: '20261005120000',
        updated: '20261005120000',
      }

      const wholeWordMatches = findMatchesInBlock(block, 'apple', { wholeWord: true })
      expect(wholeWordMatches).toHaveLength(1)
      expect(wholeWordMatches[0].occurrences).toHaveLength(2)

      const regexMatches = findMatchesInBlock(block, 'apple[s]?', { useRegex: true })
      expect(regexMatches).toHaveLength(1)
      expect(regexMatches[0].occurrences).toHaveLength(3)
    })

    it('returns only 1 item for document title containing multiple keywords', () => {
      const docBlock: RawBlockRecord = {
        id: 'doc-phone',
        root_id: 'doc-phone',
        box: 'box-1',
        path: '/phone.sy',
        hpath: '/测试/海信双屏手机A2 PRO和海信双屏手机A6',
        content: '海信双屏手机A2 PRO和海信双屏手机A6',
        type: 'd',
        created: '20261005120000',
        updated: '20261005120000',
      }

      const matches = findMatchesInBlock(docBlock, '手机')
      expect(matches).toHaveLength(1)
      expect(matches[0].occurrences).toHaveLength(2)
      const highlights = matches[0].segments.filter((s) => s.isMatch)
      expect(highlights).toHaveLength(2)
      expect(highlights.every((h) => h.text === '手机')).toBe(true)
    })
  })

  describe('aggregateBlocksToDocs', () => {
    it('groups multiple blocks by root_id and uses root block title if available', () => {
      const blocks: RawBlockRecord[] = [
        {
          id: 'doc-1',
          root_id: 'doc-1',
          box: 'box-1',
          path: '/d1.sy',
          hpath: '/我的项目/项目规划',
          content: '项目规划',
          type: 'd',
          created: '20261005100000',
          updated: '20261005100000',
        },
        {
          id: 'b-1',
          root_id: 'doc-1',
          box: 'box-1',
          path: '/d1.sy',
          hpath: '/我的项目/项目规划',
          content: '第一阶段核心任务包含全库搜索。',
          type: 'h',
          created: '20261005100000',
          updated: '20261005110000',
          sort: 1,
        },
        {
          id: 'b-2',
          root_id: 'doc-1',
          box: 'box-1',
          path: '/d1.sy',
          hpath: '/我的项目/项目规划',
          content: '第二阶段实现全库安全替换。',
          type: 'p',
          created: '20261005100000',
          updated: '20261005120000',
          sort: 2,
        },
        {
          id: 'b-3',
          root_id: 'doc-2',
          box: 'box-2',
          path: '/d2.sy',
          hpath: '/随笔/未命名随笔',
          content: '随笔中也提到了全库。',
          type: 'p',
          created: '20261005130000',
          updated: '20261005130000',
          sort: 1,
        },
      ]

      const docs = aggregateBlocksToDocs(blocks, '全库')
      expect(docs).toHaveLength(2)

      const doc1 = docs.find((d) => d.rootId === 'doc-1')!
      expect(doc1.docTitle).toBe('项目规划')
      expect(doc1.matches).toHaveLength(2)
      expect(doc1.totalCount).toBe(2)

      const doc2 = docs.find((d) => d.rootId === 'doc-2')!
      expect(doc2.docTitle).toBe('未命名随笔')
      expect(doc2.matches).toHaveLength(1)
    })

    it('filters out non-document blocks when docOnly is true', () => {
      const blocks: RawBlockRecord[] = [
        {
          id: 'doc-1',
          root_id: 'doc-1',
          box: 'box-1',
          path: '/d1.sy',
          hpath: '/知识库/深圳绿道',
          content: '深圳绿道',
          type: 'd',
          created: '20261005100000',
          updated: '20261005100000',
        },
        {
          id: 'b-p1',
          root_id: 'doc-1',
          box: 'box-1',
          path: '/d1.sy',
          hpath: '/知识库/深圳绿道',
          content: '段落中也有深圳内容',
          type: 'p',
          created: '20261005100000',
          updated: '20261005110000',
        },
        {
          id: 'b-p2',
          root_id: 'doc-2',
          box: 'box-1',
          path: '/d2.sy',
          hpath: '/知识库/其他文章',
          content: '只有段落包含深圳',
          type: 'p',
          created: '20261005100000',
          updated: '20261005110000',
        },
      ]

      const docs = aggregateBlocksToDocs(blocks, '深圳', { docOnly: true })
      expect(docs).toHaveLength(1)
      expect(docs[0].rootId).toBe('doc-1')
      expect(docs[0].matches).toHaveLength(1)
      expect(docs[0].matches[0].blockType).toBe('d')
    })

    it('keeps document and heading blocks while filtering out paragraphs when searchScope is heading', () => {
      const blocks: RawBlockRecord[] = [
        {
          id: 'doc-1',
          root_id: 'doc-1',
          box: 'box-1',
          path: '/d1.sy',
          hpath: '/知识库/深圳绿道',
          content: '深圳绿道',
          type: 'd',
          created: '20261005100000',
          updated: '20261005100000',
        },
        {
          id: 'b-h1',
          root_id: 'doc-2',
          box: 'box-1',
          path: '/d2.sy',
          hpath: '/知识库/旅行计划',
          content: '深圳路线',
          type: 'h',
          subtype: 'h2',
          created: '20261005100000',
          updated: '20261005110000',
        },
        {
          id: 'b-p2',
          root_id: 'doc-3',
          box: 'box-1',
          path: '/d3.sy',
          hpath: '/知识库/其他文章',
          content: '只有段落包含深圳',
          type: 'p',
          created: '20261005100000',
          updated: '20261005110000',
        },
      ]

      const docs = aggregateBlocksToDocs(blocks, '深圳', { searchScope: 'heading' })
      expect(docs.map((d) => d.rootId)).toEqual(['doc-1', 'doc-2'])
      expect(docs[0].matches[0].blockType).toBe('d')
      expect(docs[1].matches[0].blockType).toBe('h')
    })
  })

  describe('sortDocAggregateNodes', () => {
    it('sorts by relevance (title match bonus + count)', () => {
      const nodes = [
        {
          rootId: 'd1',
          boxId: 'b1',
          hpath: '/path/普通笔记',
          docTitle: '普通笔记',
          updated: '20261005100000',
          created: '20261005100000',
          matches: [],
          collapsed: false,
          totalCount: 5,
        },
        {
          rootId: 'd2',
          boxId: 'b1',
          hpath: '/path/架构设计指南',
          docTitle: '架构设计指南',
          updated: '20261005090000',
          created: '20261005090000',
          matches: [],
          collapsed: false,
          totalCount: 1,
        },
      ]

      const sorted = sortDocAggregateNodes(nodes, 'relevance', '架构')
      // d2 标题命中 "架构" 增加 50 分权重，应排在首位
      expect(sorted[0].rootId).toBe('d2')
      expect(sorted[1].rootId).toBe('d1')
    })

    it('sorts by updatedDesc', () => {
      const nodes = [
        {
          rootId: 'd1',
          boxId: 'b1',
          hpath: '/d1',
          docTitle: 'd1',
          updated: '20261005100000',
          created: '20261005100000',
          matches: [],
          collapsed: false,
          totalCount: 1,
        },
        {
          rootId: 'd2',
          boxId: 'b1',
          hpath: '/d2',
          docTitle: 'd2',
          updated: '20261005120000',
          created: '20261005090000',
          matches: [],
          collapsed: false,
          totalCount: 1,
        },
      ]

      const sorted = sortDocAggregateNodes(nodes, 'updatedDesc')
      expect(sorted[0].rootId).toBe('d2')
      expect(sorted[1].rootId).toBe('d1')
    })

    it('aggregates blocks with pinyin mode matching sz to 深圳', () => {
      const blocks: RawBlockRecord[] = [
        {
          id: 'doc-sz',
          root_id: 'doc-sz',
          box: 'box-1',
          path: '/sz.sy',
          hpath: '/城市/深圳介绍',
          content: '深圳介绍',
          type: 'd',
          created: '20261005100000',
          updated: '20261005100000',
        },
        {
          id: 'block-sz-1',
          root_id: 'doc-sz',
          box: 'box-1',
          path: '/sz.sy',
          hpath: '/城市/深圳介绍',
          content: '深圳是一座极具创新活力的城市，很多人向往深圳。',
          type: 'p',
          created: '20261005100100',
          updated: '20261005100100',
        },
      ]

      const docs = aggregateBlocksToDocs(blocks, 'sz', { pinyin: true })
      expect(docs).toHaveLength(1)
      expect(docs[0].docTitle).toBe('深圳介绍')
      // doc block 有 1 处，p block 有 2 处，按块去重后共 2 个匹配块条目
      expect(docs[0].totalCount).toBe(2)
      expect(docs[0].matches).toHaveLength(2)
      expect(docs[0].matches[1].occurrences).toHaveLength(2)
    })

    it('supports multi-keyword intelligent dual-layer matching and exclude terms', () => {
      const blocks: RawBlockRecord[] = [
        // 文档 1: 单块内包含全部关键词 (exact-block)
        {
          id: 'b-doc1-1',
          root_id: 'doc-1',
          box: 'box-1',
          path: '/d1.sy',
          hpath: '/技术/文档1',
          content: '思源笔记的插件开发非常强大',
          type: 'p',
          created: '20261005100000',
          updated: '20261005100000',
        },
        // 文档 2: 跨块分别包含关键词 (cross-block)
        {
          id: 'b-doc2-1',
          root_id: 'doc-2',
          box: 'box-1',
          path: '/d2.sy',
          hpath: '/技术/文档2',
          content: '思源笔记支持本地离线运行',
          type: 'p',
          created: '20261005100000',
          updated: '20261005100000',
        },
        {
          id: 'b-doc2-2',
          root_id: 'doc-2',
          box: 'box-1',
          path: '/d2.sy',
          hpath: '/技术/文档2',
          content: '官方提供了丰富的插件API接口',
          type: 'p',
          created: '20261005100000',
          updated: '20261005100000',
        },
        // 文档 3: 仅包含“思源”，不包含“插件”，应被丢弃
        {
          id: 'b-doc3-1',
          root_id: 'doc-3',
          box: 'box-1',
          path: '/d3.sy',
          hpath: '/技术/文档3',
          content: '思源笔记是一款注重隐私的工具',
          type: 'p',
          created: '20261005100000',
          updated: '20261005100000',
        },
        // 文档 4: 包含关键词但同时包含排除词“-草稿”，应被过滤
        {
          id: 'b-doc4-1',
          root_id: 'doc-4',
          box: 'box-1',
          path: '/d4.sy',
          hpath: '/技术/文档4草稿',
          content: '思源笔记开发草稿插件',
          type: 'p',
          created: '20261005100000',
          updated: '20261005100000',
        },
      ]

      const parsedQuery = {
        rawQuery: '思源 插件 -草稿',
        textQuery: '思源 插件',
        mustInclude: ['思源', '插件'],
        orGroups: [],
        exclude: ['草稿'],
        isMultiTermQuery: true,
        tags: [],
        types: [],
      }

      const docs = aggregateBlocksToDocs(blocks, '思源 插件', { parsedQuery })
      expect(docs).toHaveLength(2)

      const doc1 = docs.find((d) => d.rootId === 'doc-1')
      const doc2 = docs.find((d) => d.rootId === 'doc-2')
      expect(doc1).toBeDefined()
      expect(doc2).toBeDefined()
      expect(doc1?.matchType).toBe('exact-block')
      expect(doc2?.matchType).toBe('cross-block')

      // 文档 3 (缺词) 与 文档 4 (含排除词) 均被过滤
      expect(docs.find((d) => d.rootId === 'doc-3')).toBeUndefined()
      expect(docs.find((d) => d.rootId === 'doc-4')).toBeUndefined()

      // 相关度排序时，exact-block 必定排在 cross-block 前面
      const sorted = sortDocAggregateNodes(docs, 'relevance', '思源 插件')
      expect(sorted[0].rootId).toBe('doc-1')
      expect(sorted[1].rootId).toBe('doc-2')
    })
  })

  describe('aggregateBlocksToDocs 跨块多词校验（RF-111 现状钉住）', () => {
    function makeBlock(id: string, content: string, updated = '20261005120000'): RawBlockRecord {
      return {
        id,
        root_id: 'doc-1',
        box: 'box-1',
        path: '/d1.sy',
        hpath: '/测试/文档1',
        content,
        type: 'p',
        created: updated,
        updated,
        sort: 0,
        subtype: '',
      }
    }

    function makeParsed(mustInclude: string[], textQuery: string) {
      return {
        rawQuery: textQuery,
        textQuery,
        mustInclude,
        orGroups: [],
        exclude: [],
        isMultiTermQuery: true,
        tags: [],
        types: [],
      }
    }

    it('普通多词查询：不同块分别命中各词时按 cross-block 联合命中', () => {
      const nodes = aggregateBlocksToDocs(
        [
          makeBlock('block-a', '深圳的天气很好'),
          makeBlock('block-b', '电动车正在充电'),
        ],
        '深圳 电动车',
        {
          parsedQuery: makeParsed(['深圳', '电动车'], '深圳 电动车'),
        },
      )
      expect(nodes).toHaveLength(1)
      expect(nodes[0]!.matchType).toBe('cross-block')
      expect(nodes[0]!.totalCount).toBe(2)
    })

    it('普通多词查询：所有词都在同一块内时按 exact-block 命中', () => {
      const nodes = aggregateBlocksToDocs(
        [makeBlock('block-a', '深圳的电动车很多')],
        '深圳 电动车',
        {
          parsedQuery: makeParsed(['深圳', '电动车'], '深圳 电动车'),
        },
      )
      expect(nodes).toHaveLength(1)
      expect(nodes[0]!.matchType).toBe('exact-block')
    })

    it('多词含正则词时按收集阶段真实匹配结果联合命中（RF-201 修复）', () => {
      // 修复前：occ.text.includes('深.+') 是字面包含判定，恒为 false，跨块联合匹配被误杀丢弃。
      // 修复后：复用收集阶段的 matchedTerms（正则真实匹配）联合判定。
      const nodes = aggregateBlocksToDocs(
        [
          makeBlock('block-a', '深圳的天气很好'),
          makeBlock('block-b', '电动车正在充电'),
        ],
        '深.+ 电动车',
        {
          useRegex: true,
          parsedQuery: makeParsed(['深.+', '电动车'], '深.+ 电动车'),
        },
      )
      expect(nodes).toHaveLength(1)
      expect(nodes[0]!.matchType).toBe('cross-block')
      expect(nodes[0]!.totalCount).toBe(2)
    })

    it('多词拼音词跨块联合命中（RF-201 修复）', () => {
      // 修复前：occ.text.includes('sz') 对命中的原文"深圳"恒为 false，文档被误杀。
      const nodes = aggregateBlocksToDocs(
        [
          makeBlock('block-a', '深圳的天气很好'),
          makeBlock('block-b', '电动车正在充电'),
        ],
        'sz ddc',
        {
          pinyin: true,
          parsedQuery: makeParsed(['sz', 'ddc'], 'sz ddc'),
        },
      )
      expect(nodes).toHaveLength(1)
      expect(nodes[0]!.matchType).toBe('cross-block')
      expect(nodes[0]!.totalCount).toBe(2)
    })

    it('snippet 携带 matchedTerms 供跨块校验复用', () => {
      const nodes = aggregateBlocksToDocs(
        [makeBlock('block-a', '深圳的电动车很多')],
        '深圳 电动车',
        {
          parsedQuery: makeParsed(['深圳', '电动车'], '深圳 电动车'),
        },
      )
      expect(nodes[0]!.matches[0]!.matchedTerms).toEqual(['深圳', '电动车'])
    })
  })
})
