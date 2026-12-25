/**
 * SaaS repository contract with two interchangeable adapters:
 * - MemorySaasRepository: zero-dependency local dev, simulation, and test store
 * - D1SaasRepository: Cloudflare D1 adapter using atomic db.batch([...]) statements
 */
import type {
  PaymentOrderRecord,
  PaymentStore,
  WebhookEventRecord,
} from '../payments/types.ts'

export interface UserRecord {
  id: string
  email: string
  passwordHash: string
  entitlementTier: string
  creditBalance: number
  createdAt: string
}

export interface PublicUser {
  id: string
  email: string
  entitlementTier: string
  creditBalance: number
  createdAt: string
}

export interface SessionRecord {
  tokenHash: string
  userId: string
  expiresAt: string
  createdAt: string
}

export interface CreditLedgerEntry {
  id: string
  userId: string
  delta: number
  balanceAfter: number
  reason: string
  referenceId: string
  channel: string
  createdAt: string
}

export interface AsyncJobRecord {
  id: string
  userId: string
  jobType: string
  title: string
  inputSummary: string
  status: 'queued' | 'completed' | 'failed'
  resultJson: string
  creditCost: number
  createdAt: string
  updatedAt: string
}

export class EmailAlreadyExistsError extends Error {
  constructor(email: string) {
    super(`An account already exists for ${email}.`)
    this.name = 'EmailAlreadyExistsError'
  }
}

export class InsufficientCreditsError extends Error {
  constructor(required: number, available: number) {
    super(`Insufficient credits: need ${required}, have ${available}.`)
    this.name = 'InsufficientCreditsError'
  }
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    entitlementTier: user.entitlementTier,
    creditBalance: user.creditBalance,
    createdAt: user.createdAt,
  }
}

export interface SaasRepository extends PaymentStore {
  createUserWithBonus(input: {
    id: string
    email: string
    passwordHash: string
    bonusCredits: number
    createdAt: string
  }): Promise<UserRecord>
  getUserByEmail(email: string): Promise<UserRecord | null>
  getUserById(id: string): Promise<UserRecord | null>
  createSession(session: SessionRecord): Promise<void>
  getSessionUser(tokenHash: string, nowIso?: string): Promise<UserRecord | null>
  deleteSession(tokenHash: string): Promise<void>
  applyCreditDelta(input: {
    id: string
    userId: string
    delta: number
    reason: string
    referenceId: string
    channel: string
    createdAt: string
  }): Promise<{ applied: boolean; duplicate: boolean; balanceAfter: number }>
  listLedger(userId: string, limit?: number): Promise<CreditLedgerEntry[]>
  createJobAndSpendCredits(input: {
    job: AsyncJobRecord
    ledgerEntryId: string
  }): Promise<{ job: AsyncJobRecord; user: UserRecord }>
  listUserJobs(userId: string, limit?: number): Promise<AsyncJobRecord[]>
  getUserJob(userId: string, jobId: string): Promise<AsyncJobRecord | null>
  fulfillPaidOrder(input: {
    order: PaymentOrderRecord
    userId: string
    creditsToGrant: number
    entitlementTier: string
    ledgerEntryId: string
    createdAt: string
  }): Promise<{ credited: boolean; user: UserRecord | null }>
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

function ledgerKey(userId: string, reason: string, referenceId: string): string {
  return `${userId}|${reason}|${referenceId}`
}

export class MemorySaasRepository implements SaasRepository {
  private readonly usersById = new Map<string, UserRecord>()
  private readonly usersByEmail = new Map<string, string>()
  private readonly sessions = new Map<string, SessionRecord>()
  private readonly ledger: CreditLedgerEntry[] = []
  private readonly seenLedger = new Set<string>()
  private readonly jobs = new Map<string, AsyncJobRecord>()
  private readonly orders = new Map<string, PaymentOrderRecord>()
  private readonly seenWebhooks = new Set<string>()

