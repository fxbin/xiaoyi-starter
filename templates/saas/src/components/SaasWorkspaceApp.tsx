import { useCallback, useEffect, useState } from 'react'
import { EmptyState } from './patterns/EmptyState.tsx'
import { Badge } from './ui/badge.tsx'
import { Button } from './ui/button.tsx'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card.tsx'
import { Input } from './ui/input.tsx'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table.tsx'
import { Textarea } from './ui/textarea.tsx'
import type { SiteConfig } from '../lib/site-config.ts'

interface PublicUser {
  id: string
  email: string
  entitlementTier: string
  creditBalance: number
  createdAt: string
}

interface LedgerRow {
  id: string
  delta: number
  balanceAfter: number
  reason: string
  referenceId: string
  channel: string
  createdAt: string
}

interface JobRow {
  id: string
  title: string
  inputSummary: string
  status: string
  resultJson: string
  creditCost: number
  createdAt: string
}

interface PlanInfo {
  id: string
  name: string
  description: string
  amountCents: number
  currency?: string
  billing: 'one_time' | 'subscription'
  credits?: number
}

interface MePayload {
  user: PublicUser
  ledger: LedgerRow[]
  jobs: JobRow[]
  plans: PlanInfo[]
  currency: string
  provider: string
  jobCreditCost: number
  simulationEnabled: boolean
}

interface ParsedBriefResult {
  wordCount: number
  readinessScore: number
  actionItems: string[]
  missingSignals: string[]
  summary: string
}

