import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { createAdminSmsHandler, sendAdminSms } from '../../supabase/functions/admin-sms-notifications/dispatch.mjs'

const settings = { apiKey: 'test-key', apiSecret: 'test-secret', sender: '01011110000', recipient: '01011112222' }
const securedSettings = { ...settings, token: 'x'.repeat(40), dailyLimit: 20, monthlyLimit: 50 }
const join = { id: '3', join_count: 2, contact_count: 0 }
const contact = { id: '4', join_count: 0, contact_count: 1 }
const both = { id: '5', join_count: 1, contact_count: 1 }
const headers = { authorization: `Bearer ${securedSettings.token}` }
const request = (method = 'POST', requestHeaders = headers) => new Request('http://localhost/', { method, headers: requestHeaders })

test('SOLAPI request uses a fresh signature and sends a single short message with a protected link', async () => {
  const timestamp = 1_799_123_000_000
  const date = new Date(timestamp).toISOString()
  const samples = [
    [join, '새 입단 신청', '/admin/join-applications'],
    [contact, '새 문의', '/admin/contacts'],
    [both, '새 입단 신청·문의', '/admin'],
  ]
  const salts = new Set()
  for (const [batch, label, link] of samples) {
    const result = await sendAdminSms(settings, batch, async (url, options) => {
      assert.equal(url, 'https://api.solapi.com/messages/v4/send-many/detail')
      assert.equal(options.method, 'POST')
      const header = new Headers(options.headers).get('authorization')
      const salt = header?.match(/salt=([a-f0-9]{32})/)?.[1]
      assert.ok(salt)
      assert.ok(!salts.has(salt))
      salts.add(salt)
      const signature = createHmac('sha256', settings.apiSecret).update(date + salt).digest('hex')
      assert.equal(header, `HMAC-SHA256 apiKey=${settings.apiKey}, date=${date}, salt=${salt}, signature=${signature}`)
      const data = JSON.parse(options.body)
      assert.deepEqual(data, {
        messages: [{
          to: settings.recipient, from: settings.sender, type: 'SMS', autoTypeDetect: false,
          text: `[모테트] ${label}\nhttps://seoulmotetyouthchoir.com${link}`,
        }],
        showMessageList: true,
      })
      assert.ok(Array.from(data.messages[0].text).reduce((bytes, character) => bytes + (character.charCodeAt(0) < 128 ? 1 : 2), 0) <= 90)
      return Response.json({ messageList: [{ messageId: 'solapi-accepted', statusCode: '2000' }], failedMessageList: [] })
    }, timestamp)
    assert.deepEqual(result, { state: 'accepted', requestId: 'solapi-accepted' })
  }
})

test('provider rejection and an uncertain delivery are recorded distinctly', async () => {
  assert.deepEqual(await sendAdminSms(settings, join, async () => new Response('', { status: 403 })), { state: 'rejected', requestId: null })
  const unknown = { state: 'unknown', requestId: null }
  assert.deepEqual(await sendAdminSms(settings, join, async () => new Response('', { status: 503 })), unknown)
  assert.deepEqual(await sendAdminSms(settings, join, async () => Response.json({})), unknown)
  assert.deepEqual(await sendAdminSms(settings, join, async () => { throw new Error('network') }), unknown)
})

test('an HTTP success with registration failures does not mark the SMS as accepted', async () => {
  const failure = { messageId: 'solapi-refused', statusCode: '3040' }
  const send = payload => sendAdminSms(settings, join, async () => Response.json(payload))
  assert.deepEqual(await send({ failedMessageList: [failure], messageList: [] }), { state: 'rejected', requestId: null })
  assert.deepEqual(await send({ failedMessageList: [failure] }), { state: 'rejected', requestId: null })
  assert.deepEqual(await send({ failedMessageList: [failure], messageList: [{ messageId: 'conflicting-id', statusCode: '2000' }] }), { state: 'unknown', requestId: null })
  assert.deepEqual(await send({ failedMessageList: [], messageList: [{ messageId: 'missing-status' }] }), { state: 'unknown', requestId: null })
})

test('the internal worker rejects unauthenticated requests before claiming or sending', async () => {
  const handler = createAdminSmsHandler(securedSettings, () => assert.fail('Unexpected RPC'), () => assert.fail('Unexpected provider call'))
  assert.equal((await handler(request('GET'))).status, 405)
  assert.equal((await handler(request('POST', {}))).status, 401)
  assert.equal((await handler(request('POST', { authorization: 'Bearer wrong' }))).status, 401)
})

test('one worker request claims one batch and records the result without retrying an ambiguous send', async () => {
  const calls = []
  const handler = createAdminSmsHandler(securedSettings, async (operation, args) => {
    calls.push([operation, args])
    if (operation === 'claim_admin_sms_notification') return join
    return true
  }, async () => { calls.push('provider'); throw new Error('timeout') })
  assert.equal((await handler(request())).status, 200)
  assert.deepEqual(calls, [
    ['claim_admin_sms_notification', { p_daily_limit: 20, p_monthly_limit: 50 }],
    'provider',
    ['complete_admin_sms_notification', { p_dispatch_id: '3', p_state: 'unknown', p_provider_request_id: null }],
  ])
})

test('empty claims do not contact the provider', async () => {
  const handler = createAdminSmsHandler(securedSettings, async () => null, () => assert.fail('Unexpected provider call'))
  assert.equal((await handler(request())).status, 204)
})
