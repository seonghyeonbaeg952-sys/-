import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

const source = await readFile(new URL('./auth.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})

function mockAuth(error = null) {
  const requests = []
  const auth = {
    async updateUser(values) {
      requests.push(values)
      return { data: { user: error ? null : { id: 'admin' } }, error }
    },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', outputText)(name => {
    assert.equal(name, './supabase')
    return { hasSupabaseConfig: true, supabase: { auth } }
  }, module, module.exports)
  return { requests, updatePassword: module.exports.updatePassword }
}

const currentPassword = ' old value '
const change = (password, confirmation = password) => ({ currentPassword, password, confirmation })

test('reject missing current password, reuse, mismatch and short Unicode passwords before contacting Auth', async () => {
  const { requests, updatePassword } = mockAuth()
  const long = '가'.repeat(15)
  for (const values of [
    { ...change(long), currentPassword: '' }, { ...change(long), currentPassword: long },
    change(long, long + ' '), change(' '.repeat(15)), change('🎶'.repeat(14)),
  ]) assert.ok((await updatePassword(values)).error)
  assert.deepEqual(requests, [])
})

test('pass the exact current and new password to updateUser once without confirming through sign-in', async () => {
  const { requests, updatePassword } = mockAuth()
  const password = '🎶'.repeat(13) + '가 '
  assert.equal((await updatePassword(change(password))).error, null)
  assert.deepEqual(requests, [{ current_password: currentPassword, password }])
})

test('display actionable auth failures without returning raw error data', async () => {
  for (const [code, message] of [
    ['invalid_credentials', /현재 비밀번호/], ['same_password', /다른 새 비밀번호/],
    ['weak_password', /긴 문구/], ['reauthentication_needed', /다시 로그인/],
    ['over_request_rate_limit', /잠시 후/], ['unknown', /변경하지 못했습니다/],
  ]) {
    const { updatePassword } = mockAuth({ code, message: 'private server detail' })
    const result = await updatePassword(change('가'.repeat(15)))
    assert.equal(result.data, null)
    assert.match(result.error, message)
    assert.doesNotMatch(result.error, /private server detail/)
  }
})
