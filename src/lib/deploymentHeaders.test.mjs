import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import config from '../../vercel.json' with { type: 'json' }

const root = fileURLToPath(new URL('../../', import.meta.url))
const headers = Object.fromEntries(config.headers.find(rule => rule.source === '/(.*)').headers
  .map(({ key, value }) => [key.toLowerCase(), value]))
const policy = headers['content-security-policy']
const directives = Object.fromEntries(policy.split(';').map(part => {
  const [directive, ...values] = part.trim().split(/\s+/)
  return [directive, values]
}))

test('deployment trusts only same-origin scripts and the exact static inline modules shipped with the site', () => {
  const hashes = new Set()
  for (const file of ['index.html', ...globSync('public/**/*.html', { cwd: root })]) {
    const html = readFileSync(join(root, file), 'utf8')
    for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/\btype=["']application\/ld\+json["']/i.test(attributes)) continue
      const src = attributes.match(/\bsrc=["']([^"']+)["']/i)?.[1]
      if (src) {
        assert.equal(new URL(src, 'https://site.test/').origin, 'https://site.test', file)
        continue
      }
      // HTML parsing normalizes CRLF before the browser checks each script's digest.
      const hash = createHash('sha256').update(body.replace(/\r\n?/g, '\n')).digest('base64')
      hashes.add(`'sha256-${hash}'`)
    }
  }
  assert.deepEqual(new Set(directives['script-src']), new Set(["'self'", ...hashes]))
  assert.equal(directives['script-src-elem'], undefined, 'Script elements inherit the checked script policy')
  assert.deepEqual(directives['script-src-attr'], ["'none'"])
  assert.deepEqual(directives['worker-src'], ["'self'"])
})

test('CMS style attributes, local font preloads and published font providers stay available', () => {
  assert.deepEqual(directives['style-src'], ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com'])
  assert.deepEqual(directives['font-src'], ["'self'", 'https://cdn.jsdelivr.net', 'https://fonts.gstatic.com'])
})

test('production requests default to blocked and programmatic connections only reach this site and its Supabase project', () => {
  assert.deepEqual(directives['default-src'], ["'none'"])
  assert.deepEqual(directives['connect-src'], ["'self'", 'https://bhawjbkyvnezqynprxfu.supabase.co'])
  assert.deepEqual(directives['manifest-src'], ["'self'"])
  assert.doesNotMatch(policy, /localhost|127\.0\.0\.1|ws:/)
})

test('CMS image and MP4 URLs, blob previews and bundled assets stay available only in their resource types', () => {
  assert.deepEqual(directives['img-src'], ["'self'", 'https:', 'blob:', 'data:'])
  assert.deepEqual(directives['media-src'], ["'self'", 'https:'])
  assert.deepEqual(Object.keys(directives).filter(key => directives[key].includes('https:')), ['img-src', 'media-src'])
})

test('external windows are isolated and unused device APIs are disabled', () => {
  assert.equal(headers['cross-origin-opener-policy'], 'same-origin')
  const permissions = headers['permissions-policy'].split(/,\s*/)
  for (const feature of ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'display-capture']) {
    assert.ok(permissions.includes(feature + '=()'), feature)
  }
})
