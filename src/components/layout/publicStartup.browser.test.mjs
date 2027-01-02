import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

const browserModule = process.env.SMYC_PLAYWRIGHT_MODULE

async function waitForAttempt(promise) {
  let timer
  try {
    await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Expected module request did not arrive')), 20000)
    })])
  } finally {
    clearTimeout(timer)
  }
}

test('the initial document reserves its text fallback for visitors without scripting', {
  skip: !browserModule,
}, async t => {
  const { chromium } = await import(browserModule)
  const server = await createServer({ logLevel: 'silent', server: { host: '127.0.0.1', port: 0 } })
  t.after(() => server.close())
  await server.listen()
  const url = server.resolvedUrls.local[0]
  const browser = await chromium.launch({ executablePath: process.env.SMYC_PLAYWRIGHT_EXECUTABLE })
  t.after(() => browser.close())

  for (const scenario of ['slow', 'timeout', 'failed', 'disabled']) {
    await t.test(scenario, async () => {
      const page = await browser.newPage({
        javaScriptEnabled: scenario !== 'disabled',
        reducedMotion: 'reduce',
        viewport: { width: 390, height: 844 },
      })
      const entry = Promise.withResolvers()
      const requested = Promise.withResolvers()
      const retried = Promise.withResolvers()
      let documents = 0
      page.on('request', request => {
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++
      })
      if (scenario === 'timeout') await page.clock.install()
      await page.route(request => request.origin !== new URL(url).origin, route => route.abort())
      // Vite can append a cache-busting query after a local edit.
      await page.route(request => request.pathname === '/src/main.tsx', async route => {
        requested.resolve()
        if (documents === 2) retried.resolve()
        if (scenario === 'failed') return route.abort()
        await entry.promise
        return route.continue()
      })
      try {
        await page.goto(scenario === 'timeout' ? url + 'gallery' : url, { waitUntil: 'commit' })
        if (scenario !== 'disabled') await waitForAttempt(requested.promise)
        const intro = page.locator('.public-intro')
        const loader = page.locator('.public-boot')
        if (scenario === 'slow') {
          // Verify the initial paint with the entry paused and the spinner already styled.
          const spinner = loader.locator('.route-loading-screen__spinner')
          await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0,
            undefined, { timeout: 10000 })
          assert.equal(await spinner.isVisible(), true)
          assert.equal(await loader.isVisible(), true)
          assert.equal(await intro.isVisible(), false)
          assert.equal(await loader.innerText(), 'SMYC')
          assert.equal(await spinner.evaluate(el => getComputedStyle(el).animationName), 'none')
          entry.resolve()
          await page.locator('.home-hero-copy').first().waitFor({ state: 'attached', timeout: 30000 })
          assert.equal(await loader.count(), 0)
          assert.equal(await intro.count(), 0)
        } else if (scenario === 'disabled') {
          await intro.waitFor({ state: 'visible', timeout: 8000 })
          assert.equal(await loader.isVisible(), false)
          assert.equal(await intro.locator('nav a').count(), 8)
        } else {
          if (scenario === 'failed') await waitForAttempt(retried.promise)
          else {
            await loader.waitFor({ state: 'visible' })
            await page.clock.fastForward(8500)
            assert.equal(await intro.isVisible(), false)
            assert.equal(await loader.isVisible(), true)
            await page.clock.fastForward(7000)
          }
          await page.locator('.public-retry').waitFor({ state: 'visible' })
          assert.equal(await intro.count(), 0)
          assert.equal(documents, scenario === 'failed' ? 2 : 1)
          if (scenario === 'timeout') {
            entry.resolve()
            await page.locator('#main-content').waitFor({ state: 'attached' })
            assert.equal(await page.locator('.public-retry').count(), 0)
          }
        }
      } finally {
        entry.resolve()
        await page.close()
      }
    })
  }

  for (const scenario of ['entry', 'lazy', 'persistent', 'interacted', 'no-storage', 'admin']) {
    await t.test(`recovering a failed module · ${scenario}`, async () => {
      const page = await browser.newPage({ reducedMotion: 'reduce' })
      const path = scenario === 'admin' ? 'admin/login' : 'gallery?lang=en#photos'
      const lazy = ['lazy', 'persistent', 'interacted'].includes(scenario)
      const modulePath = lazy ? '/src/pages/public/GalleryPage.tsx' : '/src/main.tsx'
      const blocked = Promise.withResolvers()
      const resume = Promise.withResolvers()
      const retried = Promise.withResolvers()
      let documents = 0
      let repaired = false
      // Browsers may fetch a module twice within one document. Count actual
      // navigations and block all copies of the failed module until recovery.
      page.on('request', request => {
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++
      })
      if (scenario === 'no-storage') {
        await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', {
          get() { throw new DOMException('Storage blocked', 'SecurityError') },
        }))
      }
      await page.route(request => request.origin !== new URL(url).origin, route => route.abort())
      await page.route(request => request.pathname === modulePath, async route => {
        if (documents === 2) retried.resolve()
        if (repaired || (documents > 1 && scenario !== 'persistent')) return route.continue()
        if (scenario === 'interacted') {
          blocked.resolve()
          await resume.promise
        }
        return route.abort()
      })
      try {
        await page.goto(url + path, { waitUntil: 'commit' })
        if (scenario === 'interacted') {
          await waitForAttempt(blocked.promise)
          await page.keyboard.press('Tab')
          resume.resolve()
        }
        const retry = page.getByRole('button', { name: scenario === 'admin' ? '다시 불러오기' : 'Reload page' })
        if (scenario === 'entry' || scenario === 'lazy') {
          await page.locator('#main-content').waitFor({ state: 'attached' })
          assert.equal(documents, 2)
        } else {
          if (scenario === 'persistent') await waitForAttempt(retried.promise)
          await retry.waitFor({ state: 'visible' })
          assert.equal(documents, scenario === 'persistent' ? 2 : 1)
          assert.doesNotMatch(await page.locator('body').innerText(), /Failed to fetch|Unexpected Application Error|\/src\//)
          if (scenario === 'persistent') {
            repaired = true
            await retry.click()
            await page.locator('#main-content').waitFor({ state: 'attached' })
            assert.equal(documents, 3)
          }
        }
        assert.equal(page.url(), url + path)
      } finally {
        resume.resolve()
        await page.close()
      }
    })
  }
})
