import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import config from '../../vercel.json' with { type: 'json' }

const root = fileURLToPath(new URL('../../', import.meta.url))
const policy = config.headers.find(rule => rule.source === '/(.*)').headers
  .find(header => header.key === 'Content-Security-Policy').value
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
