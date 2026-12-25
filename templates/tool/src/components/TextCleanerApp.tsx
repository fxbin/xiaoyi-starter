import { ClipboardPaste, Copy, Download, RotateCcw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { trackLocalEvent } from '../lib/analytics.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import {
  type CleanOptions,
  cleanTextList,
  DEFAULT_CLEAN_OPTIONS,
  formatVisibleWhitespace,
  SAMPLE_TEXT,
} from '../lib/text-cleaner.ts'

interface FeedbackState {
  tone: 'success' | 'warning' | 'error'
  message: string
  showManualCopy?: boolean
}

function statusLabel(status: string, firstSeenLine?: number): string {
  switch (status) {
    case 'trimmed':
      return 'Trimmed & kept'
    case 'removed-empty':
      return 'Removed empty'
    case 'removed-duplicate':
      return firstSeenLine ? `Duplicate of #${firstSeenLine}` : 'Removed duplicate'
    default:
      return 'Kept'
  }
}

export function TextCleanerApp({ site }: { site: SiteConfig }) {
  const toolConfig = site.tool ?? {
    heroEyebrow: 'Local browser utility',
    heroTitle: 'Clean and deduplicate text lists',
    heroDescription: site.brand.tagline,
    privacyBadge: 'Runs locally in your browser · Input text never leaves your device',
    downloadFilename: 'cleaned-list.txt',
  }

  const [inputText, setInputText] = useState('')
  const [options, setOptions] = useState<CleanOptions>(DEFAULT_CLEAN_OPTIONS)
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const outputRef = useRef<HTMLTextAreaElement>(null)

  const result = useMemo(() => cleanTextList(inputText, options), [inputText, options])

  function emitProcessed(nextInput: string, nextOptions: CleanOptions) {
    const nextResult = cleanTextList(nextInput, nextOptions)
    if (!nextResult.stats.hasInput) return
    // Privacy invariant: NEVER include inputText or outputText in analytics events.
    trackLocalEvent('tool_processed', {
      inputLines: nextResult.stats.inputLines,
      outputLines: nextResult.stats.outputLines,
      trimmedCount: nextResult.stats.trimmedCount,
      removedEmptyCount: nextResult.stats.removedEmptyCount,
      removedDuplicateCount: nextResult.stats.removedDuplicateCount,
      trimLines: nextOptions.trimLines,
      removeEmpty: nextOptions.removeEmpty,
      deduplicate: nextOptions.deduplicate,
      caseSensitive: nextOptions.caseSensitive,
    })
  }

  function handleInputChange(value: string) {
    setInputText(value)
    setFeedback(null)
    emitProcessed(value, options)
  }

  function toggleOption(key: keyof CleanOptions) {
    const nextOptions = { ...options, [key]: !options[key] }
    setOptions(nextOptions)
    setFeedback(null)
    emitProcessed(inputText, nextOptions)
  }

  function handleLoadSample() {
    setInputText(SAMPLE_TEXT)
    setFeedback({
      tone: 'success',
      message: 'Loaded the 5-line sample list (includes spaces, blank line, CJK text, and case variants).',
    })
    emitProcessed(SAMPLE_TEXT, options)
    inputRef.current?.focus()
  }

  function handleClear() {
    setInputText('')
    setFeedback(null)
    inputRef.current?.focus()
  }

  function handleResetOptions() {
    setOptions(DEFAULT_CLEAN_OPTIONS)
    setFeedback(null)
    emitProcessed(inputText, DEFAULT_CLEAN_OPTIONS)
  }

  async function handlePaste() {
    try {
      if (!navigator.clipboard?.readText) {
        throw new Error('Clipboard read unavailable')
      }
      const pasted = await navigator.clipboard.readText()
      setInputText(pasted)
      setFeedback(
        pasted.trim().length > 0
          ? { tone: 'success', message: 'Pasted text from clipboard.' }
          : { tone: 'warning', message: 'Clipboard was empty. Paste or load the sample list to begin.' },
      )
      emitProcessed(pasted, options)
    } catch {
      setFeedback({
        tone: 'warning',
        message: 'Clipboard paste was blocked by the browser. Click inside the Input box and press Ctrl+V (or Cmd+V).',
      })
      inputRef.current?.focus()
    }
  }

  function selectResultManually() {
    const el = outputRef.current
    if (!el) return
    el.focus()
    el.select()
    el.setSelectionRange(0, el.value.length)
  }

  async function handleCopy() {
    if (!result.stats.hasInput || !result.stats.hasOutput) {
      setFeedback({
        tone: 'error',
        message: 'Nothing to copy yet. Paste text or load the sample list first.',
      })
      return
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard write unavailable')
      }
      await navigator.clipboard.writeText(result.outputText)
      setFeedback({
        tone: 'success',
        message: `Copied ${result.stats.outputLines} cleaned ${result.stats.outputLines === 1 ? 'line' : 'lines'} to clipboard.`,
      })
      trackLocalEvent('copy_succeeded', {
        outputLines: result.stats.outputLines,
        inputLines: result.stats.inputLines,
      })
    } catch {
      selectResultManually()
      setFeedback({
        tone: 'warning',
        message:
          'Automatic copy failed in this browser context. Use the highlighted Result box below and press Ctrl+C (or Cmd+C) to copy manually.',
        showManualCopy: true,
      })
    }
  }

  function handleDownload() {
    if (!result.stats.hasInput || !result.stats.hasOutput) {
      setFeedback({
        tone: 'error',
        message: 'Nothing to download yet. Paste text or load the sample list first.',
      })
      return
    }
    const blob = new Blob([result.outputText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = toolConfig.downloadFilename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)

    setFeedback({
      tone: 'success',
      message: `Download started for ${toolConfig.downloadFilename} (${result.stats.outputLines} UTF-8 lines). Check your browser downloads to confirm saving.`,
    })
    trackLocalEvent('download_initiated', {
      outputLines: result.stats.outputLines,
      inputLines: result.stats.inputLines,
    })
  }

  const removedTotal = result.stats.removedEmptyCount + result.stats.removedDuplicateCount

  return (
    <div className="shell tool-main">
      <section className="tool-intro">
        <div>
          <div className="eyebrow">{toolConfig.heroEyebrow}</div>
          <h1 className="tool-title">{toolConfig.heroTitle}</h1>
          <p className="tool-lead">{toolConfig.heroDescription}</p>
        </div>
        <div className="privacy-pill" role="note">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>{toolConfig.privacyBadge}</span>
        </div>
      </section>

      <section className="workbench-options" aria-label="Cleaning options">
        <div className="toggle-group">
          <label className="toggle-chip" data-active={options.trimLines}>
            <input
              type="checkbox"
              checked={options.trimLines}
              onChange={() => toggleOption('trimLines')}
              data-option="trimLines"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>Trim spaces</span>
          </label>
          <label className="toggle-chip" data-active={options.removeEmpty}>
            <input
              type="checkbox"
              checked={options.removeEmpty}
              onChange={() => toggleOption('removeEmpty')}
              data-option="removeEmpty"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>Remove empty lines</span>
          </label>
          <label className="toggle-chip" data-active={options.deduplicate}>
            <input
              type="checkbox"
              checked={options.deduplicate}
              onChange={() => toggleOption('deduplicate')}
              data-option="deduplicate"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>Deduplicate (keep first)</span>
          </label>
          <label className="toggle-chip" data-active={options.caseSensitive}>
            <input
              type="checkbox"
              checked={options.caseSensitive}
              onChange={() => toggleOption('caseSensitive')}
              data-option="caseSensitive"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>Case sensitive</span>
          </label>
        </div>
        <div className="option-actions">
          <button type="button" className="btn btn-secondary" onClick={handleLoadSample} data-action="load-sample">
            <Sparkles size={14} aria-hidden="true" />
            <span>Load sample</span>
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleResetOptions} data-action="reset-options">
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset options</span>
          </button>
        </div>
      </section>

      <section className="panes" aria-label="Text list editor and cleaned result">
        <div className="pane">
          <div className="pane-header">
            <div className="pane-title-group">
              <label className="pane-title" htmlFor="list-input">
                Input
              </label>
              <span className="metric-pill" data-input-count>
                {result.stats.inputLines} {result.stats.inputLines === 1 ? 'line' : 'lines'}
              </span>
            </div>
            <div className="pane-actions">
              <button type="button" className="btn btn-secondary" onClick={handlePaste} data-action="paste">
                <ClipboardPaste size={14} aria-hidden="true" />
                <span>Paste</span>
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleClear} data-action="clear">
                <Trash2 size={14} aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>
          <textarea
            ref={inputRef}
            id="list-input"
            className="editor-textarea"
            value={inputText}
            onChange={(event) => handleInputChange(event.target.value)}
            placeholder={'Paste one item per line…\nExample:\n Apple \n\n梨\nApple\napple'}
            spellCheck={false}
            data-input-textarea
          />
          <div className="pane-footer">
            <span>Supports UTF-8, Chinese, and emoji</span>
            <span>Default: case-sensitive</span>
          </div>
        </div>

        <div className="pane">
          <div className="pane-header">
            <div className="pane-title-group">
              <label className="pane-title" htmlFor="list-output">
                Cleaned result
              </label>
              <span className={`metric-pill${removedTotal > 0 ? ' metric-pill-delta' : ''}`} data-output-count>
                {result.stats.outputLines} {result.stats.outputLines === 1 ? 'line' : 'lines'}
                {removedTotal > 0 ? ` · ${removedTotal} removed` : ''}
              </span>
            </div>
            <div className="pane-actions">
              <button type="button" className="btn btn-primary" onClick={handleCopy} data-action="copy">
                <Copy size={14} aria-hidden="true" />
                <span>Copy result</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleDownload} data-action="download">
                <Download size={14} aria-hidden="true" />
                <span>Download .txt</span>
              </button>
            </div>
          </div>
          <textarea
            ref={outputRef}
            id="list-output"
            className="editor-textarea"
            value={result.outputText}
            readOnly
            placeholder="Cleaned lines appear here automatically as you type or paste."
            spellCheck={false}
            data-output-textarea
          />
          <div className="pane-footer">
            <span>Line-for-line match with downloaded UTF-8 file</span>
            <span>{toolConfig.downloadFilename}</span>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          className={`feedback-banner feedback-${feedback.tone}`}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          aria-live={feedback.tone === 'error' ? 'assertive' : 'polite'}
          data-feedback
          data-tone={feedback.tone}
        >
          <span>{feedback.message}</span>
          {feedback.showManualCopy && (
            <div className="feedback-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={selectResultManually}
                data-action="select-manual"
              >
                Select result text
              </button>
              <button type="button" className="btn btn-primary" onClick={handleCopy} data-action="retry-copy">
                Try copy again
              </button>
            </div>
          )}
        </div>
      )}

      <section className="stats-strip" aria-label="Processing summary">
        <div className="stat-card">
          <div className="stat-label">Lines before</div>
          <div className="stat-value" data-stat-before>
            {result.stats.inputLines}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Lines after</div>
          <div className="stat-value" data-stat-after>
            {result.stats.outputLines}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Trimmed / Empty</div>
          <div className="stat-value" data-stat-trimmed-empty>
            {result.stats.trimmedCount} / {result.stats.removedEmptyCount}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Duplicates removed</div>
          <div className="stat-value" data-stat-dupes>
            {result.stats.removedDuplicateCount}
          </div>
        </div>
      </section>

      <section className="diff-panel" aria-label="Before and after line diff">
        <div className="diff-header">
          <h2>Before &amp; after diff</h2>
          <span className="metric-pill">Leading/trailing spaces shown as ·</span>
        </div>
        {result.diffRows.length === 0 ? (
          <p className="empty-diff">
            Paste text above or click <strong>Load sample</strong> to inspect how each line is trimmed, kept, or removed.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="diff-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Input line</th>
                  <th scope="col">Status</th>
                  <th scope="col">Result line</th>
                </tr>
              </thead>
              <tbody>
                {result.diffRows.map((row) => (
                  <tr key={row.lineNumber} data-diff-status={row.status}>
                    <td className="diff-mono tabular-nums">{row.lineNumber}</td>
                    <td className="diff-mono">{formatVisibleWhitespace(row.raw)}</td>
                    <td>
                      <span className={`status-tag status-${row.status}`}>
                        {statusLabel(row.status, row.firstSeenLine)}
                      </span>
                    </td>
                    <td className="diff-mono">
                      {row.processed === null ? '—' : formatVisibleWhitespace(row.processed)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
