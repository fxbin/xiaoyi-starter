import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const ROOT = resolve(import.meta.dirname, '..', '..')
const VERIFY_LIVE_SCRIPT = join(ROOT, 'templates/shared/scripts/verify-live.mjs')
const SUBMIT_INDEXNOW_SCRIPT = join(ROOT, 'templates/shared/scripts/submit-indexnow.mjs')
const TEST_KEY = '0123456789abcdef0123456789abcdef'

async function withMockServer(handler, fn) {
  const server = createServer(handler)
  await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise))
  const addr = server.address()
  const baseUrl = `http://127.0.0.1:${addr.port}`
  try {
    await fn(baseUrl)
  } finally {
    await new Promise((resolvePromise) => server.close(resolvePromise))
  }
}

function makeSiteDir({ url = 'https://verify-test.tools', key = TEST_KEY } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'xiaoyi-live-test-'))
  mkdirSync(join(dir, 'public'), { recursive: true })
  writeFileSync(
    join(dir, 'site.config.json'),
    JSON.stringify({
      template: 'lite',
      environment: 'production',
      noindex: false,
      allowIndexingInProduction: true,
      brand: { name: 'VerifyTest', shortName: 'VT', tagline: 'Test', accentColor: '#171717', contactEmail: 'hi@verify-test.tools' },
      site: { url, defaultLocale: 'en', supportedLocales: ['en'] },
      theme: { preset: 'vercel', mode: 'light' },
      seo: { titleTemplate: '%s | VerifyTest', defaultDescription: 'Desc', ogImage: '/og-card.png', twitterCard: 'summary_large_image', aiCrawlers: 'allow', indexNow: { enabled: true } },
      privacy: { summary: 'Local', dataStaysLocal: true, analyticsNote: 'Off' },
      features: { login: false, payments: false, ai: false, ads: false, thirdPartyAnalytics: false },
    }),
    'utf8',
  )
  if (key) {
    writeFileSync(join(dir, 'public', `${key}.txt`), key, 'utf8')
  }
  return dir
}

test('verify-live.mjs passes healthy local mock endpoints and detects cf-ray', async () => {
  const siteDir = makeSiteDir()
  try {
    await withMockServer(
      (req, res) => {
        res.setHeader('cf-ray', 'mock-ray-123')
        if (req.url === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html' })
          res.end('<html><body>ok</body></html>')
        } else if (req.url === '/robots.txt') {
          res.writeHead(200, { 'Content-Type': 'text/plain' })
          res.end('User-agent: *\nAllow: /\nSitemap: https://verify-test.tools/sitemap.xml\n')
        } else if (req.url === '/sitemap.xml') {
          res.writeHead(200, { 'Content-Type': 'application/xml' })
          res.end('<urlset><url><loc>https://verify-test.tools/</loc></url></urlset>')
        } else if (req.url === `/${TEST_KEY}.txt`) {
          res.writeHead(200, { 'Content-Type': 'text/plain' })
          res.end(TEST_KEY)
        } else {
          res.writeHead(404)
          res.end('not found')
        }
      },
      async (baseUrl) => {
        const { stdout } = await execFileAsync(
          process.execPath,
          [VERIFY_LIVE_SCRIPT, '--allow-local-test', `--origin=${baseUrl}`, '--json'],
          { cwd: siteDir },
        )
        const report = JSON.parse(stdout)
        assert.equal(report.mode, 'live')
        assert.equal(report.cfDetected, true)
        assert.equal(report.results.length, 4)
        assert.ok(report.results.every((r) => r.ok === true))
      },
    )
  } finally {
    rmSync(siteDir, { recursive: true, force: true })
  }
})

test('verify-live.mjs fails loudly on noindex header, Disallow:/, and mismatched IndexNow key body', async () => {
  const siteDir = makeSiteDir()
  try {
    await withMockServer(
      (req, res) => {
        if (req.url === '/') {
          res.writeHead(200, { 'X-Robots-Tag': 'noindex, nofollow' })
          res.end('ok')
        } else if (req.url === '/robots.txt') {
          res.writeHead(200)
          res.end('User-agent: *\nDisallow: /\n')
        } else if (req.url === '/sitemap.xml') {
          res.writeHead(200)
          res.end('<urlset></urlset>')
        } else if (req.url === `/${TEST_KEY}.txt`) {
          res.writeHead(200)
          res.end('wrong-key-body')
        }
      },
      async (baseUrl) => {
        let exitCode = 0
        let stdout = ''
        try {
          await execFileAsync(
            process.execPath,
            [VERIFY_LIVE_SCRIPT, '--allow-local-test', `--origin=${baseUrl}`, '--json'],
            { cwd: siteDir },
          )
        } catch (err) {
          exitCode = err.code ?? 1
          stdout = err.stdout ?? ''
        }
        assert.equal(exitCode, 1)
        const report = JSON.parse(stdout)
        assert.equal(report.results.find((r) => r.id === 'home').ok, false)
        assert.equal(report.results.find((r) => r.id === 'robots').ok, false)
        assert.equal(report.results.find((r) => r.id === 'indexNowKey').ok, false)
      },
    )
  } finally {
    rmSync(siteDir, { recursive: true, force: true })
  }
})

test('submit-indexnow.mjs posts valid JSON payload to mock endpoint and warns non-blockingly on HTTP 500', async () => {
  const siteDir = makeSiteDir()
  let receivedBody = null
  let shouldFail = false

  try {
    await withMockServer(
      (req, res) => {
        if (req.method === 'GET' && req.url === `/${TEST_KEY}.txt`) {
          res.writeHead(200, { 'Content-Type': 'text/plain' })
          res.end(TEST_KEY)
          return
        }
        if (req.method === 'POST' && req.url === '/indexnow') {
          let raw = ''
          req.on('data', (chunk) => {
            raw += chunk
          })
          req.on('end', () => {
            receivedBody = JSON.parse(raw)
            if (shouldFail) {
              res.writeHead(500, { 'Content-Type': 'text/plain' })
              res.end('transient error')
            } else {
              res.writeHead(202, { 'Content-Type': 'text/plain' })
              res.end('Accepted')
            }
          })
          return
        }
        res.writeHead(404)
        res.end()
      },
      async (baseUrl) => {
        const { stdout } = await execFileAsync(
          process.execPath,
          [
            SUBMIT_INDEXNOW_SCRIPT,
            `--endpoint=${baseUrl}/indexnow`,
            `--key-location=${baseUrl}/${TEST_KEY}.txt`,
            '--urls=/,/about/',
          ],
          { cwd: siteDir },
        )
        const result = JSON.parse(stdout)
        assert.equal(result.dryRun, false)
        assert.equal(result.totalUrls, 2)
        assert.equal(result.batches[0].status, 202)
        assert.deepEqual(receivedBody, {
          host: 'verify-test.tools',
          key: TEST_KEY,
          keyLocation: `${baseUrl}/${TEST_KEY}.txt`,
          urlList: ['https://verify-test.tools/', 'https://verify-test.tools/about/'],
        })

        // Live 500 error must warn non-blockingly and exit 0
        shouldFail = true
        const warnRun = await execFileAsync(
          process.execPath,
          [
            SUBMIT_INDEXNOW_SCRIPT,
            `--endpoint=${baseUrl}/indexnow`,
            `--key-location=${baseUrl}/${TEST_KEY}.txt`,
            '--urls=/',
          ],
          { cwd: siteDir },
        )
        assert.match(warnRun.stderr, /WARNING: Submission failed \(non-blocking\)/i)
      },
    )
  } finally {
    rmSync(siteDir, { recursive: true, force: true })
  }
})
