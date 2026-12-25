/**
 * Framework-agnostic Fetch / Cloudflare Workers API router for the SaaS template.
 * Handles:
 * - GET  /api/health
 * - POST /api/auth/signup | /api/auth/login | /api/auth/logout
 * - GET  /api/auth/me
 * - GET  /api/jobs | GET /api/jobs/:id | POST /api/jobs
 * - POST /api/checkout
 * - POST /api/webhooks/waffo | /api/webhooks/dodo
 * - POST /api/dev/simulate-payment (strictly disabled in production)
 */
import {
  handleCheckoutRequest,
  handleDodoWebhookRequest,
  handleWaffoWebhookRequest,
} from './payment-routes.ts'
import type { PaymentOrderRecord, PaymentPlanConfig, PaymentProvider } from '../lib/payments/types.ts'
import {
  buildClearSessionCookie,
  buildSessionCookie,
  DEFAULT_SESSION_TTL_SECONDS,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isHttpsRequest,
  parseCookies,
  SESSION_COOKIE_NAME,
  validateCredentials,
  verifyPassword,
} from '../lib/saas/auth.ts'
import { runBriefAuditJob } from '../lib/saas/brief-job.ts'
import {
  EmailAlreadyExistsError,
  InsufficientCreditsError,
  toPublicUser,
  type SaasRepository,
  type UserRecord,
} from '../lib/saas/store.ts'
import type { SiteConfig } from '../lib/site-config.ts'

export interface SaasSimulationConfig {
  storeId: string
  waffoPublicKey?: string
  dodoWebhookSecret?: string
  signWaffoEvent: (rawBody: string) => string
  signDodoEvent: (params: { webhookId: string; timestampSec: number; rawBody: string }) => string
}

export interface SaasRouterDeps {
  site: SiteConfig
  repo: SaasRepository
  storageMode: 'memory' | 'd1'
  allowedOrigins: ReadonlySet<string>
  defaultOrigin: string
  providerEnv?: 'test' | 'prod'
  waffoStoreId?: string
  waffoPublicKey?: string
  dodoStoreId?: string
  dodoWebhookSecret?: string
  productIds?: Record<string, string>
  createCheckoutSession?: (params: {
    orderId: string
    plan: PaymentPlanConfig
    productId: string
    currency: string
    successUrl: string
    metadata?: Record<string, string>
  }) => Promise<{ sessionId: string; checkoutUrl: string }>
  simulation?: SaasSimulationConfig | null
}

function getPlans(site: SiteConfig): PaymentPlanConfig[] {
  return site.payments?.plans ?? []
}

function getProvider(site: SiteConfig): PaymentProvider {
  return site.payments?.provider === 'dodo' ? 'dodo' : 'waffo'
}

function getCurrency(site: SiteConfig): string {
  return (site.payments?.currency ?? 'USD').toUpperCase()
}

function getSignupBonus(site: SiteConfig): number {
  return site.saas?.signupBonusCredits ?? 5
}

function getJobCreditCost(site: SiteConfig): number {
  return site.saas?.jobCreditCost ?? 1
}

function jsonWithCookie(body: unknown, status: number, cookie?: string): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return new Response(JSON.stringify(body), { status, headers })
}

async function getAuthenticatedUser(request: Request, repo: SaasRepository): Promise<UserRecord | null> {
  const cookies = parseCookies(request.headers.get('cookie'))
  const token = cookies[SESSION_COOKIE_NAME]
  if (!token) return null
  const tokenHash = await hashSessionToken(token)
  return repo.getSessionUser(tokenHash)
}

async function buildOnOrderPaid(repo: SaasRepository, site: SiteConfig) {
  const plans = getPlans(site)
  return async (order: PaymentOrderRecord) => {
    const userId = order.metadata?.userId?.trim()
    if (!userId) return
    const plan = plans.find((p) => p.id === order.planId)
    const creditsToGrant = plan?.credits ?? 50
    const entitlementTier = plan?.entitlementTier ?? 'pro'
    await repo.fulfillPaidOrder({
      order,
      userId,
      creditsToGrant,
      entitlementTier,
      ledgerEntryId: `led_pay_${order.id}`,
      createdAt: new Date().toISOString(),
    })
  }
}