function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(cents / 100)
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`
  }
}

function parseJobResult(jsonStr: string): ParsedBriefResult | null {
  try {
    return JSON.parse(jsonStr) as ParsedBriefResult
  } catch {
    return null
  }
}

const SAMPLE_BRIEF = `Audience: Independent developers launching English SaaS utilities.
Problem: Shipping billing and credit accounting cleanly takes days of repetitive boilerplate.
Pricing: $9 one-time credit pack or $19 monthly subscription.
Outcome metric: Verified signup-to-job completion and webhook replay idempotency.
- Verify robots.txt blocks /app/ and /login/
- Run zero-network payment simulation before sandbox keys`

export function SaasWorkspaceApp({
  site,
  view,
}: {
  site: SiteConfig
  view: 'login' | 'app'
}) {
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<MePayload | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [jobTitle, setJobTitle] = useState('Q1 Launch Readiness Brief')
  const [jobText, setJobText] = useState(SAMPLE_BRIEF)
  const [jobBusy, setJobBusy] = useState(false)

  const [pendingOrder, setPendingOrder] = useState<{
    orderId: string
    planName: string
    channel: string
    credits?: number
  } | null>(null)
  const [billingBusy, setBillingBusy] = useState(false)

  const loadSession = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' })
      if (res.status === 401) {
        setSession(null)
      } else if (res.ok) {
        const data = (await res.json()) as MePayload
        setSession(data)
        if (view === 'login') {
          window.location.assign('/app/')
          return
        }
      }
    } catch {
      setErrorMessage('Unable to reach workspace API. Make sure pnpm dev:server is running.')
    } finally {
      setLoading(false)
    }
  }, [view])

  useEffect(() => {
    void loadSession()
  }, [loadSession])

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthError(null)
    setAuthBusy(true)
    try {
      const endpoint = authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login'
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, password }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) {
        setAuthError(data.error ?? 'Authentication failed.')
        return
      }
      window.location.assign('/app/')
    } catch {
      setAuthError('Network error while contacting authentication server.')
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleLogout() {
    setErrorMessage(null)
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
    setSession(null)
    window.location.assign('/login/')
  }

  async function handleRunJob(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setStatusMessage(null)
    setJobBusy(true)
    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ title: jobTitle, inputText: jobText }),
      })
      const data = (await res.json()) as {
        error?: string
        job?: JobRow
        user?: PublicUser
        ledger?: LedgerRow[]
      }
      if (!res.ok) {
        setErrorMessage(data.error ?? 'Failed to run workspace job.')
        return
      }
      setSession((prev) =>
        prev
          ? {
              ...prev,
              user: data.user ?? prev.user,
              ledger: data.ledger ?? prev.ledger,
              jobs: data.job ? [data.job, ...prev.jobs] : prev.jobs,
            }
          : prev,
      )
      setStatusMessage(`Brief audit completed. Remaining balance: ${data.user?.creditBalance ?? 0} credits.`)
    } catch {
      setErrorMessage('Network error while running job.')
    } finally {
      setJobBusy(false)
    }
  }

  async function handleCheckout(plan: PlanInfo) {
    setErrorMessage(null)
    setStatusMessage(null)
    setBillingBusy(true)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ planId: plan.id }),
      })
      const data = (await res.json()) as {
        error?: string
        orderId?: string
        channel?: string
        checkoutUrl?: string
      }
      if (!res.ok || !data.orderId) {
        setErrorMessage(data.error ?? 'Unable to create checkout session.')
        return
      }
      if (data.channel === 'simulation') {
        setPendingOrder({
          orderId: data.orderId,
          planName: plan.name,
          channel: data.channel,
          credits: plan.credits,
        })
        setStatusMessage(
          `Created simulated checkout order ${data.orderId.slice(0, 8)} (channel: simulation). Click "Complete simulated webhook" to fulfill it.`,
        )
      } else if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl)
      }
    } catch {
      setErrorMessage('Network error while creating checkout session.')
    } finally {
      setBillingBusy(false)
    }
  }

  async function handleCompleteSimulatedWebhook() {
    if (!pendingOrder) return
    setErrorMessage(null)
    setStatusMessage(null)
    setBillingBusy(true)
    try {
      const res = await fetch('/api/dev/simulate-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ orderId: pendingOrder.orderId }),
      })
      const data = (await res.json()) as {
        error?: string
        user?: PublicUser
        ledger?: LedgerRow[]
      }
      if (!res.ok) {
        setErrorMessage(data.error ?? 'Simulated webhook failed.')
        return
      }
      setSession((prev) =>
        prev
          ? {
              ...prev,
              user: data.user ?? prev.user,
              ledger: data.ledger ?? prev.ledger,
            }
          : prev,
      )
      setStatusMessage(
        `Signed simulation webhook verified. Plan "${pendingOrder.planName}" fulfilled — balance is now ${data.user?.creditBalance ?? 0} credits (${data.user?.entitlementTier ?? 'free'}).`,
      )
      setPendingOrder(null)
    } catch {
      setErrorMessage('Network error during simulated webhook delivery.')
    } finally {
      setBillingBusy(false)
    }
  }

  if (view === 'login') {
    return (
      <section className="auth-shell">
        <Card className="auth-card">
          <CardHeader>
            <div className="eyebrow">Authentication</div>
            <CardTitle>
              <h1 className="auth-title">{site.brand.name}</h1>
            </CardTitle>
            <CardDescription>
              Sign in or create an account to access your private workspace, credit ledger, and billing settings.
            </CardDescription>
          </CardHeader>
          <CardContent className="auth-card-body">
            <div className="mode-tabs" role="tablist" aria-label="Authentication mode">
              <Button
                type="button"
                variant={authMode === 'signup' ? 'default' : 'outline'}
                role="tab"
                aria-selected={authMode === 'signup'}
                onClick={() => {
                  setAuthMode('signup')
                  setAuthError(null)
                }}
              >
                Create account
              </Button>
              <Button
                type="button"
                variant={authMode === 'login' ? 'default' : 'outline'}
                role="tab"
                aria-selected={authMode === 'login'}
                onClick={() => {
                  setAuthMode('login')
                  setAuthError(null)
                }}
              >
                Sign in
              </Button>
            </div>

            {authError ? (
              <div className="feedback-banner feedback-error" role="alert">
                {authError}
              </div>
            ) : null}

            <form className="auth-form" onSubmit={handleAuthSubmit}>
              <div className="field-group">
                <label htmlFor="auth-email">Email</label>
                <Input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                />
              </div>
              <div className="field-group">
                <label htmlFor="auth-password">Password</label>
                <Input
                  id="auth-password"
                  type="password"
                  autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>
              <Button type="submit" disabled={authBusy}>
                {authBusy
                  ? 'Submitting...'
                  : authMode === 'signup'
                    ? 'Create account & open workspace'
                    : 'Sign in'}
              </Button>
            </form>
            <p className="muted-note">
              Passwords are hashed with salted PBKDF2-SHA256. Sessions use HttpOnly SameSite=Lax cookies.
            </p>
          </CardContent>
        </Card>
      </section>
    )
  }

  if (loading) {
    return (
      <Card>
        <CardContent>
          <p className="muted-note">Loading workspace session...</p>
        </CardContent>
      </Card>
    )
  }

  if (!session) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h1 className="saas-title">Sign in required</h1>
          </CardTitle>
          <CardDescription>
            Your workspace is private. Sign in or create an account to view credits, run jobs, and inspect your ledger.
          </CardDescription>
        </CardHeader>
        <CardContent className="hero-actions">
          <a className="btn btn-primary" href="/login/">
            Go to sign in
          </a>
          <a className="btn btn-secondary" href="/">
            Back to overview
          </a>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="workspace-stack">
      <section className="workspace-header-card">
        <div>
          <div className="eyebrow">Private account workspace</div>
          <h1 className="saas-title">{site.saas?.appTitle ?? `${site.brand.name} Workspace`}</h1>
          <p className="workspace-meta">
            Signed in as <strong>{session.user.email}</strong>
          </p>
        </div>
        <div className="workspace-stats">
          <div className="stat-pill">
            <span className="stat-label">Tier</span>
            <Badge variant={session.user.entitlementTier === 'free' ? 'secondary' : 'default'}>
              {session.user.entitlementTier}
            </Badge>
          </div>
          <div className="stat-pill">
            <span className="stat-label">Credits</span>
            <strong data-testid="credit-balance">{session.user.creditBalance}</strong>
          </div>
          <Button type="button" variant="outline" onClick={handleLogout}>
            Sign out
          </Button>
        </div>
      </section>

      {statusMessage ? (
        <div className="feedback-banner feedback-success" role="status">
          {statusMessage}
        </div>
      ) : null}
      {errorMessage ? (
        <div className="feedback-banner feedback-error" role="alert">
          {errorMessage}
        </div>
      ) : null}

      <div className="workspace-grid">
        <Card>
          <CardHeader>
            <CardTitle>Run Brief Audit Job</CardTitle>
            <CardDescription>
              Costs {session.jobCreditCost} credit(s) per run. Atomically deducts credits and saves an owner-scoped report.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="auth-form" onSubmit={handleRunJob}>
              <div className="field-group">
                <label htmlFor="job-title">Brief title</label>
                <Input
                  id="job-title"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Brief title"
                  maxLength={120}
                />
              </div>
              <div className="field-group">
                <label htmlFor="job-input">Brief content</label>
                <Textarea
                  id="job-input"
                  rows={6}
                  value={jobText}
                  onChange={(e) => setJobText(e.target.value)}
                  placeholder="Paste your product brief, audience, problem, pricing, and goal..."
                />
              </div>
              <div className="hero-actions">
                <Button type="submit" disabled={jobBusy}>
                  {jobBusy ? 'Running...' : `Run job (-${session.jobCreditCost} credit)`}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setJobTitle('Q1 Launch Readiness Brief')
                    setJobText(SAMPLE_BRIEF)
                  }}
                >
                  Load sample
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="card-head-row">
              <div>
                <CardTitle>Billing & Top-up</CardTitle>
                <CardDescription>
                  Provider: <strong>{session.provider}</strong>
                  {session.simulationEnabled ? ' · Local simulation active (zero charge)' : ''}
                </CardDescription>
              </div>
              <Badge variant="outline">
                {session.simulationEnabled ? 'simulation' : 'hosted'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="billing-stack">
            {pendingOrder ? (
              <div className="simulation-box">
                <p>
                  Pending order <code>{pendingOrder.orderId.slice(0, 8)}</code> for{' '}
                  <strong>{pendingOrder.planName}</strong> ({pendingOrder.channel}).
                </p>
                <Button
                  type="button"
                  disabled={billingBusy}
                  onClick={handleCompleteSimulatedWebhook}
                >
                  {billingBusy ? 'Verifying...' : 'Complete simulated webhook'}
                </Button>
              </div>
            ) : null}
            {session.plans.map((plan) => (
              <div key={plan.id} className="plan-row">
                <div>
                  <div className="plan-name">{plan.name}</div>
                  <div className="plan-meta">
                    {formatMoney(plan.amountCents, plan.currency ?? session.currency)} ·{' '}
                    {plan.billing === 'subscription' ? 'Monthly' : 'One-time'}
                    {plan.credits ? ` · +${plan.credits} credits` : ''}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={billingBusy}
                  onClick={() => void handleCheckout(plan)}
                >
                  {session.simulationEnabled ? 'Simulate checkout' : 'Buy credits'}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Jobs ({session.jobs.length})</CardTitle>
          <CardDescription>Owner-scoped reports created inside your workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          {session.jobs.length === 0 ? (
            <EmptyState
              title="No jobs run yet"
              description="Submit a brief above to deduct 1 credit and generate your first structured readiness report."
            />
          ) : (
            <div className="job-list">
              {session.jobs.map((job) => {
                const parsed = parseJobResult(job.resultJson)
                return (
                  <article key={job.id} className="job-item">
                    <div className="card-head-row">
                      <strong>{job.title}</strong>
                      <div className="job-badges">
                        <Badge variant="secondary">{job.status}</Badge>
                        {parsed ? <Badge variant="outline">Score {parsed.readinessScore}</Badge> : null}
                      </div>
                    </div>
                    <p className="muted-note">{parsed?.summary ?? job.inputSummary}</p>
                    {parsed && parsed.missingSignals.length > 0 ? (
                      <p className="job-warnings">Missing: {parsed.missingSignals.join(' · ')}</p>
                    ) : null}
                  </article>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Credit Ledger ({session.ledger.length})</CardTitle>
          <CardDescription>
            Idempotent append-only history separating system, workspace, simulation, sandbox, and live channels.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="table-scroll">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reason</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Delta</TableHead>
                  <TableHead>Balance</TableHead>
                  <TableHead>Reference</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {session.ledger.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.reason}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{row.channel}</Badge>
                    </TableCell>
                    <TableCell className={row.delta >= 0 ? 'delta-pos' : 'delta-neg'}>
                      {row.delta >= 0 ? `+${row.delta}` : String(row.delta)}
                    </TableCell>
                    <TableCell>{row.balanceAfter}</TableCell>
                    <TableCell className="mono-cell">{row.referenceId.slice(0, 14)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
