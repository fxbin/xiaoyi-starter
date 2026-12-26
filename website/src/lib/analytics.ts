/**
 * Local testable analytics interface with strict privacy hygiene and test-traffic isolation.
 * - Third-party analytics are disabled by default (zero external requests).
 * - Rejects user content/text fields, long strings, data/blob URLs, and non-scalar payloads.
 * - Tags non-production/local/preview/webdriver sessions with isTestTraffic: true.
 */

export type TrafficChannel = 'test' | 'preview' | 'production'

export type AllowedEventName =
  | 'directory_view'
  | 'source_click'
  | 'tool_processed'
  | 'copy_succeeded'
  | 'download_initiated'

export interface LocalAnalyticsEvent {
  name: AllowedEventName
  timestamp: string
  trafficChannel: TrafficChannel
  isTestTraffic: boolean
  payload: Record<string, string | number | boolean>
}

const FORBIDDEN_KEYS = new Set([
  'text',
  'content',
  'input',
  'output',
  'body',
  'raw',
  'value',
  'clipboard',
  'sample',
  'email',
  'token',
  'secret',
  'password',
])

const ALLOWED_KEYS = new Set([
  'page',
  'category',
  'itemId',
  'repository',
  'linkType',
  'tested',
  'resultCount',
  'fileName',
  'artifactId',
  'inputLines',
  'outputLines',
  'trimmedCount',
  'removedEmptyCount',
  'removedDuplicateCount',
  'caseSensitive',
  'trimLines',
  'removeEmpty',
  'deduplicate',
])

const MEDIA_OR_BLOB_RE = /^(?:data:|blob:)|;base64,/i
const MAX_STRING_LEN = 120

export function sanitizeEventPayload(
  raw: Record<string, unknown> = {},
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(raw)) {
    const lower = key.toLowerCase()
    if (FORBIDDEN_KEYS.has(lower) || !ALLOWED_KEYS.has(key)) continue
    if (typeof value === 'boolean') {
      clean[key] = value
      continue
    }
    if (typeof value === 'number') {
      if (Number.isFinite(value)) clean[key] = value
      continue
    }
    if (typeof value === 'string') {
      if (value.length > MAX_STRING_LEN) continue
      if (MEDIA_OR_BLOB_RE.test(value)) continue
      if (value.includes('\n') || value.includes('\r')) continue
      clean[key] = value
    }
  }
  return clean
}

export function detectTrafficChannel(
  configuredMode?: string,
  loc?: { hostname?: string; search?: string },
  isWebdriver?: boolean,
): TrafficChannel {
  if (isWebdriver) return 'test'
  const hostname = (loc?.hostname ?? '').toLowerCase()
  const search = loc?.search ?? ''
  if (/[?&]test_traffic=1(?:&|$)/.test(search)) return 'test'
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.localhost')
  ) {
    return 'test'
  }
  if (configuredMode !== 'live' || hostname.endsWith('.workers.dev') || hostname.endsWith('.pages.dev')) {
    return 'preview'
  }
  return 'production'
}

export function filterProductionEvents(events: ReadonlyArray<LocalAnalyticsEvent>): LocalAnalyticsEvent[] {
  return events.filter((event) => !event.isTestTraffic && event.trafficChannel === 'production')
}

interface AnalyticsStore {
  getEvents: () => LocalAnalyticsEvent[]
  getProductionEvents: () => LocalAnalyticsEvent[]
  clearEvents: () => void
  getTrafficChannel: () => TrafficChannel
}

declare global {
  interface Window {
    __XIAOYI_ANALYTICS__?: AnalyticsStore
  }
}

const memoryEvents: LocalAnalyticsEvent[] = []

function resolveRuntimeChannel(): TrafficChannel {
  if (typeof window === 'undefined') return 'test'
  const mode = document.documentElement.getAttribute('data-env') ?? 'preview'
  const isWebdriver = typeof navigator !== 'undefined' && navigator.webdriver === true
  return detectTrafficChannel(mode, window.location, isWebdriver)
}

function ensureStore(): void {
  if (typeof window === 'undefined' || window.__XIAOYI_ANALYTICS__) return
  window.__XIAOYI_ANALYTICS__ = {
    getEvents: () => [...memoryEvents],
    getProductionEvents: () => filterProductionEvents(memoryEvents),
    clearEvents: () => {
      memoryEvents.length = 0
    },
    getTrafficChannel: () => resolveRuntimeChannel(),
  }
}

export function trackLocalEvent(
  name: AllowedEventName,
  rawPayload: Record<string, unknown> = {},
): LocalAnalyticsEvent {
  const trafficChannel = resolveRuntimeChannel()
  const event: LocalAnalyticsEvent = {
    name,
    timestamp: new Date().toISOString(),
    trafficChannel,
    isTestTraffic: trafficChannel !== 'production',
    payload: sanitizeEventPayload(rawPayload),
  }
  if (typeof window !== 'undefined') {
    ensureStore()
    memoryEvents.push(event)
    window.dispatchEvent(new CustomEvent('xiaoyi:analytics', { detail: event }))
  }
  return event
}
