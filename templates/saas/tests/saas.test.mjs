import assert from 'node:assert/strict'
import { createHmac, createSign, generateKeyPairSync, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { SAAS_MESSAGES } from '../src/lib/messages.ts'
import { hashPassword, verifyPassword } from '../src/lib/saas/auth.ts'
import { D1SaasRepository, MemorySaasRepository } from '../src/lib/saas/store.ts'
import { buildAllSaasPages } from '../src/render/static-pages.ts'
import { handleSaasApiRequest } from '../src/server/saas-router.ts'

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})
const dodoRawSecret = Buffer.from(`saas-test-dodo-${randomUUID()}`).toString('base64')

function makeSimulation() {
  return {
    storeId: 'STO_test_saas',
    waffoPublicKey: publicKey,
    dodoWebhookSecret: ['whsec', dodoRawSecret].join('_'),
    signWaffoEvent: (rawBody) => {
      const ts = Date.now()
      const signer = createSign('RSA-SHA256')
      signer.update(`${ts}.${rawBody}`)
      signer.end()
      return `t=${ts},v1=${signer.sign(privateKey, 'base64')}`
    },
    signDodoEvent: ({ webhookId, timestampSec, rawBody }) => {
      const sig = createHmac('sha256', Buffer.from(dodoRawSecret, 'base64'))
        .update(`${webhookId}.${timestampSec}.${rawBody}`, 'utf8')
        .digest('base64')
      return `v1,${sig}`
    },
  }
}

function extractSessionCookie(res) {
  const raw = res.headers.get('set-cookie') ?? ''
  return raw.split(';')[0]
}

test('PBKDF2-SHA256 password hashing verifies matches and rejects wrong passwords', async () => {
  const hash = await hashPassword('CorrectHorse99!')
  assert.match(hash, /^pbkdf2_sha256\$100000\$/)
  assert.equal(await verifyPassword('CorrectHorse99!', hash), true)
  assert.equal(await verifyPassword('WrongPassword!', hash), false)
})

