import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  cacheDir: 'node_modules/.vite-brochure-content-test',
  logLevel: 'silent',
  server: { middlewareMode: true },
})
after(() => vite.close())

const { buildBrochurePreview } = await vite.ssrLoadModule(
  '/src/components/sample/home-v4/brochureContent.ts',
)

test('complete work titles retain order, repeats, punctuation and final entry', () => {
  const long = 'The Many Moods of Christmas'.repeat(6)
  const preview = buildBrochurePreview('', ['One', long, ' ', ' Mozart ', 'One', '끝'], true)
  assert.deepEqual(preview.program, ['One', long, 'Mozart', 'One', '끝'])
})

test('when works are pending, use a whole paragraph or a localized announcement', () => {
  assert.equal(buildBrochurePreview('첫 문장입니다.\n\n둘째 문장입니다.', [], false).note, '첫 문장입니다.')
  assert.match(buildBrochurePreview('긴 글'.repeat(150), [], false).note, /추후 안내/)
  assert.match(buildBrochurePreview('', [], true).note, /programme/i)
})