  async createUserWithBonus(input: {
    id: string
    email: string
    passwordHash: string
    bonusCredits: number
    createdAt: string
  }): Promise<UserRecord> {
    const email = input.email.trim().toLowerCase()
    if (this.usersByEmail.has(email)) {
      throw new EmailAlreadyExistsError(email)
    }
    const user: UserRecord = {
      id: input.id,
      email,
      passwordHash: input.passwordHash,
      entitlementTier: 'free',
      creditBalance: 0,
      createdAt: input.createdAt,
    }
    this.usersById.set(user.id, user)
    this.usersByEmail.set(email, user.id)
    if (input.bonusCredits > 0) {
      await this.applyCreditDelta({
        id: `led_bonus_${user.id}`,
        userId: user.id,
        delta: input.bonusCredits,
        reason: 'signup_bonus',
        referenceId: user.id,
        channel: 'system',
        createdAt: input.createdAt,
      })
    }
    return { ...this.usersById.get(user.id)! }
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const id = this.usersByEmail.get(email.trim().toLowerCase())
    if (!id) return null
    const user = this.usersById.get(id)
    return user ? { ...user } : null
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const user = this.usersById.get(id)
    return user ? { ...user } : null
  }

  async createSession(session: SessionRecord): Promise<void> {
    this.sessions.set(session.tokenHash, { ...session })
  }

  async getSessionUser(tokenHash: string, nowIso = new Date().toISOString()): Promise<UserRecord | null> {
    const session = this.sessions.get(tokenHash)
    if (!session) return null
    if (session.expiresAt <= nowIso) {
      this.sessions.delete(tokenHash)
      return null
    }
    return this.getUserById(session.userId)
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash)
  }

  async applyCreditDelta(input: {
    id: string
    userId: string
    delta: number
    reason: string
    referenceId: string
    channel: string
    createdAt: string
  }): Promise<{ applied: boolean; duplicate: boolean; balanceAfter: number }> {
    const user = this.usersById.get(input.userId)
    if (!user) {
      throw new Error(`User not found: ${input.userId}`)
    }
    const key = ledgerKey(input.userId, input.reason, input.referenceId)
    if (this.seenLedger.has(key)) {
      return { applied: false, duplicate: true, balanceAfter: user.creditBalance }
    }
    const nextBalance = user.creditBalance + input.delta
    if (nextBalance < 0) {
      throw new InsufficientCreditsError(Math.abs(input.delta), user.creditBalance)
    }
    user.creditBalance = nextBalance
    this.seenLedger.add(key)
    this.ledger.push({
      id: input.id,
      userId: input.userId,
      delta: input.delta,
      balanceAfter: nextBalance,
      reason: input.reason,
      referenceId: input.referenceId,
      channel: input.channel,
      createdAt: input.createdAt,
    })
    return { applied: true, duplicate: false, balanceAfter: nextBalance }
  }

  async listLedger(userId: string, limit = 25): Promise<CreditLedgerEntry[]> {
    return this.ledger
      .filter((entry) => entry.userId === userId)
      .slice()
      .reverse()
      .slice(0, limit)
      .map((entry) => ({ ...entry }))
  }

  async createJobAndSpendCredits(input: {
    job: AsyncJobRecord
    ledgerEntryId: string
  }): Promise<{ job: AsyncJobRecord; user: UserRecord }> {
    const user = this.usersById.get(input.job.userId)
    if (!user) throw new Error(`User not found: ${input.job.userId}`)
    if (input.job.creditCost > 0) {
      await this.applyCreditDelta({
        id: input.ledgerEntryId,
        userId: user.id,
        delta: -input.job.creditCost,
        reason: 'job_run',
        referenceId: input.job.id,
        channel: 'workspace',
        createdAt: input.job.createdAt,
      })
    }
    const saved = { ...input.job }
    this.jobs.set(saved.id, saved)
    return { job: { ...saved }, user: { ...user } }
  }

