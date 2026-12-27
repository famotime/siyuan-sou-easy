export type GlobalBlockType =
  | 'p' // 段落
  | 'h' // 标题
  | 'l' // 列表
  | 'i' // 列表项
  | 'c' // 代码块
  | 'm' // 数学公式
  | 't' // 表格
  | 'b' // 引述
  | 's' // 超级块
  | 'av' // 属性视图
  | 'd' // 文档
  | 'html'
  | 'widget'
  | string

export interface RawBlockRecord {
  id: string
  parent_id?: string
  root_id: string
  box: string
  path: string
  hpath: string
  content: string
  fcontent?: string
  markdown?: string
  type: GlobalBlockType
  subtype?: string
  sort?: number
  created: string
  updated: string
}

export interface GlobalSearchFilters {
  notebookId?: string
  pathPrefix?: string
  tags?: string[]
  types?: string[]
  dateRange?: {
    start?: string // YYYYMMDDHHmmss 或 YYYY-MM-DD
    end?: string
  }
}

export type GlobalSearchSortMode =
  | 'relevance'
  | 'updatedDesc'
  | 'createdDesc'
  | 'readingOrder'

export interface ContextSnippetSegment {
  text: string
  isMatch: boolean
}

export interface MatchOccurrence {
  start: number
  end: number
  text: string
}

export interface GlobalMatchSnippet {
  matchId: string
  blockId: string
  rootId: string
  blockType: GlobalBlockType
  subType?: string
  matchedText: string
  prefixText: string
  suffixText: string
  previewText: string
  segments: ContextSnippetSegment[]
  fullContent: string
  sort: number
  updated: string
  created: string
  hpath: string
  box: string
  selectedForReplace: boolean
  startOffset: number
  endOffset: number
  tableRowIndex?: number
  tableRowText?: string
  matchedCellText?: string
  occurrences?: MatchOccurrence[]
  isFullBlockMatch?: boolean
  /** 本块内真实命中的目标词集合（收集阶段计算，供跨块多词校验复用） */
  matchedTerms?: string[]
}

export interface DocAggregateNode {
  rootId: string
  boxId: string
  hpath: string
  docTitle: string
  updated: string
  created: string
  matches: GlobalMatchSnippet[]
  collapsed: boolean
  totalCount: number
  matchType?: 'exact-block' | 'cross-block'
}

export interface ParsedGlobalQuery {
  rawQuery: string
  textQuery: string
  mustInclude: string[]
  orGroups: string[][]
  exclude: string[]
  isMultiTermQuery: boolean
  singleKeyword?: string
  notebook?: string
  path?: string
  tags: string[]
  types: string[]
  dateFilter?: string
}

export type GlobalSearchScope = 'doc' | 'heading' | 'all'

export interface GlobalSearchStateModel {
  query: string
  searchedQuery: string
  replacement: string
  replaceVisible: boolean
  searching: boolean
  error?: string
  statusMessage?: string
  options: {
    matchCase: boolean
    wholeWord: boolean
    useRegex: boolean
    pinyin: boolean
    docOnly: boolean
    searchScope?: GlobalSearchScope
  }
  filters: GlobalSearchFilters
  sortMode: GlobalSearchSortMode
  results: DocAggregateNode[]
  totalMatchCount: number
  totalDocCount: number
  selectedMatchId?: string
  visitedMatchIds: Set<string>
}
