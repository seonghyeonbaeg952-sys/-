import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('./publicShare.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { publicShareUrl } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
const origin = 'https://choir.example'
const page = origin + '/concerts?q=private&preview=1#concert-discovery'

test('copy only the public detail and explicit language, even from a filtered list', () => {
  for (const type of ['concerts', 'notices']) {
    const target = { type, id: 'abc-123' }
    assert.equal(publicShareUrl(target, page, false), origin + '/' + type + '/abc-123')
    assert.equal(publicShareUrl(target, page, true), origin + '/' + type + '/abc-123?lang=en')
  }
})

test('photo, poster and video links reopen the selected record, never a list position', () => {
  for (const tab of ['photos', 'posters', 'videos']) {
    const url = new URL(publicShareUrl({ type: 'gallery', tab, id: 'media/3 & 4' }, page, true))
    assert.equal(url.pathname, '/gallery')
    assert.deepEqual(Object.fromEntries(url.searchParams), { tab, media: 'media/3 & 4', lang: 'en' })
  }
})

test('invalid ids cannot navigate away from the public route', () => {
  const regular = { type: 'notices', id: 'abc' }
  for (const id of ['', '  ', '.', '..']) assert.throws(() => publicShareUrl({ ...regular, id }, origin, false))
  const tricky = { ...regular, id: '//example.invalid/path?q=1#notice' }
  const url = new URL(publicShareUrl(tricky, page, false))
  assert.equal(url.origin, origin)
  assert.equal(decodeURIComponent(url.pathname), '/notices/' + tricky.id)
  assert.equal(url.search + url.hash, '')
  assert.throws(() => publicShareUrl(regular, 'data:text/plain,original', false))
})
