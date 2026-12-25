/**
 * Deterministic brief audit job handler.
 * Provides an honest, useful, zero-API-key SaaS job deliverable that can later
 * be swapped for a Cloudflare Queue consumer or external model call.
 */

export interface BriefAuditResult {
  title: string
  wordCount: number
  lineCount: number
  nonEmptyLineCount: number
  actionItems: string[]
  missingSignals: string[]
  readinessScore: number
  summary: string
}

const ACTION_RE = /^(?:[-*+]\s+|\d+\.\s+|todo:|next:|action:)/i

export function runBriefAuditJob(titleRaw: string, inputTextRaw: string): BriefAuditResult {
  const title = titleRaw.trim() || 'Untitled brief'
  const lines = inputTextRaw.replaceAll('\r\n', '\n').split('\n')
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean)
  const words = inputTextRaw
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  const actionItems = nonEmpty
    .filter((line) => ACTION_RE.test(line))
    .map((line) => line.replace(ACTION_RE, '').trim())
    .filter(Boolean)
    .slice(0, 8)

  const joined = inputTextRaw.toLowerCase()
  const missingSignals: string[] = []
  if (!/(audience|user|customer|persona|for\s+who|人群|用户)/.test(joined)) {
    missingSignals.push('Target audience not explicitly stated')
  }
  if (!/(problem|pain|friction|issue|困境|痛点|问题)/.test(joined)) {
    missingSignals.push('Concrete problem or friction not described')
  }
  if (!/(price|pricing|paid|revenue|free|budget|收费|付费|免费|\$)/.test(joined)) {
    missingSignals.push('Pricing or sustainability expectation missing')
  }
  if (!/(metric|goal|success|outcome|kpi|结果|指标|目标)/.test(joined)) {
    missingSignals.push('Measurable outcome or success signal missing')
  }

  const coverage = 4 - missingSignals.length
  const readinessScore = Math.round(25 + coverage * 15 + Math.min(words.length, 60) * 0.25)

  return {
    title,
    wordCount: words.length,
    lineCount: lines.length,
    nonEmptyLineCount: nonEmpty.length,
    actionItems,
    missingSignals,
    readinessScore: Math.min(100, readinessScore),
    summary:
      missingSignals.length === 0
        ? `Strong brief: ${words.length} words covering audience, problem, pricing, and outcomes.`
        : `Scanned ${words.length} words with ${actionItems.length} action item(s) and ${missingSignals.length} missing decision signal(s).`,
  }
}
