import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('./noticeResources.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const {
  createNoticeAttachmentPath, getNoticeAttachmentName, getNoticeAttachmentPaths,
  getNoticeExternalUrl, getNoticeImageUrl, getNoticeAttachmentError, readNoticeAttachmentType,
  noticeAttachmentMaxBytes,
} = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('notice links accept absolute web addresses only and reject credentials or backslashes', () => {
  assert.equal(getNoticeExternalUrl(' https://example.com/recruitment?month=11#details '), 'https://example.com/recruitment?month=11#details')
  assert.equal(getNoticeExternalUrl('HTTP://example.com'), 'http://example.com/')
  for (const value of [null, '/notice', '//example.com', 'https:example.com', 'javascript:alert(1)', 'data:text/html,payload', ' https://user:password@example.com/', 'https://site.test\\x', 'https://site.test/bad url', 'https://site.test/' + 'x'.repeat(2080)]) {
    assert.equal(getNoticeExternalUrl(value), null, String(value))
  }
})

test('attachment paths retain readable Korean filenames without storing unsafe key characters', () => {
  const path = createNoticeAttachmentPath('입단 신청 안내 (공개).PDF')
  assert.match(path, /^[a-f0-9-]{36}\/[A-Za-z0-9_-]+\.pdf$/)
  assert.equal(getNoticeAttachmentName(path), '입단 신청 안내 (공개).pdf')
  assert.equal(getNoticeAttachmentName(createNoticeAttachmentPath('a/..\\b.png')), 'a-..-b.png')
  assert.deepEqual(getNoticeAttachmentPaths([path, path, '../file.pdf', 'javascript:bogus', null]), [path])
  assert.deepEqual(getNoticeAttachmentPaths(Array.from({ length: 6 }, (_, index) => createNoticeAttachmentPath(`첨부${index}.pdf`))).length, 5)
})

test('links and images reject controls before trimming and after URL decoding', () => {
  for (const value of ['\thttps://example.org/', 'https://example.org/\n', 'https://example.org/\u007f',
    'https://example.org/\u0080', 'https://example.org/%0A', 'https://example.org/%00', 'https://example.org/\u202e',
    'https://example.org/%E2%80%AE', 'https:///example.org', 'https://example.org/%', 'blob:old']) {
    assert.equal(getNoticeExternalUrl(value), null)
    assert.equal(getNoticeImageUrl(value), null)
  }
  assert.equal(getNoticeImageUrl(' HTTP://EXAMPLE.ORG/logo.png '), 'http://example.org/logo.png')
  assert.equal(getNoticeImageUrl('/images/공연/포스터%201.jpg?v=3'), '/images/공연/포스터%201.jpg?v=3')
  for (const value of ['/images/', '/images//a', '/images/../a', '/images/%2E%2e/a', '/images/a%5Cb', '/images/x%0D.jpg', '/images/x\u007f.jpg', '/other/logo.jpg']) {
    assert.equal(getNoticeImageUrl(value), null)
  }
})

test('attachment validation checks the document signature and upload limit', async () => {
  assert.equal(await readNoticeAttachmentType(new File(['%PDF-1.4'], '공지.pdf')), 'application/pdf')
  assert.equal(await readNoticeAttachmentType(new File(['<html>'], '악성.pdf', { type: 'application/pdf' })), null)
  assert.equal(await readNoticeAttachmentType(new File([new Uint8Array([80, 75, 3, 4])], '안내.hwpx')), 'application/hwp+zip')
  assert.match(getNoticeAttachmentError(new File(['text'], 'sample.html')), /파일만 첨부/)
  assert.match(getNoticeAttachmentError(new File([], 'empty.pdf')), /빈 파일/)
  assert.match(getNoticeAttachmentError(new File([new Uint8Array(noticeAttachmentMaxBytes + 1)], 'large.pdf')), /5MB/)
})
