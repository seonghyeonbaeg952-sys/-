import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

const browserModule = process.env.SMYC_PLAYWRIGHT_MODULE

test('the initial public document only shows its text fallback when the app cannot start', {
  skip: !browserModule,
}, async t => {
  const { chromium } = await import(browserModule)
  const server = await createServer({ logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } })
  t.after(() => server.close())
  await server.listen()
  const url = server.resolvedUrls.local[0]
  const browser = await chromium.launch({ executablePath: process.env.SMYC_PLAYWRIGHT_EXECUTABLE })
  t.after(() => browser.close())

  for (const scenario of ['slow', 'failed', 'disabled']) {
    await t.test(scenario, async () => {
      const page = await browser.newPage({
        javaScriptEnabled: scenario !== 'disabled',
        reducedMotion: 'reduce',
        viewport: { width: 390, height: 844 },
      })
      const entry = Promise.withResolvers()
      await page.route(request => request.origin !== new URL(url).origin, route => route.abort())
      await page.route('**/src/main.tsx', async route => {
        if (scenario === 'failed') return route.abort()
        await entry.promise
        return route.continue()
      })
      try {
        await page.goto(url, { waitUntil: scenario === 'slow' ? 'commit' : 'load' })
        const intro = page.locator('.public-intro')
        const loader = page.locator('.public-boot')
        if (scenario === 'slow') {
          // Wait for render-blocking CSS, but keep the app entry paused until the first paint.
          await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0,
            undefined, { timeout: 10000 })
          assert.equal(await loader.isVisible(), true)
          assert.equal(await intro.isVisible(), false)
          assert.equal(await loader.innerText(), 'SMYC')
          assert.equal(await loader.locator('.route-loading-screen__spinner')
            .evaluate(el => getComputedStyle(el).animationName), 'none')
          entry.resolve()
          await page.locator('.home-hero-copy').first().waitFor({ state: 'attached', timeout: 30000 })
          assert.equal(await loader.count(), 0)
          assert.equal(await intro.count(), 0)
        } else {
          await intro.waitFor({ state: 'visible', timeout: 8000 })
          assert.equal(await loader.isVisible(), false)
          assert.equal(await intro.locator('nav a').count(), 8)
        }
      } finally {
        entry.resolve()
        await page.close()
      }
    })
  }
})
