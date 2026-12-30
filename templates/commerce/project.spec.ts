/**
 * [INPUT]: 隔离 D1、上游模拟收银台与验签流程。
 * [OUTPUT]: 验证匿名买断、恢复码格式、限流提示、失败后复查与补差。
 * [POS]: 固定虚构目录，不读取部署凭证。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { expect, test } from '@playwright/test'
import { getBaseUrl, isolateMockNetwork } from './helpers.ts'

test('anonymous project checkout, recovery and upgrade', async ({ context, page }) => {
  const base = getBaseUrl()
  await isolateMockNetwork(context, base)
  const url = base + '/api/commerce/project'
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByText('Create a project').click()
  const code = page.getByLabel('Recovery code')
  await expect(code).toHaveValue(/^[\da-f-]+\.[\da-f]{64}$/)
  const recovery = await code.inputValue()
  const restore = page.getByRole('button', { name: 'Check access' })
  await code.fill(recovery + '.extra')
  await restore.click()
  await expect(page.getByRole('status')).toContainText('complete recovery code')
  await expect(page.locator('#products button')).toHaveCount(0)
  await code.fill(recovery)
  await page.route('**/api/commerce/project/restore', route => route.fulfill({
    status: 429, headers: { 'Retry-After': '52' }, json: {},
  }), { times: 1 })
  await restore.click()
  await expect(page.getByRole('status')).toContainText('Try again in 52 seconds')
  await expect(page.locator('#products button')).toHaveCount(0)
  await expect(code).toHaveValue(recovery)
  await restore.click()
  await page.route('**/api/commerce/project/checkout', route => route.fulfill({status:503, json:{}}), {times:1})
  await page.getByRole('button', { name: /^basic / }).click()
  await expect(page.getByRole('status')).toContainText('Check access again')
  await expect(page.locator('#products button')).toHaveCount(0)
  await expect(code).toHaveValue(recovery)
  await restore.click()
  for (const sku of ['basic', 'upgrade.basic.pro']) {
    const button = page.getByRole('button', { name: new RegExp('^' + sku + ' ') })
    await expect(button).toContainText(sku === 'basic' ? '$5.00' : '$7.00')
    if (sku !== 'basic') await expect(page.getByRole('button', { name: /^pro / })).toHaveCount(0)
    await button.click()
    await page.getByRole('button', { name: 'Complete Payment' }).click()
    await page.waitForURL(url)
    await expect(code).toHaveValue('')
    await code.fill(recovery)
    await page.getByRole('button', { name: 'Check access' }).click()
    await expect(page.getByRole('status')).toContainText(sku === 'basic' ? 'basic' : 'pro')
  }
})
