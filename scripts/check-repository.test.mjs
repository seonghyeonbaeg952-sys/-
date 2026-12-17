import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { inspectIndex, riskyFileName } from './check-repository.mjs'

test('browser artifacts, auth state and private env files stay out of Git', () => {
  for (const file of ['.env', '.env.production', 'a/.env.local', 'user-data-dir/test',
    'output/archive-motion/profile-qa/Default/Preferences', 'work\\Default\\Network\\Cookies',
    'Default/History', 'Default/Login Data', 'data/Local State', 'staging/storageState.json',
    '.auth/state.json', 'test.har', 'private.pem', '.npmrc', 'credentials.p12']) {
    assert.ok(riskyFileName(file), file)
  }
  for (const file of ['.env.example', 'src/pages/admin/AdminHistoryPage.tsx', 'public/images/history.jpg']) {
    assert.ok(!riskyFileName(file), file)
  }
})

test('the check reads only staged files and reports paths without contents', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'smyc-check-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd, windowsHide: true })
  git('init', '-q')
  writeFileSync(join(cwd, '.gitignore'), '.env.*\n')
  writeFileSync(join(cwd, '.env.production'), 'private fixture')
  const path = '자료 1.txt'
  writeFileSync(join(cwd, path), 'sb_' + 'secret_' + 'x'.repeat(32))
  git('add', '-f', '--', path, '.env.production')
  writeFileSync(join(cwd, path), 'safe working copy')
  assert.deepEqual(inspectIndex(cwd).warnings.sort(), ['.env.production', path])
  git('add', '--', path)
  assert.deepEqual(inspectIndex(cwd).warnings, ['.env.production'])
})

const root = fileURLToPath(new URL('../', import.meta.url))
test('the Git index is free of blocked files and high-confidence key formats', { skip: !existsSync(join(root, '.git')) }, () => {
  assert.deepEqual(inspectIndex(root).warnings, [])
})