export async function handleSaasApiRequest(
  request: Request,
  deps: SaasRouterDeps,
): Promise<Response> {
  const url = new URL(request.url)
  const pathname = url.pathname.replace(/\/+$/, '') || '/'
  const method = request.method.toUpperCase()
  const secure = isHttpsRequest(request)
  const provider = getProvider(deps.site)
  const plans = getPlans(deps.site)
  const currency = getCurrency(deps.site)
  const simulationEnabled =
    Boolean(deps.simulation) && deps.site.environment !== 'production'

  if (pathname === '/api/health' && method === 'GET') {
    return Response.json({
      ok: true,
      template: 'saas',
      storageMode: deps.storageMode,
      provider,
      environment: deps.site.environment,
      simulationEnabled,
    })
  }

  if (pathname === '/api/auth/signup' && method === 'POST') {
    let payload: { email?: unknown; password?: unknown }
    try {
      payload = (await request.json()) as { email?: unknown; password?: unknown }
    } catch {
      return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 })
    }
    const check = validateCredentials(payload.email, payload.password)
    if (!check.ok) {
      return Response.json({ error: check.error }, { status: 400 })
    }
    const nowIso = new Date().toISOString()
    const passwordHash = await hashPassword(check.password)
    let user: UserRecord
    try {
      user = await deps.repo.createUserWithBonus({
        id: `usr_${globalThis.crypto.randomUUID()}`,
        email: check.email,
        passwordHash,
        bonusCredits: getSignupBonus(deps.site),
        createdAt: nowIso,
      })
    } catch (error) {
      if (error instanceof EmailAlreadyExistsError) {
        return Response.json({ error: 'An account with this email already exists.' }, { status: 409 })
      }
      throw error
    }
    const rawToken = generateSessionToken()
    const tokenHash = await hashSessionToken(rawToken)
    const expiresAt = new Date(Date.now() + DEFAULT_SESSION_TTL_SECONDS * 1000).toISOString()
    await deps.repo.createSession({ tokenHash, userId: user.id, expiresAt, createdAt: nowIso })
    return jsonWithCookie(
      { ok: true, user: toPublicUser(user) },
      201,
      buildSessionCookie(rawToken, { secure }),
    )
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    let payload: { email?: unknown; password?: unknown }
    try {
      payload = (await request.json()) as { email?: unknown; password?: unknown }
    } catch {
      return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 })
    }
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
    const password = typeof payload.password === 'string' ? payload.password : ''
    if (!email || !password) {
      return Response.json({ error: 'Invalid email or password.' }, { status: 401 })
    }
    const user = await deps.repo.getUserByEmail(email)
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return Response.json({ error: 'Invalid email or password.' }, { status: 401 })
    }
    const rawToken = generateSessionToken()
    const tokenHash = await hashSessionToken(rawToken)
    const nowIso = new Date().toISOString()
    const expiresAt = new Date(Date.now() + DEFAULT_SESSION_TTL_SECONDS * 1000).toISOString()
    await deps.repo.createSession({ tokenHash, userId: user.id, expiresAt, createdAt: nowIso })
    return jsonWithCookie(
      { ok: true, user: toPublicUser(user) },
      200,
      buildSessionCookie(rawToken, { secure }),
    )
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const cookies = parseCookies(request.headers.get('cookie'))
    const token = cookies[SESSION_COOKIE_NAME]
    if (token) {
      await deps.repo.deleteSession(await hashSessionToken(token))
    }
    return jsonWithCookie({ ok: true }, 200, buildClearSessionCookie({ secure }))
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    const user = await getAuthenticatedUser(request, deps.repo)
    if (!user) {
      return Response.json({ error: 'Authentication required.' }, { status: 401 })
    }
    const [ledger, jobs] = await Promise.all([
      deps.repo.listLedger(user.id, 30),
      deps.repo.listUserJobs(user.id, 20),
    ])
    return Response.json({
      ok: true,
      user: toPublicUser(user),
      ledger,
      jobs,
      plans,
      currency,
      provider,
      jobCreditCost: getJobCreditCost(deps.site),
      simulationEnabled,
    })
  }

  if (pathname === '/api/jobs' && method === 'GET') {
    const user = await getAuthenticatedUser(request, deps.repo)
    if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
    const jobs = await deps.repo.listUserJobs(user.id, 25)
    return Response.json({ ok: true, jobs })
  }

  if (pathname.startsWith('/api/jobs/') && method === 'GET') {
    const user = await getAuthenticatedUser(request, deps.repo)
    if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
    const jobId = pathname.slice('/api/jobs/'.length).trim()
    if (!jobId) return Response.json({ error: 'Job not found.' }, { status: 404 })
    const job = await deps.repo.getUserJob(user.id, jobId)
    if (!job) return Response.json({ error: 'Job not found.' }, { status: 404 })
    return Response.json({ ok: true, job })
  }

  if (pathname === '/api/jobs' && method === 'POST') {
    const user = await getAuthenticatedUser(request, deps.repo)
    if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })
    let payload: { title?: unknown; inputText?: unknown }
    try {
      payload = (await request.json()) as { title?: unknown; inputText?: unknown }
    } catch {
      return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 })
    }
    const title = typeof payload.title === 'string' ? payload.title.trim().slice(0, 120) : ''
    const inputText = typeof payload.inputText === 'string' ? payload.inputText.trim() : ''
    if (!inputText) {
      return Response.json({ error: 'Enter brief text before running a job.' }, { status: 400 })
    }
    if (inputText.length > 20_000) {
      return Response.json({ error: 'Input text exceeds 20,000 characters.' }, { status: 400 })
    }

    const result = runBriefAuditJob(title || 'Workspace brief', inputText)
    const jobId = `job_${globalThis.crypto.randomUUID()}`
    const nowIso = new Date().toISOString()
    const creditCost = getJobCreditCost(deps.site)
    try {
      const saved = await deps.repo.createJobAndSpendCredits({
        job: {
          id: jobId,
          userId: user.id,
          jobType: 'brief_audit',
          title: result.title,
          inputSummary: inputText.slice(0, 140),
          status: 'completed',
          resultJson: JSON.stringify(result),
          creditCost,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        ledgerEntryId: `led_job_${jobId}`,
      })
      const ledger = await deps.repo.listLedger(user.id, 30)
      return Response.json(
        { ok: true, job: saved.job, user: toPublicUser(saved.user), ledger },
        { status: 201 },
      )
    } catch (error) {
      if (error instanceof InsufficientCreditsError) {
        return Response.json(
          { error: 'Not enough credits to run this job. Top up credits to continue.' },
          { status: 402 },
        )
      }
      throw error
    }
  }

  if (pathname === '/api/checkout' && method === 'POST') {
    const user = await getAuthenticatedUser(request, deps.repo)
    if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })

    const productIds =
      deps.productIds ??
      Object.fromEntries(plans.map((p) => [p.id, `PRO_sim_${p.id}`]))
    const isSimulation = simulationEnabled && !deps.createCheckoutSession
    if (!deps.createCheckoutSession && !simulationEnabled) {
      return Response.json(
        { error: 'Payment credentials are not configured in this environment.' },
        { status: 503 },
      )
    }

    return handleCheckoutRequest(request, {
      appEnv: deps.site.environment,
      provider,
      providerEnv: deps.providerEnv ?? (deps.site.environment === 'production' ? 'prod' : 'test'),
      allowedOrigins: deps.allowedOrigins,
      defaultOrigin: deps.defaultOrigin,
      currency,
      plans,
      productIds,
      store: deps.repo,
      metadata: { userId: user.id },
      isSimulation,
      createSession:
        deps.createCheckoutSession ??
        (async ({ orderId }) => ({
          sessionId: `CS_sim_${orderId.slice(0, 8)}`,
          checkoutUrl: `${deps.defaultOrigin}/app/?pendingOrder=${encodeURIComponent(orderId)}`,
        })),
    })
  }

  if (pathname === '/api/webhooks/waffo' && method === 'POST') {
    const expectedStoreId = deps.waffoStoreId ?? deps.simulation?.storeId
    if (!expectedStoreId) {
      return Response.json({ error: 'Waffo store ID not configured.' }, { status: 503 })
    }
    const onOrderPaid = await buildOnOrderPaid(deps.repo, deps.site)
    return handleWaffoWebhookRequest(request, {
      environment: deps.providerEnv ?? (deps.site.environment === 'production' ? 'prod' : 'test'),
      expectedStoreId,
      publicKey: deps.waffoPublicKey ?? deps.simulation?.waffoPublicKey,
      store: deps.repo,
      onOrderPaid,
    })
  }

  if (pathname === '/api/webhooks/dodo' && method === 'POST') {
    const webhookSecret = deps.dodoWebhookSecret ?? deps.simulation?.dodoWebhookSecret
    if (!webhookSecret) {
      return Response.json({ error: 'Dodo webhook secret not configured.' }, { status: 503 })
    }
    const onOrderPaid = await buildOnOrderPaid(deps.repo, deps.site)
    return handleDodoWebhookRequest(request, {
      environment: (deps.providerEnv ?? 'test') === 'prod' ? 'live' : 'test',
      storeId: deps.dodoStoreId ?? deps.simulation?.storeId ?? 'dodo_sim_001',
      webhookSecret,
      store: deps.repo,
      onOrderPaid,
    })
  }

  if (pathname === '/api/dev/simulate-payment' && method === 'POST') {
    if (!simulationEnabled || !deps.simulation) {
      return Response.json({ error: 'Not found' }, { status: 404 })
    }
    const user = await getAuthenticatedUser(request, deps.repo)
    if (!user) return Response.json({ error: 'Authentication required.' }, { status: 401 })

    let payload: { orderId?: unknown }
    try {
      payload = (await request.json()) as { orderId?: unknown }
    } catch {
      return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 })
    }
    const orderId = typeof payload.orderId === 'string' ? payload.orderId.trim() : ''
    const order = orderId ? await deps.repo.getOrderById(orderId) : null
    if (!order || order.metadata?.userId !== user.id) {
      return Response.json({ error: 'Order not found.' }, { status: 404 })
    }

    const onOrderPaid = await buildOnOrderPaid(deps.repo, deps.site)
    let webhookRes: Response
    if (order.provider === 'dodo') {
      const nowSec = Math.floor(Date.now() / 1000)
      const webhookId = `msg_sim_${globalThis.crypto.randomUUID()}`
      const rawBody = JSON.stringify({
        type: 'payment.succeeded',
        data: {
          currency: order.currency,
          total_amount: order.amountCents,
          metadata: { orderId: order.id, planId: order.planId, userId: user.id },
        },
      })
      const sig = deps.simulation.signDodoEvent({ webhookId, timestampSec: nowSec, rawBody })
      webhookRes = await handleDodoWebhookRequest(
        new Request(`${deps.defaultOrigin}/api/webhooks/dodo`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'webhook-id': webhookId,
            'webhook-timestamp': String(nowSec),
            'webhook-signature': sig,
          },
          body: rawBody,
        }),
        {
          environment: 'test',
          storeId: deps.simulation.storeId,
          webhookSecret: deps.simulation.dodoWebhookSecret ?? '',
          nowSeconds: nowSec,
          store: deps.repo,
          onOrderPaid,
        },
      )
    } else {
      const rawBody = JSON.stringify({
        eventId: `EVT_sim_${globalThis.crypto.randomUUID()}`,
        eventType: 'order.completed',
        mode: 'test',
        storeId: deps.simulation.storeId,
        timestamp: new Date().toISOString(),
        data: {
          orderMerchantExternalId: order.id,
          currency: order.currency,
          amount: (order.amountCents / 100).toFixed(2),
          chargedAmount: (order.amountCents / 100).toFixed(2),
          subtotal: (order.amountCents / 100).toFixed(2),
          orderMetadata: { orderId: order.id, planId: order.planId, userId: user.id },
        },
      })
      const sig = deps.simulation.signWaffoEvent(rawBody)
      webhookRes = await handleWaffoWebhookRequest(
        new Request(`${deps.defaultOrigin}/api/webhooks/waffo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Waffo-Signature': sig },
          body: rawBody,
        }),
        {
          environment: 'test',
          expectedStoreId: deps.simulation.storeId,
          publicKey: deps.simulation.waffoPublicKey,
          store: deps.repo,
          onOrderPaid,
        },
      )
    }

    if (!webhookRes.ok) {
      return webhookRes
    }
    const updatedUser = await deps.repo.getUserById(user.id)
    const ledger = await deps.repo.listLedger(user.id, 30)
    return Response.json({
      ok: true,
      orderId: order.id,
      channel: 'simulation',
      user: updatedUser ? toPublicUser(updatedUser) : toPublicUser(user),
      ledger,
    })
  }

  return Response.json({ error: 'API route not found.' }, { status: 404 })
}
