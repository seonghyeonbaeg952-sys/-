import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { createAdminSmsHandler, sendAdminSms } from '../../supabase/functions/admin-sms-notifications/dispatch.mjs'

const settings = { accessKey: 'test-access', secretKey: 'test-secret', serviceId: 'ncp:sms:kr:123:test', sender: '022222222', recipient: '01011112222' }
const securedSettings = { ...settings, token: 'x'.repeat(40), dailyLimit: 20, monthlyLimit: 50 }
const join = { id: '3', join_count: 2, contact_count: 0 }
const contact = { id: '4', join_count: 0, contact_count: 1 }
const both = { id: '5', join_count: 1, contact_count: 1 }
const headers = { authorization: `Bearer ${securedSettings.token}` }
const request = (method = 'POST', requestHeaders = headers) => new Request('http://localhost/', { method, headers: requestHeaders })

test('SENS request is signed for the official endpoint and includes only the event type and protected link', async () => {
  const timestamp = 1_799_123_000_000
  const samples = [
    [join, '새 입단 신청', '/admin/join-applications'],
    [contact, '새 문의', '/admin/contacts'],
    [both, '새 입단 신청·문의', '/admin'],
  ]
  for (const [batch, label, link] of samples) {
    const result = await sendAdminSms(settings, batch, async (url, options) => {
      const path = '/sms/v2/services/ncp:sms:kr:123:test/messages'
      assert.equal(url, `https://sens.apigw.ntruss.com${path}`)
      assert.equal(options.method, 'POST')
      const signature = createHmac('sha256', settings.secretKey).update(`POST ${path}\n${timestamp}\n${settings.accessKey}`).digest('base64')
      assert.equal(options.headers['x-ncp-apigw-signature-v2'], signature)
      assert.equal(options.headers['x-ncp-apigw-timestamp'], String(timestamp))
      const data = JSON.parse(options.body)
      assert.deepEqual(data, {
        type: 'SMS', contentType: 'COMM', countryCode: '82', from: settings.sender,
        content: `[모테트] ${label}\nhttps://seoulmotetyouthchoir.com${link}`,
        messages: [{ to: settings.recipient }],
      })
      assert.ok(Array.from(data.content).reduce((bytes, character) => bytes + (character.charCodeAt(0) < 128 ? 1 : 2), 0) <= 90)
      return Response.json({ requestId: 'sens-delivery', statusCode: '202' }, { status: 202 })
    }, timestamp)
    assert.deepEqual(result, { state: 'accepted', requestId: 'sens-delivery' })
  }
})

test('provider rejection and an uncertain delivery are recorded distinctly', async () => {
  assert.deepEqual(await sendAdminSms(settings, join, async () => new Response('', { status: 403 })), { state: 'rejected', requestId: null })
  const unknown = { state: 'unknown', requestId: null }
  assert.deepEqual(await sendAdminSms(settings, join, async () => new Response('', { status: 503 })), unknown)
  assert.deepEqual(await sendAdminSms(settings, join, async () => Response.json({}, { status: 202 })), unknown)
  assert.deepEqual(await sendAdminSms(settings, join, async () => { throw new Error('network') }), unknown)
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
