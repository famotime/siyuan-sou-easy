// @vitest-environment node

import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  buildGlobalSearchSql,
  escapeSqlString,
  executeGlobalBlockQuery,
} from '@/features/search-replace/global/kernel-query'

const { querySqlMock } = vi.hoisted(() => ({
  querySqlMock: vi.fn(),
}))

vi.mock('@/features/search-replace/kernel', () => ({
  querySql: querySqlMock,
  listNotebooks: vi.fn(),
}))

describe('kernel-query SQL builder', () => {
  it('escapes single quotes correctly', () => {
    expect(escapeSqlString("user's test")).toBe("user''s test")
  })

  it('builds basic search SQL with like clause and limit', () => {
    const sql = buildGlobalSearchSql('关键词')
    expect(sql).toContain("content LIKE '%关键词%'")
    expect(sql).toContain('LIMIT 300')
    expect(sql).toContain('ORDER BY updated DESC')
  })

  it('builds SQL with notebook and path filters', () => {
    const sql = buildGlobalSearchSql('test', {
      notebookId: 'box-123',
      pathPrefix: '/开发/前端',
    })
    expect(sql).toContain("box = 'box-123'")
    expect(sql).toContain("hpath LIKE '%/开发/前端%'")
  })

  it('builds SQL with tag, type, and date filters', () => {
    const sql = buildGlobalSearchSql('test', {
      tags: ['Todo', '工作'],
      types: ['p', 'h'],
      dateRange: {
        start: '2026-10-01',
      },
    })
    expect(sql).toContain("tag LIKE '%Todo%'")
    expect(sql).toContain("type IN ('p','h')")
    expect(sql).toContain("updated >= '20261001'")
  })

  it('omits LIKE clause when using regex mode', () => {
    const sql = buildGlobalSearchSql('\\d+', {}, { useRegex: true })
    expect(sql).not.toContain('LIKE')
  })

  it('selects valid SiYuan blocks schema columns (subtype instead of sub_type)', () => {
    const sql = buildGlobalSearchSql('test')
    expect(sql).toContain('subtype')
    expect(sql).not.toContain('sub_type')
  })

  it('builds SQL with docOnly option filtering type = \'d\'', () => {
    const sql = buildGlobalSearchSql('test', {}, { docOnly: true })
    expect(sql).toContain("type = 'd'")
  })

  it('builds SQL with searchScope heading filtering type IN (\'d\', \'h\')', () => {
    const sql = buildGlobalSearchSql('test', {}, { searchScope: 'heading' })
    expect(sql).toContain("type IN ('d', 'h')")
  })

  it('builds SQL with searchScope all without forcing type restriction', () => {
    const sql = buildGlobalSearchSql('test', {}, { searchScope: 'all', docOnly: true })
    expect(sql).not.toContain("type = 'd'")
    expect(sql).not.toContain("type IN ('d', 'h')")
  })

  it('executes two parallel SQL queries for searchScope heading and merges results', async () => {
    querySqlMock.mockReset()
    querySqlMock
      .mockResolvedValueOnce([{ id: 'doc-1', root_id: 'doc-1', type: 'd', content: '思源指南' }])
      .mockResolvedValueOnce([{ id: 'h-1', root_id: 'doc-2', type: 'h', content: '思源安装' }])

    const rows = await executeGlobalBlockQuery('思源', {}, { searchScope: 'heading', limit: 200 })

    expect(querySqlMock).toHaveBeenCalledTimes(2)
    const firstSql = querySqlMock.mock.calls[0][0] as string
    const secondSql = querySqlMock.mock.calls[1][0] as string
    expect(firstSql).toContain("type = 'd'")
    expect(firstSql).toContain('LIMIT 200')
    expect(secondSql).toContain("type IN ('h')")
    expect(secondSql).toContain('LIMIT 200')
    expect(rows.map((r) => r.id)).toEqual(['doc-1', 'h-1'])
  })

  it('builds SQL with parsedQuery containing multiple positive terms and exclude terms', () => {
    const sql = buildGlobalSearchSql('', {}, {
      // buildGlobalSearchSql 只消费 mustInclude/orGroups/exclude 三个字段
      parsedQuery: {
        mustInclude: ['思源', '插件'],
        orGroups: [],
        exclude: ['草稿'],
      },
    })
    expect(sql).toContain("content LIKE '%思源%'")
    expect(sql).toContain("content LIKE '%插件%'")
    expect(sql).toContain("content NOT LIKE '%草稿%'")
    expect(sql).toContain("fcontent NOT LIKE '%草稿%'")
  })
})
