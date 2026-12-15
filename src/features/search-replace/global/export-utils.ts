import type {
  DocAggregateNode,
  GlobalMatchSnippet,
} from './types'
import { t } from '@/i18n/runtime'

const BLOCK_PREVIEW_MAX_LENGTH = 36

function normalizeSingleLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function normalizeMultiLine(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim()
}

function truncateBlockPreview(text: string, maxLength = BLOCK_PREVIEW_MAX_LENGTH): string {
  const normalized = normalizeSingleLine(text)
  if (normalized.length <= maxLength) {
    return normalized
  }
  return `${normalized.slice(0, maxLength)}...`
}

function isDocMatch(match: GlobalMatchSnippet): boolean {
  return match.blockType === 'd' || match.blockType === 'doc'
}

function resolveMatchLabel(doc: DocAggregateNode, match: GlobalMatchSnippet): string {
  if (isDocMatch(match)) {
    return normalizeSingleLine(doc.docTitle)
  }
  const rawPreview = match.previewText || match.fullContent || doc.docTitle
  return truncateBlockPreview(rawPreview)
}

function sanitizeMarkdownLinkText(text: string): string {
  return text.replace(/\[/g, '\\[').replace(/\]/g, '\\]')
}

function sanitizeBlockRefAnchor(text: string): string {
  // 块引用外层使用单引号包裹 ((id 'anchor'))，内部单引号转为双引号避免提前闭合语法
  return text.replace(/'/g, '"')
}

function resolvePlainTextContent(doc: DocAggregateNode, match: GlobalMatchSnippet): string {
  if (isDocMatch(match)) {
    return normalizeSingleLine(doc.docTitle)
  }
  const raw = [
    match.tableRowText,
    match.fullContent,
    match.previewText,
    doc.docTitle,
  ].find((candidate) => Boolean(candidate && candidate.trim())) || ''
  return normalizeMultiLine(raw)
}

interface GroupedExportOptions {
  headerKey: 'globalExportSearchHeader' | 'globalExportPlainTextSearchHeader'
  formatGroupHeading: (docTitle: string) => string
  resolveItemText: (doc: DocAggregateNode, match: GlobalMatchSnippet) => string
  formatItemLine: (blockId: string, text: string) => string
  skipDocMatchInMixedGroup?: boolean
}

function formatGroupedExport(
  docNodes: DocAggregateNode[],
  query: string | undefined,
  options: GroupedExportOptions,
): string {
  const bodyLines: string[] = []
  let inFlatDocList = false

  for (const doc of docNodes) {
    if (!doc.matches.length) {
      continue
    }

    const isDocOnlyGroup = doc.matches.every(isDocMatch)
    if (isDocOnlyGroup) {
      for (const match of doc.matches) {
        const text = options.resolveItemText(doc, match)
        bodyLines.push(options.formatItemLine(match.blockId, text))
      }
      inFlatDocList = true
      continue
    }

    if (inFlatDocList && bodyLines.length > 0) {
      bodyLines.push('')
    }
    inFlatDocList = false

    bodyLines.push(options.formatGroupHeading(normalizeSingleLine(doc.docTitle)))
    for (const match of doc.matches) {
      if (options.skipDocMatchInMixedGroup && isDocMatch(match)) {
        continue
      }
      const text = options.resolveItemText(doc, match)
      bodyLines.push(options.formatItemLine(match.blockId, text))
    }
    bodyLines.push('')
  }

  const body = bodyLines.join('\n').trim()
  if (!body) {
    return ''
  }

  const normalizedQuery = query ? normalizeSingleLine(query) : ''
  if (!normalizedQuery) {
    return body
  }

  return `${t(options.headerKey, { query: normalizedQuery })}\n\n${body}`
}

/**
 * 导出为 Markdown 双链列表
 */
export function exportAsMarkdownLinks(docNodes: DocAggregateNode[], query?: string): string {
  return formatGroupedExport(docNodes, query, {
    headerKey: 'globalExportSearchHeader',
    formatGroupHeading: (docTitle) => `### ${docTitle}`,
    resolveItemText: resolveMatchLabel,
    formatItemLine: (blockId, label) => `- [${sanitizeMarkdownLinkText(label)}](siyuan://blocks/${blockId})`,
  })
}

/**
 * 导出为思源块引用列表 ((block_id '锚文本'))
 */
export function exportAsBlockRefs(docNodes: DocAggregateNode[], query?: string): string {
  return formatGroupedExport(docNodes, query, {
    headerKey: 'globalExportSearchHeader',
    formatGroupHeading: (docTitle) => `### ${docTitle}`,
    resolveItemText: resolveMatchLabel,
    formatItemLine: (blockId, label) => `- ((${blockId} '${sanitizeBlockRefAnchor(label)}'))`,
  })
}

/**
 * 导出为纯文本（按文档轻量分组，不含块 ID、链接与 Markdown 列表/标题标记）
 */
export function exportAsPlainText(docNodes: DocAggregateNode[], query?: string): string {
  return formatGroupedExport(docNodes, query, {
    headerKey: 'globalExportPlainTextSearchHeader',
    formatGroupHeading: (docTitle) => docTitle,
    resolveItemText: resolvePlainTextContent,
    formatItemLine: (_blockId, text) => text,
    skipDocMatchInMixedGroup: true,
  })
}

/**
 * 导出为思源 SQL 嵌入块
 */
export function exportAsEmbedQuery(docNodes: DocAggregateNode[]): string {
  const blockIds: string[] = []
  for (const doc of docNodes) {
    for (const match of doc.matches) {
      blockIds.push(`'${match.blockId}'`)
    }
  }

  if (blockIds.length === 0) {
    return '{{select * from blocks where 1=0}}'
  }

  return `{{select * from blocks where id in (${blockIds.join(', ')})}}`
}

/**
 * 复制文本到系统剪贴板
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (err) {
    console.warn('Clipboard writeText failed:', err)
  }

  // 回退方式
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    return true
  } catch {
    return false
  }
}
