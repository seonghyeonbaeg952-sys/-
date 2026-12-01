import { createAdminSmsHandler } from './dispatch.mjs'

function readSecret(name: string) {
  return Deno.env.get(name)?.trim() ?? ''
}

const config = {
  token: readSecret('ADMIN_SMS_WORKER_TOKEN'),
  apiKey: readSecret('ADMIN_SMS_SOLAPI_API_KEY'),
  apiSecret: readSecret('ADMIN_SMS_SOLAPI_API_SECRET'),
  sender: readSecret('ADMIN_SMS_SENDER'),
  recipient: readSecret('ADMIN_SMS_RECIPIENT'),
  dailyLimit: Number(readSecret('ADMIN_SMS_DAILY_LIMIT') || '20'),
  monthlyLimit: Number(readSecret('ADMIN_SMS_MONTHLY_LIMIT') || '50'),
}
const databaseUrl = readSecret('SUPABASE_URL')
const databaseKey = readSecret('SUPABASE_SERVICE_ROLE_KEY')
const started = config.token.length >= 32 && /^[A-Za-z0-9_-]+$/.test(config.apiKey) && config.apiSecret &&
  /^\d{8,12}$/.test(config.sender) && /^010\d{8}$/.test(config.recipient) &&
  Number.isSafeInteger(config.dailyLimit) && config.dailyLimit > 0 && config.dailyLimit <= 50 &&
  Number.isSafeInteger(config.monthlyLimit) && config.monthlyLimit > 0 && config.monthlyLimit <= 50 &&
  databaseUrl && databaseKey

async function databaseRpc(operation: string, parameters: Record<string, unknown>) {
  const response = await fetch(new URL(`/rest/v1/rpc/${operation}`, databaseUrl), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
    headers: { apikey: databaseKey, authorization: `Bearer ${databaseKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(parameters),
  })
  if (!response.ok) throw new Error('Unable to access notification queue')
  return response.json()
}

Deno.serve(createAdminSmsHandler(started ? config : null, databaseRpc))
