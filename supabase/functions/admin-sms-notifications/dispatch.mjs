const siteOrigin = 'https://seoulmotetyouthchoir.com'
const solapiWebhookPattern = /^https:\/\/api\.solapi\.com\/crm-core\/v1\/webhooks\/incoming\/[A-Za-z0-9_-]+$/
const encoder = new TextEncoder()

function smsContent({ join_count: joinCount, contact_count: contactCount }) {
  if (joinCount && contactCount) return `[모테트] 새 입단 신청·문의\n${siteOrigin}/admin`
  if (joinCount) return `[모테트] 새 입단 신청\n${siteOrigin}/admin/join-applications`
  return `[모테트] 새 문의\n${siteOrigin}/admin/contacts`
}

function hasSolapiWebhook(settings) {
  return typeof settings?.webhookUrl === 'string' && solapiWebhookPattern.test(settings.webhookUrl) &&
    typeof settings.webhookSecret === 'string' && /^[\x21-\x7e]+$/.test(settings.webhookSecret)
}

export async function sendAdminSms(settings, batch, fetcher = fetch) {
  const unknown = { state: 'unknown', requestId: null }
  if (!hasSolapiWebhook(settings)) return unknown
  const requestId = `motet-sms-${batch.id}`

  try {
    const response = await fetcher(settings.webhookUrl, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        'content-type': 'application/json',
        'x-webhook-secret': settings.webhookSecret,
        'x-idempotency-key': requestId,
      },
      body: JSON.stringify({ message: smsContent(batch) }),
    })
    if (response.status >= 400 && response.status < 500 && response.status !== 408) {
      return { state: 'rejected', requestId: null }
    }
    if (!response.ok) return unknown

    const result = await response.json()
    if (result?.success !== true || result.enrolled !== 1 || result.deduplicated === true) return unknown
    // The webhook confirms automation enrollment and does not report SMS delivery.
    return { state: 'accepted', requestId }
  } catch {
    return unknown
  }
}

async function sameAuthorization(supplied, token) {
  if (!supplied) return false
  const hash = async (value) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
  const [left, right] = await Promise.all([hash(supplied), hash(`Bearer ${token}`)])
  let difference = 0
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index]
  return difference === 0
}

export function createAdminSmsHandler(settings, callRpc, fetcher = fetch) {
  const configured = hasSolapiWebhook(settings) && callRpc

  return async (request) => {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } })
    if (!configured) return new Response(null, { status: 503 })
    if (!await sameAuthorization(request.headers.get('authorization'), settings.token)) return new Response(null, { status: 401 })

    try {
      const batch = await callRpc('claim_admin_sms_notification', {
        p_daily_limit: settings.dailyLimit,
        p_monthly_limit: settings.monthlyLimit,
      })
      if (!batch) return new Response(null, { status: 204 })
      const outcome = await sendAdminSms(settings, batch, fetcher)
      const saved = await callRpc('complete_admin_sms_notification', {
        p_dispatch_id: batch.id,
        p_state: outcome.state,
        p_provider_request_id: outcome.requestId,
      })
      return new Response(null, { status: saved ? 200 : 500 })
    } catch {
      return new Response(null, { status: 500 })
    }
  }
}
