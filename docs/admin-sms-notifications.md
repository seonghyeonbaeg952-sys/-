# 관리자 접수 문자 알림

입단지원서나 문의가 새로 저장되면 관리자 휴대폰에 접수 알림과 로그인 화면을 거치는 관리자 홈 링크를 보냅니다. 같은 실행 주기에 들어온 접수는 한 통으로 묶습니다. 웹훅 본문은 빈 JSON 객체이며, 문자 내용과 발신·수신번호는 솔라피 CRM에 설정합니다.

## 솔라피 계정과 비용

솔라피 개인 계정은 본인인증을 마치면 사용할 수 있습니다. 본인 명의의 휴대폰 번호로 최초 발신번호 등록 시 ARS 인증을 진행한 뒤 문자 본인인증 또는 통신서비스 이용증명원으로 명의를 확인합니다. 수신자에게는 등록한 번호가 발신번호로 표시됩니다. [개인 계정 가입](https://solapi.com/guides/account-business) · [발신번호 등록](https://solapi.com/guides/senderid)

결제수단과 충전은 솔라피 콘솔의 **결제 및 잔액**에서 관리합니다. CRM 무료 플랜에는 활성 자동화 1개, 웹훅 1개, 월 자동화 실행 50회가 포함됩니다. 단문 SMS는 별도 비용이 발생하며 표준 단가는 건당 18원(부가세 별도)입니다. 이 홈페이지에서 한 달에 단문 50통을 발송하면 문자 요금은 표준 단가 기준 900원(부가세 별도)입니다. 활성화 전에 CRM 잔여 실행량과 초과 사용 설정, 충전 잔액을 확인합니다. [CRM 요금제](https://solapi.com/crm/docs/plans-billing) · [충전금 안내](https://solapi.com/recharge) · [솔라피 문자 요금](https://solapi.com/pricing)

## 운영 설정

Supabase Edge Function이 인증된 CRM 웹훅을 호출하면 솔라피의 자동화가 문자를 발송합니다. 이 구성에 별도 고정 IP 서버는 필요 없습니다. [솔라피 웹훅 수신](https://solapi.com/guides/crm-automation-triggers?q=9) · [솔라피 문자 동작 노드](https://solapi.com/guides/crm-automation-actions)

1. 솔라피 CRM에서 **개체 없음** 초안을 만듭니다. **웹훅 수신** 트리거의 **보안 강화**와 **동일 키 요청 차단**을 켭니다. 트리거에 **문자메시지** 동작 하나를 연결하고, 인증된 발신번호와 확인된 관리자 수신번호를 지정합니다. 메시지 내용은 **직접 입력**을 선택하고 아래 두 줄을 그대로 입력합니다.

   ```text
   [모테트] 새 접수가 있습니다.
   https://seoulmotetyouthchoir.com/admin
   ```

2. 초안을 저장하고 **테스트 실행 → 시뮬레이션 (미발송)**에서 수신번호와 문자 본문을 확인합니다. 이 모드에서는 휴대폰으로 문자가 전송되지 않습니다. [솔라피 시뮬레이션 안내](https://solapi.com/guides/crm-automation-test-run)
3. 문자 알림 스키마를 처음 설정하는 Supabase 환경에서는 `20261201051427_admin_sms_notifications.sql`을 적용합니다. 운영 DB에 스키마가 있으면 다음 단계로 진행합니다.
4. CRM 트리거에서 웹훅 URL과 인증 시크릿을 확인하고 아래 설정값을 Supabase Edge Function Secrets에 저장합니다. 웹훅 URL과 시크릿은 저장소에 기록하지 않습니다. [Supabase Edge Function Secrets](https://supabase.com/docs/guides/functions/secrets)

| 설정 | 값 |
| --- | --- |
| `ADMIN_SMS_SOLAPI_WEBHOOK_URL` | CRM이 발급한 `https://api.solapi.com/crm-core/v1/webhooks/incoming/<token>` URL |
| `ADMIN_SMS_SOLAPI_WEBHOOK_SECRET` | 웹훅의 **보안 강화**에서 발급된 인증 시크릿 |
| `ADMIN_SMS_WORKER_TOKEN` | 암호학적으로 생성한 32자 이상의 임의 토큰 |
| `ADMIN_SMS_DAILY_LIMIT` | 선택. 한국 시간 하루 발송 요청 상한. 기본 20회 |
| `ADMIN_SMS_MONTHLY_LIMIT` | 선택. 한국 시간 월간 발송 요청 상한. 기본·최대 50회. 승인받은 발송 예산에 맞춰 낮게 설정 |

5. 발송을 승인한 뒤 CRM 자동화를 활성화하고 `supabase functions deploy admin-sms-notifications --project-ref <PROJECT_REF> --no-verify-jwt`로 함수를 배포합니다. 함수는 Cron의 토큰을 직접 검사합니다. 데이터베이스에서 Cron과 `pg_net`을 사용 설정합니다.
6. Supabase Vault에 `admin_sms_worker_url`과 `admin_sms_worker_token`을 등록합니다. URL은 해당 Supabase 프로젝트의 `https://<PROJECT_REF>.supabase.co/functions/v1/admin-sms-notifications`입니다. 토큰은 Edge Function Secrets에 넣은 값과 같아야 합니다. 아래 SQL로 1분 주기 실행을 설정합니다.

```sql
select cron.schedule('admin-sms-notifications', '* * * * *', $job$
  select net.http_post(
    url := worker_url.decrypted_secret,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || worker_token.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  )
  from vault.decrypted_secrets worker_url
  cross join vault.decrypted_secrets worker_token
  where worker_url.name = 'admin_sms_worker_url'
    and worker_token.name = 'admin_sms_worker_token'
    and exists (
      select 1 from cms_notifications_private.sms_pending where join_count > 0 or contact_count > 0
    );
$job$);
```

7. 승인된 수신번호로 실제 발송을 검증할 때는 테스트 접수로 관리자 접수함, CRM 자동화 이력, 솔라피 발송 이력, 실제 휴대폰 수신을 확인합니다. 실제 발송에는 문자 요금이 적용됩니다.

## 웹훅 규격

함수는 CRM 웹훅 URL에 `POST`로 빈 JSON 객체 `{}`를 전송합니다. `x-webhook-secret`에는 인증 시크릿을, `x-idempotency-key`에는 접수 묶음별로 고정된 키를 보냅니다. `{ "success": true, "enrolled": 1 }`은 솔라피가 자동화 실행을 접수했다는 뜻입니다. 실제 문자 발송과 수신 결과는 솔라피 발송 이력에서 확인합니다.

## 운영 중 확인

- 일일·월간 한도에 도달하면 접수는 계속 저장되고 알림은 다음 실행 가능 시간까지 대기합니다. 홈페이지 한도는 이 홈페이지에서 시작한 요청을 계산합니다. 같은 솔라피 계정에서 쓰는 다른 자동화의 실행량은 CRM에서 함께 확인합니다.
- 웹훅 오류와 결과가 불명확한 요청은 자동 재발송하지 않습니다. 관리 홈의 **확인 필요** 건은 CRM 자동화 이력, 솔라피 발송 이력 및 관리자 접수함에서 확인합니다. 홈페이지의 처리 기록은 45일을 지나면 다음 처리 때 정리됩니다.
- 잠시 중단하려면 먼저 Supabase Cron의 `admin-sms-notifications` 작업을 비활성화하고 Vault의 `admin_sms_worker_url` 항목을 제거합니다. 접수는 계속 받고, 중단 중 접수에는 새 문자 알림이 쌓이지 않습니다.

[Supabase Edge Function 예약 실행](https://supabase.com/docs/guides/functions/schedule-functions)