  async listUserJobs(userId: string, limit = 20): Promise<AsyncJobRecord[]> {
    return [...this.jobs.values()]
      .filter((job) => job.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((job) => ({ ...job }))
  }

  async getUserJob(userId: string, jobId: string): Promise<AsyncJobRecord | null> {
    const job = this.jobs.get(jobId)
    if (!job || job.userId !== userId) return null
    return { ...job }
  }

  async fulfillPaidOrder(input: {
    order: PaymentOrderRecord
    userId: string
    creditsToGrant: number
    entitlementTier: string
    ledgerEntryId: string
    createdAt: string
  }): Promise<{ credited: boolean; user: UserRecord | null }> {
    const user = this.usersById.get(input.userId)
    if (!user) return { credited: false, user: null }
    let credited = false
    if (input.creditsToGrant > 0) {
      const res = await this.applyCreditDelta({
        id: input.ledgerEntryId,
        userId: user.id,
        delta: input.creditsToGrant,
        reason: 'payment_topup',
        referenceId: input.order.id,
        channel: input.order.channel,
        createdAt: input.createdAt,
      })
      credited = res.applied
    }
    if (input.entitlementTier && user.entitlementTier === 'free') {
      user.entitlementTier = input.entitlementTier
    }
    return { credited, user: { ...user } }
  }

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
    if (this.seenWebhooks.has(key)) return { duplicate: true }
    this.seenWebhooks.add(key)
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

export interface D1LikePreparedStatement {
  bind(...values: unknown[]): D1LikePreparedStatement
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>
}

export interface D1LikeDatabase {
  prepare(sql: string): D1LikePreparedStatement
  batch<T = unknown>(statements: D1LikePreparedStatement[]): Promise<T[]>
}

function mapUserRow(row: Record<string, unknown> | null): UserRecord | null {
  if (!row) return null
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    entitlementTier: String(row.entitlement_tier),
    creditBalance: Number(row.credit_balance),
    createdAt: String(row.created_at),
  }
}

function mapLedgerRow(row: Record<string, unknown>): CreditLedgerEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    delta: Number(row.delta),
    balanceAfter: Number(row.balance_after),
    reason: String(row.reason),
    referenceId: String(row.reference_id),
    channel: String(row.channel),
    createdAt: String(row.created_at),
  }
}

function mapJobRow(row: Record<string, unknown>): AsyncJobRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    jobType: String(row.job_type),
    title: String(row.title),
    inputSummary: String(row.input_summary),
    status: String(row.status) as AsyncJobRecord['status'],
    resultJson: String(row.result_json),
    creditCost: Number(row.credit_cost),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

function mapOrderRow(row: Record<string, unknown> | null): PaymentOrderRecord | null {
  if (!row) return null
  let metadata: Record<string, string> | undefined
  if (typeof row.metadata_json === 'string' && row.metadata_json) {
    try {
      metadata = JSON.parse(row.metadata_json) as Record<string, string>
    } catch {
      metadata = undefined
    }
  }
  return {
    id: String(row.id),
    provider: String(row.provider) as PaymentOrderRecord['provider'],
    channel: String(row.channel) as PaymentOrderRecord['channel'],
    environment: String(row.environment) as PaymentOrderRecord['environment'],
    planId: String(row.plan_id),
    amountCents: Number(row.amount_cents),
    currency: String(row.currency),
    status: String(row.status) as PaymentOrderRecord['status'],
    sessionId: typeof row.session_id === 'string' ? row.session_id : undefined,
    metadata,
    createdAt: String(row.created_at),
    paidAt: typeof row.paid_at === 'string' ? row.paid_at : undefined,
  }
}

export class D1SaasRepository implements SaasRepository {
  private readonly db: D1LikeDatabase

  constructor(db: D1LikeDatabase) {
    this.db = db
  }

