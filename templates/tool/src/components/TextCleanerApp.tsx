import { Check, ClipboardPaste, Copy, Download, FileText, RotateCcw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { trackLocalEvent } from '../lib/analytics.ts'
import { interpolate } from '../lib/i18n.ts'
import { getToolMessages, type ToolDictionary } from '../lib/messages.ts'
import type { SiteConfig } from '../lib/site-config.ts'
import {
  type CleanOptions,
  cleanTextList,
  DEFAULT_CLEAN_OPTIONS,
  type DiffStatus,
  formatVisibleWhitespace,
  SAMPLE_TEXT,
} from '../lib/text-cleaner.ts'
import { EmptyState } from './patterns/EmptyState.tsx'
import {
  Badge,
  Button,
  Card,
  CardFooter,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from './ui/index.ts'

interface FeedbackState {
  tone: 'success' | 'warning' | 'error'
  message: string
  showManualCopy?: boolean
}

function statusLabel(msg: ToolDictionary, status: DiffStatus, firstSeenLine?: number): string {
  switch (status) {
    case 'trimmed':
      return msg['status.trimmed']
    case 'removed-empty':
      return msg['status.removedEmpty']
    case 'removed-duplicate':
      return firstSeenLine
        ? interpolate(msg['status.duplicateOf'], { line: firstSeenLine })
        : msg['status.removedDuplicate']
    default:
      return msg['status.kept']
  }
}

function statusBadgeVariant(status: DiffStatus): 'secondary' | 'success' | 'destructive' {
  if (status === 'trimmed') return 'success'
  if (status === 'removed-empty' || status === 'removed-duplicate') return 'destructive'
  return 'secondary'
}

export function TextCleanerApp({ site, locale }: { site: SiteConfig; locale?: string }) {
  const activeLocale = locale ?? site.site.defaultLocale
  const msg = getToolMessages(activeLocale)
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
  const [copied, setCopied] = useState(false)
  const [pulseActive, setPulseActive] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const outputRef = useRef<HTMLTextAreaElement>(null)
  const copyTimerRef = useRef<number | null>(null)
  const pulseTimerRef = useRef<number | null>(null)
  const prevSigRef = useRef<string>('')

  const result = useMemo(() => cleanTextList(inputText, options), [inputText, options])
  const statsSignature = `${result.stats.hasInput}:${result.stats.outputLines}:${result.stats.trimmedCount}:${result.stats.removedEmptyCount}:${result.stats.removedDuplicateCount}`
  const lineUnit = (count: number) => (count === 1 ? msg['panes.lineSingular'] : msg['panes.linePlural'])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!result.stats.hasInput) {
      prevSigRef.current = statsSignature
      setPulseActive(false)
      return
    }
    if (prevSigRef.current && prevSigRef.current !== statsSignature) {
      setPulseActive(false)
      const frame = window.requestAnimationFrame(() => {
        setPulseActive(true)
        if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current)
        pulseTimerRef.current = window.setTimeout(() => setPulseActive(false), 280)
      })
      prevSigRef.current = statsSignature
      return () => window.cancelAnimationFrame(frame)
    }
    prevSigRef.current = statsSignature
  }, [result.stats.hasInput, statsSignature])

  function resetCopied() {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
    setCopied(false)
  }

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
    resetCopied()
    emitProcessed(value, options)
  }

  function toggleOption(key: keyof CleanOptions) {
    const nextOptions = { ...options, [key]: !options[key] }
    setOptions(nextOptions)
    setFeedback(null)
    resetCopied()
    emitProcessed(inputText, nextOptions)
  }

  function handleLoadSample() {
    setInputText(SAMPLE_TEXT)
    resetCopied()
    setFeedback({ tone: 'success', message: msg['feedback.loadedSample'] })
    emitProcessed(SAMPLE_TEXT, options)
    inputRef.current?.focus()
  }

  function handleClear() {
    setInputText('')
    resetCopied()
    setFeedback(null)
    inputRef.current?.focus()
  }

  function handleResetOptions() {
    setOptions(DEFAULT_CLEAN_OPTIONS)
    resetCopied()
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
      resetCopied()
      setFeedback(
        pasted.trim().length > 0
          ? { tone: 'success', message: msg['feedback.pasted'] }
          : { tone: 'warning', message: msg['feedback.clipboardEmpty'] },
      )
      emitProcessed(pasted, options)
    } catch {
      setFeedback({ tone: 'warning', message: msg['feedback.pasteBlocked'] })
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
      resetCopied()
      setFeedback({ tone: 'error', message: msg['feedback.nothingToCopy'] })
      return
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard write unavailable')
      }
      await navigator.clipboard.writeText(result.outputText)
      setCopied(true)
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600)
      setFeedback({
        tone: 'success',
        message: interpolate(msg['feedback.copiedLines'], {
          count: result.stats.outputLines,
          unit: lineUnit(result.stats.outputLines),
        }),
      })
      trackLocalEvent('copy_succeeded', {
        outputLines: result.stats.outputLines,
        inputLines: result.stats.inputLines,
      })
    } catch {
      resetCopied()
      selectResultManually()
      setFeedback({
        tone: 'warning',
        message: msg['feedback.copyFailed'],
        showManualCopy: true,
      })
    }
  }

  function handleDownload() {
    if (!result.stats.hasInput || !result.stats.hasOutput) {
      setFeedback({ tone: 'error', message: msg['feedback.nothingToDownload'] })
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
      message: interpolate(msg['feedback.downloadStarted'], {
        filename: toolConfig.downloadFilename,
        count: result.stats.outputLines,
      }),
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

      <Card className="workbench-options" aria-label={msg['options.aria']}>
        <div className="toggle-group">
          <label className="toggle-chip motion-press" data-active={options.trimLines}>
            <input
              type="checkbox"
              checked={options.trimLines}
              onChange={() => toggleOption('trimLines')}
              data-option="trimLines"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>{msg['options.trimLines']}</span>
          </label>
          <label className="toggle-chip motion-press" data-active={options.removeEmpty}>
            <input
              type="checkbox"
              checked={options.removeEmpty}
              onChange={() => toggleOption('removeEmpty')}
              data-option="removeEmpty"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>{msg['options.removeEmpty']}</span>
          </label>
          <label className="toggle-chip motion-press" data-active={options.deduplicate}>
            <input
              type="checkbox"
              checked={options.deduplicate}
              onChange={() => toggleOption('deduplicate')}
              data-option="deduplicate"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>{msg['options.deduplicate']}</span>
          </label>
          <label className="toggle-chip motion-press" data-active={options.caseSensitive}>
            <input
              type="checkbox"
              checked={options.caseSensitive}
              onChange={() => toggleOption('caseSensitive')}
              data-option="caseSensitive"
            />
            <span className="toggle-dot" aria-hidden="true" />
            <span>{msg['options.caseSensitive']}</span>
          </label>
        </div>
        <div className="option-actions">
          <Button className="motion-press" variant="outline" onClick={handleLoadSample} data-action="load-sample">
            <Sparkles aria-hidden="true" />
            <span>{msg['options.loadSample']}</span>
          </Button>
          <Button className="motion-press" variant="ghost" onClick={handleResetOptions} data-action="reset-options">
            <RotateCcw aria-hidden="true" />
            <span>{msg['options.reset']}</span>
          </Button>
        </div>
      </Card>

      <section className="panes" aria-label={msg['panes.aria']}>
        <Card className="pane-card">
          <div className="pane-head">
            <div className="pane-title-group">
              <label className="pane-title" htmlFor="list-input">
                {msg['panes.inputLabel']}
              </label>
              <Badge variant="secondary" data-input-count>
                {result.stats.inputLines} {lineUnit(result.stats.inputLines)}
              </Badge>
            </div>
            <div className="pane-actions">
              <Button className="motion-press" variant="outline" size="sm" onClick={handlePaste} data-action="paste">
                <ClipboardPaste aria-hidden="true" />
                <span>{msg['panes.paste']}</span>
              </Button>
              <Button className="motion-press" variant="ghost" size="sm" onClick={handleClear} data-action="clear">
                <Trash2 aria-hidden="true" />
                <span>{msg['panes.clear']}</span>
              </Button>
            </div>
          </div>
          <Textarea
            ref={inputRef}
            id="list-input"
            className="workbench-textarea"
            value={inputText}
            onChange={(event) => handleInputChange(event.target.value)}
            placeholder={msg['panes.inputPlaceholder']}
            spellCheck={false}
            data-input-textarea
          />
          <CardFooter className="pane-foot">
            <span>{msg['panes.inputFootLeft']}</span>
            <span>{msg['panes.inputFootRight']}</span>
          </CardFooter>
        </Card>

        <Card className="pane-card">
          <div className="pane-head">
            <div className="pane-title-group">
              <label className="pane-title" htmlFor="list-output">
                {msg['panes.outputLabel']}
              </label>
              <Badge variant={removedTotal > 0 ? 'success' : 'secondary'} data-output-count>
                {result.stats.outputLines} {lineUnit(result.stats.outputLines)}
                {removedTotal > 0 ? ` · ${interpolate(msg['panes.removedCount'], { count: removedTotal })}` : ''}
              </Badge>
            </div>
            <div className="pane-actions">
              <Button
                className="copy-morph copy-morph-on-primary motion-press"
                variant="default"
                size="sm"
                onClick={handleCopy}
                data-action="copy"
                data-copied={copied ? 'true' : 'false'}
              >
                <span className="copy-icon-slot" aria-hidden="true">
                  <Copy className="copy-icon-default" />
                  <Check className="copy-icon-done" />
                </span>
                <span className="copy-label-viewport">
                  <span className="copy-label-track">
                    <span className="copy-label-item">{msg['panes.copyResult']}</span>
                    <span className="copy-label-item copy-label-done">{msg['panes.copied']}</span>
                  </span>
                </span>
              </Button>
              <Button className="motion-press" variant="outline" size="sm" onClick={handleDownload} data-action="download">
                <Download aria-hidden="true" />
                <span>{msg['panes.download']}</span>
              </Button>
            </div>
          </div>
          <Textarea
            ref={outputRef}
            id="list-output"
            className="workbench-textarea"
            value={result.outputText}
            readOnly
            placeholder={msg['panes.outputPlaceholder']}
            spellCheck={false}
            data-output-textarea
          />
          <CardFooter className="pane-foot">
            <span>{msg['panes.outputFootLeft']}</span>
            <span>{toolConfig.downloadFilename}</span>
          </CardFooter>
        </Card>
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
              <Button className="motion-press" variant="outline" size="sm" onClick={selectResultManually} data-action="select-manual">
                {msg['feedback.selectManual']}
              </Button>
              <Button className="motion-press" variant="default" size="sm" onClick={handleCopy} data-action="retry-copy">
                {msg['feedback.retryCopy']}
              </Button>
            </div>
          )}
        </div>
      )}

      <section className="stats-strip" aria-label={msg['stats.aria']}>
        <Card className="stat-card">
          <div className="stat-label">{msg['stats.before']}</div>
          <div className="stat-value" data-stat-before>
            {result.stats.inputLines}
          </div>
        </Card>
        <Card className="stat-card" data-pulsing={pulseActive ? 'true' : 'false'}>
          <div className="stat-label">{msg['stats.after']}</div>
          <div className="stat-value" data-stat-after>
            {result.stats.outputLines}
          </div>
        </Card>
        <Card className="stat-card" data-pulsing={pulseActive ? 'true' : 'false'}>
          <div className="stat-label">{msg['stats.trimmedEmpty']}</div>
          <div className="stat-value" data-stat-trimmed-empty>
            {result.stats.trimmedCount} / {result.stats.removedEmptyCount}
          </div>
        </Card>
        <Card className="stat-card" data-pulsing={pulseActive ? 'true' : 'false'}>
          <div className="stat-label">{msg['stats.dupes']}</div>
          <div className="stat-value" data-stat-dupes>
            {result.stats.removedDuplicateCount}
          </div>
        </Card>
      </section>

      <Card className="diff-card" aria-label={msg['diff.aria']}>
        <div className="diff-card-head">
          <h2>{msg['diff.title']}</h2>
          <Badge variant="outline">{msg['diff.badge']}</Badge>
        </div>
        {result.diffRows.length === 0 ? (
          <div className="diff-empty-wrap">
            <EmptyState
              icon={FileText}
              title={msg['diff.emptyTitle']}
              description={msg['diff.emptyDesc']}
              action={
                <Button className="motion-press" variant="outline" size="sm" onClick={handleLoadSample}>
                  <Sparkles aria-hidden="true" />
                  <span>{msg['options.loadSample']}</span>
                </Button>
              }
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{msg['diff.colNum']}</TableHead>
                <TableHead>{msg['diff.colInput']}</TableHead>
                <TableHead>{msg['diff.colStatus']}</TableHead>
                <TableHead>{msg['diff.colResult']}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.diffRows.map((row) => (
                <TableRow key={row.lineNumber} data-diff-status={row.status}>
                  <TableCell className="diff-mono tabular-nums">{row.lineNumber}</TableCell>
                  <TableCell className="diff-mono">{formatVisibleWhitespace(row.raw)}</TableCell>
                  <TableCell>
                    <Badge variant={statusBadgeVariant(row.status)}>
                      {statusLabel(msg, row.status, row.firstSeenLine)}
                    </Badge>
                  </TableCell>
                  <TableCell className="diff-mono">
                    {row.processed === null ? '—' : formatVisibleWhitespace(row.processed)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