test('SaaS full flow: signup bonus, login/logout, job spend, 402 guard, IDOR isolation, and idempotent payment webhook', async () => {
  const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))
  const previewSite = {
    ...site,
    environment: 'preview',
    saas: { ...site.saas, signupBonusCredits: 2, jobCreditCost: 1 },
  }
  const repo = new MemorySaasRepository()
  const simulation = makeSimulation()
  const origin = 'http://127.0.0.1:4190'
  const callApi = (path, init = {}) =>
    handleSaasApiRequest(new Request(`${origin}${path}`, init), {
      site: previewSite,
      repo,
      storageMode: 'memory',
      allowedOrigins: new Set([origin]),
      defaultOrigin: origin,
      providerEnv: 'test',
      simulation,
    })

  // Unauthenticated /me -> 401
  assert.equal((await callApi('/api/auth/me')).status, 401)

  // Signup user A (bonus = 2 credits)
  const signupA = await callApi('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alice@test.local', password: 'password123' }),
  })
  assert.equal(signupA.status, 201)
  const cookieA = extractSessionCookie(signupA)
  assert.ok(cookieA.startsWith('xy_session='))
  const userAData = await signupA.json()
  assert.equal(userAData.user.creditBalance, 2)
  assert.equal('passwordHash' in userAData.user, false)

  // Duplicate email -> 409
  const dupRes = await callApi('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ALICE@test.local', password: 'password123' }),
  })
  assert.equal(dupRes.status, 409)

  // Wrong password -> 401
  const badLogin = await callApi('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alice@test.local', password: 'wrongpassword' }),
  })
  assert.equal(badLogin.status, 401)

  // Run 2 jobs (balance 2 -> 1 -> 0)
  const job1Res = await callApi('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ title: 'First', inputText: 'Audience: devs. Problem: billing. Price: $9. Metric: conversion.' }),
  })
  assert.equal(job1Res.status, 201)
  const job1 = await job1Res.json()
  assert.equal(job1.user.creditBalance, 1)

  const job2Res = await callApi('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ title: 'Second', inputText: 'Short brief.' }),
  })
  assert.equal(job2Res.status, 201)
  assert.equal((await job2Res.json()).user.creditBalance, 0)

  // 3rd job with 0 balance -> 402
  const job3Res = await callApi('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ title: 'Blocked', inputText: 'No credits left.' }),
  })
  assert.equal(job3Res.status, 402)

  // Signup user B and verify IDOR protection on Alice's job
  const signupB = await callApi('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bob@test.local', password: 'password456' }),
  })
  assert.equal(signupB.status, 201)
  const cookieB = extractSessionCookie(signupB)
  const idorRes = await callApi(`/api/jobs/${job1.job.id}`, {
    headers: { Cookie: cookieB },
  })
  assert.equal(idorRes.status, 404)

  // Alice creates simulated checkout and fulfills via signed webhook
  const firstPlan = previewSite.payments.plans[0]
  const checkoutRes = await callApi('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ planId: firstPlan.id }),
  })
  assert.equal(checkoutRes.status, 200)
  const checkout = await checkoutRes.json()
  assert.equal(checkout.channel, 'simulation')

  const fulfill1 = await callApi('/api/dev/simulate-payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ orderId: checkout.orderId }),
  })
  assert.equal(fulfill1.status, 200)
  const fulfilled = await fulfill1.json()
  const expectedCredits = firstPlan.credits ?? 50
  assert.equal(fulfilled.user.creditBalance, expectedCredits)
  assert.equal(fulfilled.user.entitlementTier, firstPlan.entitlementTier ?? 'pro')

  // Direct idempotency check: re-fulfilling the same order never double-credits
  const replayDirect = await repo.fulfillPaidOrder({
    order: (await repo.getOrderById(checkout.orderId)),
    userId: userAData.user.id,
    creditsToGrant: expectedCredits,
    entitlementTier: 'pro',
    ledgerEntryId: `led_pay_${checkout.orderId}`,
    createdAt: new Date().toISOString(),
  })
  assert.equal(replayDirect.credited, false)
  assert.equal(replayDirect.user.creditBalance, expectedCredits)

  // Production blocks /api/dev/simulate-payment with 404
  const prodSim = await handleSaasApiRequest(
    new Request(`${origin}/api/dev/simulate-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ orderId: checkout.orderId }),
    }),
    {
      site: { ...previewSite, environment: 'production' },
      repo,
      storageMode: 'memory',
      allowedOrigins: new Set([origin]),
      defaultOrigin: origin,
      simulation,
    },
  )
  assert.equal(prodSim.status, 404)

  // Logout clears session cookie and revokes access
  const logoutRes = await callApi('/api/auth/logout', {
    method: 'POST',
    headers: { Cookie: cookieA },
  })
  assert.equal(logoutRes.status, 200)
  assert.match(logoutRes.headers.get('set-cookie') ?? '', /Max-Age=0/)
  assert.equal((await callApi('/api/auth/me', { headers: { Cookie: cookieA } })).status, 401)
})

test('D1SaasRepository uses atomic db.batch([...]) statements for multi-step writes', async () => {
  const batchCalls = []
  const mockDb = {
    prepare(sql) {
      return {
        sql,
        args: [],
        bind(...values) {
          this.args = values
          return this
        },
        async first() {
          return null
        },
        async all() {
          return { results: [] }
        },
        async run() {
          return { success: true, meta: { changes: 1 } }
        },
      }
    },
    async batch(statements) {
      batchCalls.push(statements.map((s) => s.sql))
      return []
    },
  }
  const d1Repo = new D1SaasRepository(mockDb)
  await d1Repo.createUserWithBonus({
    id: 'usr_d1_1',
    email: 'd1@test.local',
    passwordHash: 'hash',
    bonusCredits: 5,
    createdAt: new Date().toISOString(),
  })
  assert.equal(batchCalls.length, 1)
  assert.equal(batchCalls[0].length, 2)
  assert.match(batchCalls[0][0], /INSERT INTO users/)
  assert.match(batchCalls[0][1], /INSERT INTO credit_ledger/)
})

test('static SaaS marketing pages emit 0 JS while /login/ and /app/ stay noindex and excluded from sitemap', () => {
  const site = JSON.parse(readFileSync(resolve('site.config.json'), 'utf8'))
  const liveSite = {
    ...site,
    environment: 'production',
    noindex: false,
    allowIndexingInProduction: true,
    site: { ...site.site, url: 'https://specvault.app' },
  }
  const built = buildAllSaasPages(liveSite, 'live', {
    cssHref: '/assets/app.css',
    appScript: '/assets/app.js',
  })
  const byRoute = new Map(built.pages.map((p) => [p.route, p.html]))
  for (const pub of ['/', '/pricing/', '/privacy/', '/terms/']) {
    assert.doesNotMatch(byRoute.get(pub), /<script type="module"/, `${pub} must ship 0 JS`)
    assert.match(byRoute.get(pub), /content="index, follow"/)
  }
  for (const priv of ['/login/', '/app/']) {
    assert.match(byRoute.get(priv), /content="noindex, nofollow"/)
    assert.match(byRoute.get(priv), /<script type="module" src="\/assets\/app\.js"/)
    assert.doesNotMatch(built.resources['sitemap.xml'], new RegExp(priv.replaceAll('/', '\\/')))
  }
  assert.match(built.resources['robots.txt'], /Disallow: \/api\//)
  assert.match(built.resources['robots.txt'], /Disallow: \/app\//)
  assert.match(built.resources['robots.txt'], /Disallow: \/login\//)
})

test('SAAS_MESSAGES keeps identical key parity across en, zh-CN, and ja', () => {
  const enKeys = Object.keys(SAAS_MESSAGES.en).sort()
  for (const locale of ['zh-CN', 'ja']) {
    assert.deepEqual(Object.keys(SAAS_MESSAGES[locale]).sort(), enKeys)
  }
})
