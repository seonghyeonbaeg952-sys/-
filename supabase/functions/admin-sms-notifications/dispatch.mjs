const siteOrigin = 'https://seoulmotetyouthchoir.com'
const solapiEndpoint = 'https://api.solapi.com/messages/v4/send-many/detail'
const encoder = new TextEncoder()

function smsContent({ join_count: joinCount, contact_count: contactCount }) {
  if (joinCount && contactCount) return `[모테트] 새 입단 신청·문의\n${siteOrigin}/admin`
  if (joinCount) return `[모테트] 새 입단 신청\n${siteOrigin}/admin/join-applications`
  return `[모테트] 새 문의\n${siteOrigin}/admin/contacts`
}

export async function sendAdminSms(settings, batch, fetcher = fetch, timestamp = Date.now()) {
  const unknown = { state: 'unknown', requestId: null }
  const rejected = { state: 'rejected', requestId: null }

  try {
    const date = new Date(timestamp).toISOString()
    const salt = encodeHex(crypto.getRandomValues(new Uint8Array(16)))
    const hmacKey = await crypto.subtle.importKey('raw', encoder.encode(settings.apiSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const signature = encodeHex(new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, encoder.encode(date + salt))))
    const response = await fetcher(solapiEndpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        'content-type': 'application/json',
        authorization: `HMAC-SHA256 apiKey=${settings.apiKey}, date=${date}, salt=${salt}, signature=${signature}`,
      },
      body: JSON.stringify({
        messages: [{
          to: settings.recipient, from: settings.sender, type: 'SMS', autoTypeDetect: false,
          text: smsContent(batch),
        }],
        showMessageList: true,
      }),
    })
    if (response.status >= 400 && response.status < 500 && response.status !== 408) return rejected
    if (!response.ok) return unknown

    const result = await response.json()
    const failures = result?.failedMessageList
    const messages = result?.messageList
    if (!Array.isArray(failures)) return unknown
    if (failures.length === 1 && (messages === undefined || (Array.isArray(messages) && !messages.length))) return rejected
    if (failures.length || !Array.isArray(messages) || messages.length !== 1) return unknown

    const [message] = messages
    if (message?.statusCode !== '2000' || typeof message.messageId !== 'string' || !message.messageId.trim()) return unknown
    return { state: 'accepted', requestId: message.messageId }
  } catch {
    return unknown
  }
}

function encodeHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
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
