import assert from 'node:assert/strict'
import test from 'node:test'
import { createAdminSmsHandler, sendAdminSms } from '../../supabase/functions/admin-sms-notifications/dispatch.mjs'

const settings = {
  webhookUrl: 'https://api.solapi.com/crm-core/v1/webhooks/incoming/test-hook_token',
  webhookSecret: 'test-webhook-secret',
}
const securedSettings = { ...settings, token: 'x'.repeat(40), dailyLimit: 20, monthlyLimit: 50 }
const join = { id: '3', join_count: 2, contact_count: 0 }
const contact = { id: '4', join_count: 0, contact_count: 1 }
const both = { id: '5', join_count: 1, contact_count: 1 }
const headers = { authorization: `Bearer ${securedSettings.token}` }
const request = (method = 'POST', requestHeaders = headers) => new Request('http://localhost/', { method, headers: requestHeaders })

test('an authenticated SOLAPI webhook requests one short message with a protected link', async () => {
  const samples = [
    [join, '새 입단 신청', '/admin/join-applications'],
    [contact, '새 문의', '/admin/contacts'],
    [both, '새 입단 신청·문의', '/admin'],
  ]
  for (const [batch, label, link] of samples) {
    const result = await sendAdminSms(settings, batch, async (url, options) => {
      assert.equal(url, settings.webhookUrl)
      assert.equal(options.method, 'POST')
      assert.equal(options.redirect, 'error')
      assert.deepEqual(Object.fromEntries(new Headers(options.headers)), {
        'content-type': 'application/json',
        'x-idempotency-key': `motet-sms-${batch.id}`,
        'x-webhook-secret': settings.webhookSecret,
      })
      const data = JSON.parse(options.body)
      assert.deepEqual(data, {
        message: `[모테트] ${label}\nhttps://seoulmotetyouthchoir.com${link}`,
      })
      assert.ok(new TextEncoder().encode(data.message).length <= 90)
      return Response.json({ success: true, enrolled: 1 })
    })
    assert.deepEqual(result, { state: 'accepted', requestId: `motet-sms-${batch.id}` })
  }
})

test('provider rejection and an uncertain delivery are recorded distinctly', async () => {
  assert.deepEqual(await sendAdminSms(settings, join, async () => new Response('', { status: 403 })), { state: 'rejected', requestId: null })
  const unknown = { state: 'unknown', requestId: null }
  assert.deepEqual(await sendAdminSms(settings, join, async () => new Response('', { status: 408 })), unknown)
  assert.deepEqual(await sendAdminSms(settings, join, async () => new Response('', { status: 503 })), unknown)
  assert.deepEqual(await sendAdminSms(settings, join, async () => Response.json({})), unknown)
  assert.deepEqual(await sendAdminSms(settings, join, async () => { throw new Error('network') }), unknown)
})

test('an HTTP success without confirmed enrollment does not record automation acceptance', async () => {
  const send = payload => sendAdminSms(settings, join, async () => Response.json(payload))
  for (const payload of [
    { success: true, enrolled: 0, deduplicated: true },
    { success: true, enrolled: 1, deduplicated: true },
    { success: true, enrolled: 0 },
    { success: false, enrolled: 1 },
    { success: true, enrolled: 2 },
  ]) {
    assert.deepEqual(await send(payload), { state: 'unknown', requestId: null })
  }
})

test('an invalid webhook URL disables the worker before it claims a batch or sends secrets', async () => {
  const forbidden = () => assert.fail('Invalid configuration must never claim or send')
  for (const webhookUrl of [
    settings.webhookUrl.replace('https:', 'http:'),
    settings.webhookUrl.replace('api.solapi.com', 'api.solapi.com.example.net'),
    settings.webhookUrl.replace('/incoming/', '/other/'),
    settings.webhookUrl.replace('/incoming/', '/incoming/../incoming/'),
    `${settings.webhookUrl}?run=1`,
  ]) {
    const handler = createAdminSmsHandler({ ...securedSettings, webhookUrl }, forbidden, forbidden)
    assert.equal((await handler(request())).status, 503)
  }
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
