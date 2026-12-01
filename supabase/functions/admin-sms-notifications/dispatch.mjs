const siteOrigin = 'https://seoulmotetyouthchoir.com'
const encoder = new TextEncoder()

function smsContent({ join_count: joinCount, contact_count: contactCount }) {
  if (joinCount && contactCount) return `[모테트] 새 입단 신청·문의\n${siteOrigin}/admin`
  if (joinCount) return `[모테트] 새 입단 신청\n${siteOrigin}/admin/join-applications`
  return `[모테트] 새 문의\n${siteOrigin}/admin/contacts`
}

export async function sendAdminSms(settings, batch, fetcher = fetch, timestamp = Date.now()) {
  const path = `/sms/v2/services/${settings.serviceId}/messages`
  const hmacKey = await crypto.subtle.importKey('raw', encoder.encode(settings.secretKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', hmacKey, encoder.encode(`POST ${path}\n${timestamp}\n${settings.accessKey}`))
  const unknown = { state: 'unknown', requestId: null }

  try {
    const response = await fetcher(`https://sens.apigw.ntruss.com${path}`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        'content-type': 'application/json',
        'x-ncp-apigw-timestamp': String(timestamp),
        'x-ncp-iam-access-key': settings.accessKey,
        'x-ncp-apigw-signature-v2': btoa(String.fromCharCode(...new Uint8Array(signature))),
      },
      body: JSON.stringify({
        type: 'SMS', contentType: 'COMM', countryCode: '82',
        from: settings.sender, content: smsContent(batch), messages: [{ to: settings.recipient }],
      }),
    })
    if (response.status >= 400 && response.status < 500 && response.status !== 408) {
      return { state: 'rejected', requestId: null }
    }
    if (response.status !== 202) return unknown

    const result = await response.json()
    if (String(result?.statusCode) !== '202' || typeof result?.requestId !== 'string' || !result.requestId.trim()) return unknown
    return { state: 'accepted', requestId: result.requestId }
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
  return async (request) => {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } })
    if (!settings || !callRpc) return new Response(null, { status: 503 })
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