  async createUserWithBonus(input: {
    id: string
    email: string
    passwordHash: string
    bonusCredits: number
    createdAt: string
  }): Promise<UserRecord> {
    const email = input.email.trim().toLowerCase()
    const statements: D1LikePreparedStatement[] = [
      this.db
        .prepare(
          'INSERT INTO users (id, email, password_hash, entitlement_tier, credit_balance, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(input.id, email, input.passwordHash, 'free', input.bonusCredits, input.createdAt),
    ]
    if (input.bonusCredits > 0) {
      statements.push(
        this.db
          .prepare(
            'INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_id, channel, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(
            `led_bonus_${input.id}`,
            input.id,
            input.bonusCredits,
            input.bonusCredits,
            'signup_bonus',
            input.id,
            'system',
            input.createdAt,
          ),
      )
    }
    try {
      await this.db.batch(statements)
    } catch (error) {
      if (String(error).toLowerCase().includes('unique')) {
        throw new EmailAlreadyExistsError(email)
      }
      throw error
    }
    return {
      id: input.id,
      email,
      passwordHash: input.passwordHash,
      entitlementTier: 'free',
      creditBalance: input.bonusCredits,
      createdAt: input.createdAt,
    }
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.db
      .prepare('SELECT id, email, password_hash, entitlement_tier, credit_balance, created_at FROM users WHERE email = ?')
      .bind(email.trim().toLowerCase())
      .first<Record<string, unknown>>()
    return mapUserRow(row)
  }

  async getUserById(id: string): Promise<UserRecord | null> {
    const row = await this.db
      .prepare('SELECT id, email, password_hash, entitlement_tier, credit_balance, created_at FROM users WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>()
    return mapUserRow(row)
  }

  async createSession(session: SessionRecord): Promise<void> {
    await this.db
      .prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .bind(session.tokenHash, session.userId, session.expiresAt, session.createdAt)
      .run()
  }

  async getSessionUser(tokenHash: string, nowIso = new Date().toISOString()): Promise<UserRecord | null> {
    const row = await this.db
      .prepare(
        'SELECT u.id, u.email, u.password_hash, u.entitlement_tier, u.credit_balance, u.created_at, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
      )
      .bind(tokenHash)
      .first<Record<string, unknown>>()
    if (!row) return null
    if (String(row.expires_at) <= nowIso) {
      await this.deleteSession(tokenHash)
      return null
    }
    return mapUserRow(row)
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run()
  }

  async applyCreditDelta(input: {
    id: string
    userId: string
    delta: number
    reason: string
    referenceId: string
    channel: string
    createdAt: string
  }): Promise<{ applied: boolean; duplicate: boolean; balanceAfter: number }> {
    const existing = await this.db
      .prepare('SELECT id, balance_after FROM credit_ledger WHERE user_id = ? AND reason = ? AND reference_id = ?')
      .bind(input.userId, input.reason, input.referenceId)
      .first<Record<string, unknown>>()
    if (existing) {
      return { applied: false, duplicate: true, balanceAfter: Number(existing.balance_after) }
    }
    const user = await this.getUserById(input.userId)
    if (!user) throw new Error(`User not found: ${input.userId}`)
    const nextBalance = user.creditBalance + input.delta
    if (nextBalance < 0) {
      throw new InsufficientCreditsError(Math.abs(input.delta), user.creditBalance)
    }

    await this.db.batch([
      this.db
        .prepare('UPDATE users SET credit_balance = ? WHERE id = ? AND credit_balance + ? >= 0')
        .bind(nextBalance, input.userId, input.delta),
      this.db
        .prepare(
          'INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_id, channel, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          input.id,
          input.userId,
          input.delta,
          nextBalance,
          input.reason,
          input.referenceId,
          input.channel,
          input.createdAt,
        ),
    ])

    return { applied: true, duplicate: false, balanceAfter: nextBalance }
  }

  async listLedger(userId: string, limit = 25): Promise<CreditLedgerEntry[]> {
    const res = await this.db
      .prepare(
        'SELECT id, user_id, delta, balance_after, reason, reference_id, channel, created_at FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
      )
      .bind(userId, limit)
      .all<Record<string, unknown>>()
    return res.results.map(mapLedgerRow)
  }

  async createJobAndSpendCredits(input: {
    job: AsyncJobRecord
    ledgerEntryId: string
  }): Promise<{ job: AsyncJobRecord; user: UserRecord }> {
    const user = await this.getUserById(input.job.userId)
    if (!user) throw new Error(`User not found: ${input.job.userId}`)
    const nextBalance = user.creditBalance - input.job.creditCost
    if (nextBalance < 0) {
      throw new InsufficientCreditsError(input.job.creditCost, user.creditBalance)
    }
    const statements: D1LikePreparedStatement[] = [
      this.db
        .prepare('UPDATE users SET credit_balance = ? WHERE id = ? AND credit_balance >= ?')
        .bind(nextBalance, user.id, input.job.creditCost),
      this.db
        .prepare(
          'INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_id, channel, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          input.ledgerEntryId,
          user.id,
          -input.job.creditCost,
          nextBalance,
          'job_run',
          input.job.id,
          'workspace',
          input.job.createdAt,
        ),
      this.db
        .prepare(
          'INSERT INTO async_jobs (id, user_id, job_type, title, input_summary, status, result_json, credit_cost, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          input.job.id,
          input.job.userId,
          input.job.jobType,
          input.job.title,
          input.job.inputSummary,
          input.job.status,
          input.job.resultJson,
          input.job.creditCost,
          input.job.createdAt,
          input.job.updatedAt,
        ),
    ]
    await this.db.batch(statements)
    return { job: input.job, user: { ...user, creditBalance: nextBalance } }
  }

  async listUserJobs(userId: string, limit = 20): Promise<AsyncJobRecord[]> {
    const res = await this.db
      .prepare(
        'SELECT id, user_id, job_type, title, input_summary, status, result_json, credit_cost, created_at, updated_at FROM async_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
      )
      .bind(userId, limit)
      .all<Record<string, unknown>>()
    return res.results.map(mapJobRow)
  }

  async getUserJob(userId: string, jobId: string): Promise<AsyncJobRecord | null> {
    const row = await this.db
      .prepare(
        'SELECT id, user_id, job_type, title, input_summary, status, result_json, credit_cost, created_at, updated_at FROM async_jobs WHERE id = ? AND user_id = ?',
      )
      .bind(jobId, userId)
      .first<Record<string, unknown>>()
    return row ? mapJobRow(row) : null
  }

  async fulfillPaidOrder(input: {
    order: PaymentOrderRecord
    userId: string
    creditsToGrant: number
    entitlementTier: string
    ledgerEntryId: string
    createdAt: string
  }): Promise<{ credited: boolean; user: UserRecord | null }> {
    const user = await this.getUserById(input.userId)
    if (!user) return { credited: false, user: null }
    const existing = await this.db
      .prepare('SELECT id FROM credit_ledger WHERE user_id = ? AND reason = ? AND reference_id = ?')
      .bind(user.id, 'payment_topup', input.order.id)
      .first<Record<string, unknown>>()
    if (existing) {
      return { credited: false, user }
    }
    const nextBalance = user.creditBalance + input.creditsToGrant
    const nextTier = user.entitlementTier === 'free' ? input.entitlementTier : user.entitlementTier
    await this.db.batch([
      this.db
        .prepare('UPDATE users SET credit_balance = ?, entitlement_tier = ? WHERE id = ?')
        .bind(nextBalance, nextTier, user.id),
      this.db
        .prepare(
          'INSERT INTO credit_ledger (id, user_id, delta, balance_after, reason, reference_id, channel, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          input.ledgerEntryId,
          user.id,
          input.creditsToGrant,
          nextBalance,
          'payment_topup',
          input.order.id,
          input.order.channel,
          input.createdAt,
        ),
    ])
    return { credited: true, user: { ...user, creditBalance: nextBalance, entitlementTier: nextTier } }
  }

  async createOrder(order: PaymentOrderRecord): Promise<void> {
    await this.db
      .prepare(
        'INSERT INTO payment_orders (id, provider, channel, environment, plan_id, amount_cents, currency, status, session_id, metadata_json, created_at, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        order.id,
        order.provider,
        order.channel,
        order.environment,
        order.planId,
        order.amountCents,
        order.currency,
        order.status,
        order.sessionId ?? null,
        order.metadata ? JSON.stringify(order.metadata) : null,
        order.createdAt,
        order.paidAt ?? null,
      )
      .run()
  }

  async getOrderById(id: string): Promise<PaymentOrderRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM payment_orders WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>()
    return mapOrderRow(row)
  }

  async recordWebhookEvent(
    event: WebhookEventRecord,
    markOrderPaid: boolean,
  ): Promise<{ duplicate: boolean }> {
    const existing = await this.db
      .prepare(
        'SELECT id FROM webhook_events WHERE provider = ? AND store_id = ? AND environment = ? AND event_type = ? AND event_id = ?',
      )
      .bind(event.provider, event.storeId, event.environment, event.eventType, event.eventId)
      .first<Record<string, unknown>>()
    if (existing) return { duplicate: true }
    const statements: D1LikePreparedStatement[] = [
      this.db
        .prepare(
          'INSERT INTO webhook_events (id, provider, store_id, environment, event_type, event_id, order_id, payload_json, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          `wh_${event.eventId}`,
          event.provider,
          event.storeId,
          event.environment,
          event.eventType,
          event.eventId,
          event.orderId ?? null,
          event.payloadJson,
          event.receivedAt,
        ),
    ]
    if (markOrderPaid && event.orderId) {
      statements.push(
        this.db
          .prepare('UPDATE payment_orders SET status = ?, paid_at = ? WHERE id = ? AND status != ?')
          .bind('paid', event.receivedAt, event.orderId, 'paid'),
      )
    }
    await this.db.batch(statements)
    return { duplicate: false }
  }

  async listOrders(): Promise<PaymentOrderRecord[]> {
    const res = await this.db
      .prepare('SELECT * FROM payment_orders ORDER BY created_at DESC')
      .all<Record<string, unknown>>()
    return res.results.map((r) => mapOrderRow(r)!).filter(Boolean)
  }
}
