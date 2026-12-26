/**
 * [INPUT]: 本机文本、语言和清洗选项。
 * [OUTPUT]: 撤销、结果切换、分页差异表、导出与交付插槽。
 * [POS]: 免费工具独立运行，付费区只读本机结果。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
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

  const [undo, setUndo] = useState('')
  const [page, setPage] = useState(0)
  const [output, setOutput] = useState(false)
  const limit = 25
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
  const pages = Math.ceil(result.diffRows.length / limit)
  const selected = Math.max(0, Math.min(page, pages - 1))
  const lang = activeLocale.split('-')[0]
  const tr = (en:string,zh:string,ja:string) => lang === 'zh' ? zh : lang === 'ja' ? ja : en
  const [previous, next, pagesLabel] = lang === 'zh' ? ['上一页','下一页','差异分页'] :
    lang === 'ja' ? ['前へ','次へ','変更点のページ'] : ['Previous','Next','Changes']
  useEffect(() => {
    const slot = document.querySelector('[data-export-slot]')
    const panel = document.querySelector('[data-pass]')
    if (slot && panel && !slot.contains(panel)) slot.append(panel)
    if (slot) slot.setAttribute('data-ready', String(Boolean(result.outputText.trim())))
    window.dispatchEvent(new Event('xiaoyi:result'))
  }, [result.outputText])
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
    setPage(0)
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
    setUndo('')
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
    if (inputText) setUndo(inputText)
    setOutput(false)
    setInputText(SAMPLE_TEXT)
    resetCopied()
    setFeedback({ tone: 'success', message: msg['feedback.loadedSample'] })
    emitProcessed(SAMPLE_TEXT, options)
    inputRef.current?.focus()
  }

  function handleClear() {
    setUndo(inputText)
    setOutput(false)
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
      if (!pasted.trim()) {
        setFeedback({tone:'warning',message:msg['feedback.clipboardEmpty']})
        return
      }
      if (inputText) setUndo(inputText)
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
    <div className="shell tool-main workpad">
      <section className="tool-intro">
        <div>

          <h1 className="tool-title">{toolConfig.heroTitle}</h1>
          <p className="tool-lead">{toolConfig.heroDescription}</p>
        </div>
        <div className="privacy-pill" role="note">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>{toolConfig.privacyBadge}</span>
        </div>
      </section>

      <Card className="workbench-options" aria-label={msg['options.aria']}>
        <details className="options-fold" open={typeof window !== 'undefined' && !window.matchMedia('(max-width: 860px)').matches}>
          <summary>{msg['options.aria']} <span>{Object.values(options).filter(Boolean).length} / 4</span></summary>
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
        </details>
        <div className="option-actions">
          <Button className="motion-press" variant="outline" onClick={handleLoadSample} data-action="load-sample">
            <Sparkles aria-hidden="true" />
            <span>{msg['options.loadSample']}</span>
          </Button>
          {undo && <Button variant="outline" data-undo="" onClick={()=>{
            handleInputChange(undo)
            setOutput(false)
            requestAnimationFrame(()=>inputRef.current?.focus())
          }}>{tr('Undo','撤销','元に戻す')}</Button>}
          <Button className="motion-press" variant="ghost" onClick={handleResetOptions} data-action="reset-options">
            <RotateCcw aria-hidden="true" />
            <span>{msg['options.reset']}</span>
          </Button>
        </div>
      </Card>

      <div className="pane-switch">
        <button type="button" aria-pressed={!output} onClick={() => setOutput(false)}>{msg['panes.inputLabel']}</button>
        <button type="button" aria-pressed={output} onClick={() => setOutput(true)}>{msg['panes.outputLabel']} · {result.stats.outputLines}</button>
      </div>
      <section className="panes" data-output={output} aria-label={msg['panes.aria']}>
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
              <Button className="motion-press" variant="ghost" size="sm" disabled={!inputText} onClick={handleClear} data-action="clear">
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
            placeholder={tr('Paste your list here…','在这里粘贴清单…','ここに貼り付けてください…')}
            spellCheck={false}
            data-input-textarea
          />
          <CardFooter className="pane-foot">
            <span>{tr('One item per line','每行一项','1行に1項目')}</span>
            <span>{inputText.length.toLocaleString(activeLocale)} {tr('characters','字符','文字')}</span>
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
                disabled={!result.outputText} onClick={handleCopy}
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
              <Button className="motion-press" variant="outline" size="sm" disabled={!result.outputText} onClick={handleDownload} data-action="download">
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
            placeholder={result.stats.hasInput?tr('All rows were removed. Review your options.','没有保留行，请检查设置。','設定を確認してください。'):''}
            spellCheck={false}
            data-output-textarea
          />
          {!inputText && <div className="result-ghost" aria-hidden="true">
            <svg aria-hidden="true" viewBox="0 0 148 68" width="148" height="68" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <rect x="7" y="7" width="44" height="54" rx="7" fill="var(--card)"/>
              <path d="M17 20h23M17 29h13M17 38h23M17 47h17M65 34h17m-6-6 6 6-6 6"/>
              <rect x="96" y="7" width="44" height="54" rx="7" fill="var(--card)"/>
              <path d="M106 20h22M106 29h13M106 38h17"/>
              <circle cx="132" cy="53" r="13" stroke="none" fill="currentColor"/>
              <path d="m126 53 4 4 8-9" stroke="var(--card)"/>
            </svg>
            {tr('Your clean list will appear here','整理后的内容将显示在这里','ここに結果が表示されます')}
          </div>}
          <CardFooter className="pane-foot">
            <span aria-live="polite">{removedTotal} {tr('rows removed','行已移除','行を削除')}</span>
            <span>{tr('Order preserved','保留原顺序','順序を維持')}</span>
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

      {inputText && <button type="button" className="jump-result" onClick={()=>{
        setOutput(!output)
        requestAnimationFrame(()=> (output ? inputRef : outputRef).current?.focus())
      }}>{output ? '← '+msg['panes.inputLabel'] : msg['panes.outputLabel']+' ('+result.stats.outputLines+') →'}</button>}
      <div data-export-slot="" />
      {inputText && <>
      <section className="stats-strip"  aria-label={msg['stats.aria']}>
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
        {pages > 1 && <nav className="diff-nav" aria-label={pagesLabel}>
          <Button variant="outline" disabled={selected === 0} onClick={() => setPage(selected - 1)}>{previous}</Button>
          <span aria-live="polite">{selected + 1} / {pages}</span>
          <Button variant="outline" disabled={selected + 1 === pages} onClick={() => setPage(selected + 1)}>{next}</Button>
        </nav>}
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
              {result.diffRows.slice(selected * limit, (selected + 1) * limit).map((row) => (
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
      </>}
    </div>
  )
}
