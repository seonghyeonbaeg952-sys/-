# 관리자 접수 문자 알림

입단지원서와 문의가 새로 저장되면 관리자 휴대폰에 접수 종류와 로그인 화면을 거치는 접수함 링크를 보냅니다. 문자는 같은 실행 주기에 들어온 접수를 한 통으로 묶습니다. 이름, 전화번호, 문의 내용, 지원서 번호, 첨부는 문자 서비스로 전송하지 않습니다. 문자 서비스에는 문자에 필요한 관리자 수신번호와 등록된 발신번호가 전달됩니다.

## 솔라피 계정과 비용

솔라피 개인 계정은 본인인증을 마치면 사용할 수 있습니다. 본인 명의의 휴대폰 번호로 최초 발신번호 등록 시 ARS 인증을 진행한 뒤 문자 본인인증 또는 통신서비스 이용증명원으로 명의를 확인합니다. 수신자에게는 등록한 번호가 발신번호로 표시됩니다. [개인 계정 가입](https://solapi.com/guides/account-business) · [발신번호 등록](https://solapi.com/guides/senderid)

결제수단 등록과 충전은 관리자가 솔라피 콘솔의 **결제 및 잔액**에서 별도로 관리합니다. 홈페이지 발송 설정에는 API 인증 정보와 발신·수신 번호가 들어갑니다. 단문 SMS는 충전금에서 표준 단가인 건당 18원(부가세 별도)이 차감됩니다. 홈페이지의 월 발송 요청 상한인 50회를 모두 단문 발송하면 표준 단가 기준 900원(부가세 별도)입니다. [충전금 안내](https://solapi.com/recharge) · [솔라피 요금](https://solapi.com/pricing)

## 운영 설정

1. 솔라피 콘솔에서 인증이 완료된 발신번호와 관리자 수신번호를 확인하고, **개발자 허브 → API Keys**에서 서버 발송에 사용할 키와 시크릿을 발급합니다. 발송을 활성화하기 전에 한도와 충전 잔액을 확인합니다. [솔라피 API 키 인증](https://solapi.com/developers/api/authentication-api-key)
2. 문자 알림 스키마를 처음 설정하는 Supabase 환경에서는 `20261201051427_admin_sms_notifications.sql`을 적용합니다. 운영 DB에 이 스키마가 있다면 다음 단계로 진행합니다.
3. 아래 설정값은 Supabase Edge Function Secrets에 저장합니다.

| 설정 | 값 |
| --- | --- |
| `ADMIN_SMS_SOLAPI_API_KEY` | 솔라피 API Key |
| `ADMIN_SMS_SOLAPI_API_SECRET` | 해당 솔라피 API Secret |
| `ADMIN_SMS_SENDER` | 인증된 발신번호, 숫자만 |
| `ADMIN_SMS_RECIPIENT` | 수신할 국내 휴대폰 번호, `010`을 포함한 11자리 |
| `ADMIN_SMS_WORKER_TOKEN` | 암호학적으로 생성한 32자 이상의 임의 토큰 |
| `ADMIN_SMS_DAILY_LIMIT` | 선택. 한국 시간 하루 발송 요청 상한. 기본 20회 |
| `ADMIN_SMS_MONTHLY_LIMIT` | 선택. 한국 시간 월간 발송 요청 상한. 기본·최대 50회. 승인받은 발송 예산에 맞춰 낮게 설정 |

4. 승인된 발신·수신 번호, API 키와 충전 잔액이 준비되면 `supabase functions deploy admin-sms-notifications --project-ref <PROJECT_REF> --no-verify-jwt`로 발송 함수를 배포합니다. 함수는 Cron의 토큰을 직접 검사합니다. 이후 데이터베이스의 Cron 및 pg_net을 활성화합니다.
5. 발송을 승인하면 Supabase Vault에 `admin_sms_worker_url`과 `admin_sms_worker_token`을 등록합니다. URL은 해당 Supabase 프로젝트의 `https://<PROJECT_REF>.supabase.co/functions/v1/admin-sms-notifications`입니다. 토큰은 Edge Function Secrets에 넣은 값과 같아야 합니다. 아래 SQL로 1분 주기 실행을 설정합니다.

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

6. 승인된 테스트 수신번호로 확인합니다. 테스트용 입단 신청과 문의를 각 한 번 접수해 관리자 접수함, 솔라피 발송 이력, 실제 휴대폰 수신을 확인합니다. 관리 홈의 **문자 알림** 영역은 발송 대기, 확인 필요 건수와 최근 솔라피 접수 시각을 표시합니다.

## 운영 중 확인

- 일일·월간 한도에 도달하면 접수는 계속 저장되고 알림은 다음 발송 가능 시간까지 대기합니다. 관리 홈의 발송 접수는 솔라피의 접수 응답을 뜻합니다. 수신 여부는 솔라피 이력 또는 휴대폰에서 확인합니다. 애플리케이션의 한도는 이 홈페이지에서 시작한 발송 요청만 계산합니다. 솔라피 계정의 다른 발송은 별도로 확인합니다.
- 발송 API 오류 또는 수신 여부가 불명확한 건은 자동 재발송하지 않습니다. **확인 필요**가 늘면 솔라피 이력과 관리자 접수함을 확인합니다. 홈페이지의 발송 기록은 45일을 지나면 다음 발송 처리 때 정리됩니다. 솔라피의 발송 이력 보관기간은 생성일 기준 12개월입니다. [솔라피 메시지 발송 API](https://solapi.com/developers/api/messages)
- 잠시 중단하려면 먼저 Supabase Cron의 `admin-sms-notifications` 작업을 비활성화하고 Vault의 `admin_sms_worker_url` 항목을 제거합니다. 접수는 계속 받고, 중단 중 접수에는 새 문자 알림이 쌓이지 않습니다.

[Supabase Edge Function 예약 실행](https://supabase.com/docs/guides/functions/schedule-functions)
