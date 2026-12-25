/**
 * Shared payment domain contracts & 4-state revenue isolation helpers.
 * Strictly separates:
 * - simulation     (zero-network local signed webhook/order tests)
 * - sandbox        (merchant test environment & official test cards)
 * - live_self_test (owner low-value production self-test — excluded from customer revenue)
 * - live_customer  (real customer payments — ONLY channel counted as customer revenue)
 */

export type PaymentProvider = 'waffo' | 'dodo'
export type PaymentChannel = 'simulation' | 'sandbox' | 'live_self_test' | 'live_customer'
export type PaymentEnvironment = 'test' | 'prod'
export type PaymentBilling = 'one_time' | 'subscription'
export type OrderStatus = 'pending' | 'paid' | 'failed' | 'refunded'

export interface PaymentPlanConfig {
  id: string
  name: string
  description: string
  amountCents: number
  currency?: string
  billing: PaymentBilling
  credits?: number
  entitlementTier?: string
}

export interface SitePaymentsConfig {
  provider: PaymentProvider
  currency: string
  plans: PaymentPlanConfig[]
}

export interface PaymentOrderRecord {
  id: string
  provider: PaymentProvider
  channel: PaymentChannel
  environment: PaymentEnvironment
  planId: string
  amountCents: number
  currency: string
  status: OrderStatus
  sessionId?: string
  metadata?: Record<string, string>
  createdAt: string
  paidAt?: string
}

export interface WebhookEventRecord {
  provider: PaymentProvider
  storeId: string
  environment: PaymentEnvironment
  eventType: string
  eventId: string
  orderId?: string
  payloadJson: string
  receivedAt: string
}

export interface PaymentCatalogRecord {
  provider: PaymentProvider
  environment: PaymentEnvironment
  merchantId: string
  storeId: string
  productIds: Record<string, string>
  webhookId?: string
  webhookUrl?: string
  updatedAt: string
}

export interface PaymentStore {
  createOrder(order: PaymentOrderRecord): Promise<void>
  getOrderById(id: string): Promise<PaymentOrderRecord | null>
  recordWebhookEvent(event: WebhookEventRecord, markOrderPaid: boolean): Promise<{ duplicate: boolean }>
  listOrders(): Promise<PaymentOrderRecord[]>
}

export function parseAmountToCents(amount: string | number | undefined | null): number | null {
  if (amount === undefined || amount === null) return null
  const trimmed = typeof amount === 'string' ? amount.trim() : String(amount)
  if (!trimmed) return null
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return Math.round(parsed * 100)
}

export function resolveChannelForProvider(input: {
  environment: PaymentEnvironment
  isSelfTest?: boolean
  isSimulation?: boolean
}): PaymentChannel {
  if (input.isSimulation) return 'simulation'
  if (input.environment === 'test') return 'sandbox'
  return input.isSelfTest ? 'live_self_test' : 'live_customer'
}

export function isCustomerRevenueChannel(channel: PaymentChannel): boolean {
  return channel === 'live_customer'
}

export function filterCustomerRevenueOrders(
  orders: ReadonlyArray<PaymentOrderRecord>,
): PaymentOrderRecord[] {
  return orders.filter((order) => order.status === 'paid' && isCustomerRevenueChannel(order.channel))
}

export function summarizeOrdersByChannel(
  orders: ReadonlyArray<PaymentOrderRecord>,
): Record<PaymentChannel, { count: number; paidCents: number }> {
  const summary: Record<PaymentChannel, { count: number; paidCents: number }> = {
    simulation: { count: 0, paidCents: 0 },
    sandbox: { count: 0, paidCents: 0 },
    live_self_test: { count: 0, paidCents: 0 },
    live_customer: { count: 0, paidCents: 0 },
  }
  for (const order of orders) {
    if (order.status !== 'paid') continue
    summary[order.channel].count += 1
    summary[order.channel].paidCents += order.amountCents
  }
  return summary
}

function webhookDedupeKey(event: WebhookEventRecord): string {
  return [
    event.provider,
    event.storeId,
    event.environment,
    event.eventType,
    event.eventId,
  ].join('|')
}

export class MemoryPaymentStore implements PaymentStore {
  private readonly orders = new Map<string, PaymentOrderRecord>()
  private readonly seenEvents = new Set<string>()
  public readonly events: WebhookEventRecord[] = []

  async createOrder(order: PaymentOrderRecord): Promise<void> {
    this.orders.set(order.id, { ...order })
  }

  async getOrderById(id: string): Promise<PaymentOrderRecord | null> {
    const row = this.orders.get(id)
    return row ? { ...row } : null
  }

  async recordWebhookEvent(
    event: WebhookEventRecord,
    markOrderPaid: boolean,
  ): Promise<{ duplicate: boolean }> {
    const key = webhookDedupeKey(event)
    if (this.seenEvents.has(key)) {
      return { duplicate: true }
    }
    this.seenEvents.add(key)
    this.events.push({ ...event })
    if (markOrderPaid && event.orderId) {
      const existing = this.orders.get(event.orderId)
      if (existing && existing.status !== 'paid') {
        this.orders.set(event.orderId, {
          ...existing,
          status: 'paid',
          paidAt: event.receivedAt,
        })
      }
    }
    return { duplicate: false }
  }

  async listOrders(): Promise<PaymentOrderRecord[]> {
    return [...this.orders.values()].map((o) => ({ ...o }))
  }
}
