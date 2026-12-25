#!/usr/bin/env node
/**
 * Outbound dead-link checker for Lite directory datasets.
 * Inspects unique http(s) URLs in src/data/items.json (source, licenseSource).
 * Use --dry-run to list targets with zero network requests.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function getArg(name, fallback) {
  const idx = process.argv.indexOf(name)
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]
  const eq = process.argv.find((arg) => arg.startsWith(`${name}=`))
  if (eq) return eq.slice(name.length + 1)
  return fallback
}

const dryRun = process.argv.includes('--dry-run')
const warnOnly = process.argv.includes('--warn-only')
const asJson = process.argv.includes('--json')
const asMarkdown = process.argv.includes('--markdown')
const timeoutMs = Number.parseInt(getArg('--timeout', '10000'), 10) || 10000
const concurrency = Math.max(1, Math.min(20, Number.parseInt(getArg('--concurrency', '5'), 10) || 5))
const itemsPath = resolve(process.cwd(), getArg('--file', 'src/data/items.json'))

if (!existsSync(itemsPath)) {
  console.error(`[check-links] Dataset not found: ${itemsPath}`)
  process.exit(1)
}

const dataset = JSON.parse(readFileSync(itemsPath, 'utf8'))
const urlMap = new Map()
let skippedNull = 0

for (const item of dataset.items ?? []) {
  for (const field of ['source', 'licenseSource']) {
    const raw = item[field]
    if (!raw || typeof raw !== 'string') {
      if (field === 'source') skippedNull++
      continue
    }
    let parsed
    try {
      parsed = new URL(raw)
    } catch {
      continue
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue
    const existing = urlMap.get(raw) ?? { url: raw, fields: new Set(), items: [] }
    existing.fields.add(field)
    if (!existing.items.includes(item.id)) existing.items.push(item.id)
    urlMap.set(raw, existing)
  }
}

const targets = [...urlMap.values()].map((entry) => ({
  url: entry.url,
  fields: [...entry.fields],
  items: entry.items,
}))

if (dryRun) {
  const report = {
    mode: 'dry-run',
    dataset: dataset.asOf ?? null,
    totalItems: (dataset.items ?? []).length,
    uniqueUrls: targets.length,
    skippedNullSources: skippedNull,
    targets,
  }
  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else if (asMarkdown) {
    const lines = [
      '# Directory link inventory (dry-run)',
      '',
      `- Total items: ${report.totalItems}`,
      `- Unique outbound URLs: ${report.uniqueUrls}`,
      `- Items without source URL: ${report.skippedNullSources}`,
      '',
      '| URL | Fields | Items |',
      '| --- | --- | --- |',
      ...targets.map((t) => `| ${t.url} | ${t.fields.join(', ')} | ${t.items.length} |`),
      '',
    ]
    process.stdout.write(lines.join('\n'))
  } else {
    console.log(
      `[check-links] DRY RUN · ${report.uniqueUrls} unique URLs across ${report.totalItems} items (${report.skippedNullSources} without source). Zero network requests sent.`,
    )
    for (const target of targets.slice(0, 10)) {
      console.log(`  - ${target.url} (${target.items.length} item${target.items.length === 1 ? '' : 's'})`)
    }
    if (targets.length > 10) {
      console.log(`  ... and ${targets.length - 10} more URLs`)
    }
  }
  process.exit(0)
}

async function probeUrl(target) {
  const attempt = async (method) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(target.url, {
        method,
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'user-agent': 'xiaoyi-starter-link-checker/0.4 (+local-audit)',
        },
      })
      return { ok: response.ok, status: response.status, finalUrl: response.url, redirected: response.redirected }
    } finally {
      clearTimeout(timer)
    }
  }

  try {
    let result = await attempt('HEAD')
    if (result.status === 405 || result.status === 403 || result.status === 501) {
      result = await attempt('GET')
    }
    const classification = result.ok ? (result.redirected ? 'redirected' : 'ok') : 'broken'
    return {
      ...target,
      classification,
      status: result.status,
      finalUrl: result.finalUrl,
      error: null,
    }
  } catch (error) {
    return {
      ...target,
      classification: 'broken',
      status: null,
      finalUrl: null,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

const results = []
let cursor = 0
const workers = Array.from({ length: Math.min(concurrency, targets.length || 1) }, async () => {
  while (cursor < targets.length) {
    const current = targets[cursor++]
    results.push(await probeUrl(current))
  }
})
await Promise.all(workers)

const summary = {
  ok: results.filter((r) => r.classification === 'ok').length,
  redirected: results.filter((r) => r.classification === 'redirected').length,
  broken: results.filter((r) => r.classification === 'broken').length,
  total: results.length,
}

if (asJson) {
  process.stdout.write(`${JSON.stringify({ mode: 'live', summary, results }, null, 2)}\n`)
} else if (asMarkdown) {
  const lines = [
    '# Directory link audit report',
    '',
    `- Checked: ${summary.total} (OK: ${summary.ok}, Redirected: ${summary.redirected}, Broken: ${summary.broken})`,
    '',
  ]
  const issues = results.filter((r) => r.classification !== 'ok')
  if (issues.length === 0) {
    lines.push('All checked outbound links returned HTTP 2xx without redirects.')
  } else {
    lines.push('| Status | Class | URL | Detail |')
    lines.push('| --- | --- | --- | --- |')
    for (const issue of issues) {
      const detail = issue.error ?? (issue.finalUrl && issue.finalUrl !== issue.url ? `→ ${issue.finalUrl}` : '')
      lines.push(`| ${issue.status ?? 'ERR'} | ${issue.classification} | ${issue.url} | ${detail} |`)
    }
  }
  lines.push('')
  process.stdout.write(lines.join('\n'))
} else {
  console.log(
    `[check-links] Checked ${summary.total} URLs · OK: ${summary.ok} · Redirected: ${summary.redirected} · Broken: ${summary.broken}`,
  )
  for (const broken of results.filter((r) => r.classification === 'broken')) {
    console.error(`  BROKEN [${broken.status ?? 'ERR'}] ${broken.url} (${broken.error ?? broken.items.join(', ')})`)
  }
}

if (summary.broken > 0 && !warnOnly) {
  process.exit(1)
}
