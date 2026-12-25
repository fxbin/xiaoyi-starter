/**
 * Pure, framework-free text list cleaning engine.
 * - Normalizes CRLF / CR line endings to LF.
 * - Preserves full UTF-8 content including Chinese characters and emoji.
 * - Deduplicates strictly in first-occurrence order.
 * - Defaults to case-sensitive comparison.
 */

export interface CleanOptions {
  trimLines: boolean
  removeEmpty: boolean
  deduplicate: boolean
  caseSensitive: boolean
}

export const DEFAULT_CLEAN_OPTIONS: CleanOptions = {
  trimLines: true,
  removeEmpty: true,
  deduplicate: true,
  caseSensitive: true,
}

/** Exact 5-line acceptance fixture: " Apple ", "", "梨", "Apple", "apple" */
export const SAMPLE_TEXT = ' Apple \n\n梨\nApple\napple'

export type DiffStatus = 'kept' | 'trimmed' | 'removed-empty' | 'removed-duplicate'

export interface DiffRow {
  lineNumber: number
  raw: string
  processed: string | null
  status: DiffStatus
  firstSeenLine?: number
}

export interface CleanStats {
  inputLines: number
  outputLines: number
  trimmedCount: number
  removedEmptyCount: number
  removedDuplicateCount: number
  hasInput: boolean
  hasOutput: boolean
}

export interface CleanResult {
  outputText: string
  outputLines: string[]
  stats: CleanStats
  diffRows: DiffRow[]
}

export function cleanTextList(rawInput: string, options: CleanOptions = DEFAULT_CLEAN_OPTIONS): CleanResult {
  if (rawInput.length === 0) {
    return {
      outputText: '',
      outputLines: [],
      stats: {
        inputLines: 0,
        outputLines: 0,
        trimmedCount: 0,
        removedEmptyCount: 0,
        removedDuplicateCount: 0,
        hasInput: false,
        hasOutput: false,
      },
      diffRows: [],
    }
  }

  const normalized = rawInput.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const rawLines = normalized.split('\n')

  const seen = new Map<string, number>()
  const outputLines: string[] = []
  const diffRows: DiffRow[] = []

  let trimmedCount = 0
  let removedEmptyCount = 0
  let removedDuplicateCount = 0

  for (let i = 0; i < rawLines.length; i++) {
    const lineNumber = i + 1
    const raw = rawLines[i]
    const trimmed = options.trimLines ? raw.trim() : raw
    const wasTrimmed = options.trimLines && trimmed !== raw

    if (options.removeEmpty && trimmed.length === 0) {
      removedEmptyCount++
      diffRows.push({
        lineNumber,
        raw,
        processed: null,
        status: 'removed-empty',
      })
      continue
    }

    const dedupeKey = options.caseSensitive ? trimmed : trimmed.toLocaleLowerCase('en-US')
    if (options.deduplicate) {
      const existingLine = seen.get(dedupeKey)
      if (existingLine !== undefined) {
        removedDuplicateCount++
        diffRows.push({
          lineNumber,
          raw,
          processed: null,
          status: 'removed-duplicate',
          firstSeenLine: existingLine,
        })
        continue
      }
      seen.set(dedupeKey, lineNumber)
    }

    if (wasTrimmed) trimmedCount++
    outputLines.push(trimmed)
    diffRows.push({
      lineNumber,
      raw,
      processed: trimmed,
      status: wasTrimmed ? 'trimmed' : 'kept',
    })
  }

  const outputText = outputLines.join('\n')
  const hasMeaningfulInput = rawInput.trim().length > 0

  return {
    outputText,
    outputLines,
    stats: {
      inputLines: rawLines.length,
      outputLines: outputLines.length,
      trimmedCount,
      removedEmptyCount,
      removedDuplicateCount,
      hasInput: hasMeaningfulInput,
      hasOutput: outputLines.length > 0 && outputText.length > 0,
    },
    diffRows,
  }
}

export function formatVisibleWhitespace(value: string): string {
  if (value.length === 0) return '∅ (empty line)'
  return value.replace(/^ +| +$/g, (spaces) => '·'.repeat(spaces.length))
}
