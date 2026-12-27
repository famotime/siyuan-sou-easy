import type {
  GlobalSearchFilters,
  GlobalSearchScope,
  ParsedGlobalQuery,
  RawBlockRecord,
} from './types'
import {
  listNotebooks,
  querySql,
} from '../kernel'

export interface NotebookInfo {
  id: string
  name: string
  icon?: string
  closed?: boolean
}

export interface BuildGlobalSearchSqlOptions {
  limit?: number
  offset?: number
  useRegex?: boolean
  docOnly?: boolean
  searchScope?: GlobalSearchScope
  parsedQuery?: Pick<ParsedGlobalQuery, 'mustInclude' | 'orGroups' | 'exclude'>
}

export function resolveGlobalSearchScope(
  options: Pick<BuildGlobalSearchSqlOptions, 'docOnly' | 'searchScope'>,
): GlobalSearchScope {
  if (options.searchScope === 'doc' || options.searchScope === 'heading' || options.searchScope === 'all') {
    return options.searchScope
  }
  return options.docOnly ? 'doc' : 'all'
}

/**
 * 转义 SQL 字符串中的单引号防注入
 */
export function escapeSqlString(str: string): string {
  return str.replace(/'/g, "''")
}

/**
 * 构建全库检索 SQL 语句
 */
export function buildGlobalSearchSql(
  keyword: string,
  filters: GlobalSearchFilters = {},
  options: BuildGlobalSearchSqlOptions = {},
): string {
  const whereClauses: string[] = []

  // 关键词过滤（当非正则时在 SQL 中使用 LIKE 初筛提升性能）
  if (!options.useRegex) {
    if (options.parsedQuery) {
      const {
        mustInclude = [],
        orGroups = [],
        exclude = [],
      } = options.parsedQuery

      // 1. 包含项初筛 (mustInclude 和 orGroups 中的任意候选词进行初筛拉取)
      const positiveTerms: string[] = [
        ...mustInclude,
        ...orGroups.flat(),
      ].filter(Boolean)

      if (positiveTerms.length > 0) {
        const orClauses = positiveTerms.map((term) => {
          const escaped = escapeSqlString(term)
          return `(content LIKE '%${escaped}%' OR fcontent LIKE '%${escaped}%')`
        })
        whereClauses.push(`(${orClauses.join(' OR ')})`)
      }

      // 2. 排除词初筛 (NOT LIKE)
      if (exclude.length > 0) {
        for (const neg of exclude) {
          const escaped = escapeSqlString(neg)
          whereClauses.push(`(content NOT LIKE '%${escaped}%' AND fcontent NOT LIKE '%${escaped}%')`)
        }
      }
    } else if (keyword) {
      const escaped = escapeSqlString(keyword)
      whereClauses.push(`(content LIKE '%${escaped}%' OR fcontent LIKE '%${escaped}%')`)
    }
  }

  // 笔记本过滤
  if (filters.notebookId) {
    whereClauses.push(`box = '${escapeSqlString(filters.notebookId)}'`)
  }

  // 路径前缀过滤
  if (filters.pathPrefix) {
    const escapedPath = escapeSqlString(filters.pathPrefix)
    whereClauses.push(`hpath LIKE '%${escapedPath}%'`)
  }

  // 标签过滤
  if (filters.tags && filters.tags.length > 0) {
    const tagConditions = filters.tags.map((t) => `tag LIKE '%${escapeSqlString(t)}%'`)
    whereClauses.push(`(${tagConditions.join(' OR ')})`)
  }

  // 块类型过滤：
  // - 仅文档 (doc): 限制 type = 'd'（命中思源内核 idx_blocks_recent_d 部分索引）
  // - 仅标题 (heading): 限制 type IN ('d', 'h')（同时覆盖文档名与文档内标题）
  // - 全文 (all): 仅在显式指定 filters.types 时限制块类型
  const effectiveScope = resolveGlobalSearchScope(options)
  if (effectiveScope === 'doc') {
    whereClauses.push(`type = 'd'`)
  } else if (effectiveScope === 'heading') {
    whereClauses.push(`type IN ('d', 'h')`)
  } else if (filters.types && filters.types.length > 0) {
    const typesStr = filters.types.map((t) => `'${escapeSqlString(t)}'`).join(',')
    whereClauses.push(`type IN (${typesStr})`)
  }

  // 时间范围过滤
  if (filters.dateRange?.start) {
    const cleanStart = filters.dateRange.start.replace(/[-:\s]/g, '')
    whereClauses.push(`updated >= '${escapeSqlString(cleanStart)}'`)
  }
  if (filters.dateRange?.end) {
    const cleanEnd = filters.dateRange.end.replace(/[-:\s]/g, '')
    whereClauses.push(`updated <= '${escapeSqlString(cleanEnd)}'`)
  }

  const wherePart = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''
  const limitPart = `LIMIT ${options.limit || 300}`
  const offsetPart = options.offset ? `OFFSET ${options.offset}` : ''

  return `SELECT id, parent_id, root_id, box, path, hpath, content, fcontent, markdown, type, subtype, sort, created, updated FROM blocks ${wherePart} ORDER BY updated DESC ${limitPart} ${offsetPart}`.trim()
}

/**
 * 执行底层 SQL 全库检索。
 * 当 searchScope 为 'heading' 时，拆分为两路并行查询：
 * 1) 文档根块 (type = 'd') 走思源 idx_blocks_recent_d 部分索引；
 * 2) 文档内标题 (type = 'h') 独立使用 LIMIT 配额，避免大量标题挤占文档名命中。
 */
export async function executeGlobalBlockQuery(
  keyword: string,
  filters: GlobalSearchFilters = {},
  options: BuildGlobalSearchSqlOptions = {},
): Promise<RawBlockRecord[]> {
  const effectiveScope = resolveGlobalSearchScope(options)
  if (effectiveScope === 'heading') {
    const docSql = buildGlobalSearchSql(keyword, filters, {
      ...options,
      docOnly: true,
      searchScope: 'doc',
    })
    const headingSql = buildGlobalSearchSql(
      keyword,
      {
        ...filters,
        types: ['h'],
      },
      {
        ...options,
        docOnly: false,
        searchScope: 'all',
      },
    )
    try {
      const [docRecords, headingRecords] = await Promise.all([
        querySql(docSql),
        querySql(headingSql),
      ])
      return [
        ...((docRecords || []) as RawBlockRecord[]),
        ...((headingRecords || []) as RawBlockRecord[]),
      ]
    } catch (error) {
      console.error('executeGlobalBlockQuery failed:', error)
      return []
    }
  }

  const sql = buildGlobalSearchSql(keyword, filters, options)
  try {
    const records = await querySql(sql)
    return (records || []) as RawBlockRecord[]
  } catch (error) {
    console.error('executeGlobalBlockQuery failed:', error)
    return []
  }
}

export interface FetchNotebooksResult {
  ok: boolean
  notebooks: NotebookInfo[]
}

/**
 * 获取知识库所有打开的笔记本（含请求是否成功的标记，供状态同步区分“无打开笔记本”与“请求失败”）
 */
export async function fetchNotebooksResult(): Promise<FetchNotebooksResult> {
  try {
    // 使用内核 lsNotebooks 接口获取真实笔记本名称与打开状态：
    // 旧的 SQL DISTINCT box 采样方案受 LIMIT 截断且只能显示 box id
    const response = await listNotebooks()
    if (!Array.isArray(response?.notebooks)) {
      return {
        ok: false,
        notebooks: [],
      }
    }
    return {
      ok: true,
      notebooks: response.notebooks
        .filter((notebook) => !notebook.closed)
        .map((notebook) => ({
          id: notebook.id,
          name: notebook.name,
          icon: notebook.icon,
          closed: notebook.closed,
        })),
    }
  } catch {
    return {
      ok: false,
      notebooks: [],
    }
  }
}

/**
 * 获取知识库所有打开的笔记本
 */
export async function fetchNotebooks(): Promise<NotebookInfo[]> {
  const result = await fetchNotebooksResult()
  return result.notebooks
}
