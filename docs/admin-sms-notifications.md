# 관리자 접수 문자 알림

입단지원서와 문의가 새로 저장되면 관리자 휴대폰에 접수 종류와 로그인 화면을 거치는 접수함 링크를 보냅니다. 문자는 같은 실행 주기에 들어온 접수를 한 통으로 묶습니다. 이름, 전화번호, 문의 내용, 지원서 번호, 첨부는 문자 서비스로 전송하지 않습니다. 문자 서비스에는 문자에 필요한 관리자 수신번호와 등록된 발신번호가 전달됩니다.

## 운영 설정

1. 네이버 클라우드 사업자 계정에서 SENS SMS 프로젝트를 만들고 발신번호의 서류 인증을 완료합니다. SENS용 인증키와 알림을 받을 관리자 휴대폰 번호를 준비합니다. 운영 번호에 처음 발송하기 전에 해당 계정의 결제수단, 무료 제공량 및 SENS 사용 한도를 확인합니다.
2. Supabase에 `20261201051427_admin_sms_notifications.sql`만 적용합니다. 운영의 기존 마이그레이션은 일괄 재적용하지 않습니다.
3. Supabase Edge Function Secrets에 아래 설정을 저장합니다. 실제 값은 저장소나 공개 Vite 환경변수에 넣지 않습니다.

| 설정 | 값 |
| --- | --- |
| `ADMIN_SMS_SENS_SERVICE_ID` | SENS SMS 프로젝트 서비스 ID |
| `ADMIN_SMS_NCLOUD_ACCESS_KEY` | SENS용 Access Key |
| `ADMIN_SMS_NCLOUD_SECRET_KEY` | 해당 Secret Key |
| `ADMIN_SMS_SENDER` | 인증된 발신번호, 숫자만 |
| `ADMIN_SMS_RECIPIENT` | 수신할 국내 휴대폰 번호, `010`을 포함한 11자리 |
| `ADMIN_SMS_WORKER_TOKEN` | 암호학적으로 생성한 32자 이상의 임의 토큰 |
| `ADMIN_SMS_DAILY_LIMIT` | 선택. 한국 시간 하루 발송 요청 상한. 기본 20회 |
| `ADMIN_SMS_MONTHLY_LIMIT` | 선택. 한국 시간 월간 발송 요청 상한. 기본·최대 50회. 같은 SENS 계정에서 문자를 별도로 보내는 경우 남은 무료량에 맞춰 낮게 설정 |

4. `supabase functions deploy admin-sms-notifications --project-ref <PROJECT_REF> --no-verify-jwt`로 함수만 배포합니다. 함수는 Cron의 토큰을 직접 검사합니다. 이후 데이터베이스의 Cron 및 pg_net을 활성화합니다.
5. Supabase Vault에 `admin_sms_worker_url`과 `admin_sms_worker_token`을 등록합니다. URL은 해당 Supabase 프로젝트의 `https://<PROJECT_REF>.supabase.co/functions/v1/admin-sms-notifications`입니다. 토큰은 Edge Function Secrets에 넣은 값과 같아야 합니다. 런타임 발송 준비를 마친 뒤 두 Vault 항목을 등록합니다. 아래 SQL로 1분 주기 실행을 설정합니다.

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

6. 합의된 테스트 수신번호로 확인합니다. 테스트용 입단 신청과 문의를 각 한 번 접수해 관리자 접수함, SENS 발송 이력, 실제 휴대폰 수신을 확인합니다. 관리 홈의 **문자 알림** 영역은 발송 대기, 확인 필요 건수와 최근 SENS 접수 시각을 표시합니다.

## 운영 중 확인

- 일일·월간 한도에 도달하면 접수는 계속 저장되고 알림은 다음 발송 가능 시간까지 대기합니다. 발송 성공은 SENS의 접수 응답을 의미합니다. 수신 여부는 SENS 이력 또는 휴대폰에서 확인합니다. 애플리케이션의 한도는 이 홈페이지에서 시작한 발송 요청만 계산합니다. SENS 계정의 다른 발송은 별도로 확인합니다.
- 발송 API 오류 또는 수신 여부가 불명확한 건은 자동 재발송하지 않습니다. **확인 필요**가 늘면 SENS 이력과 관리자 접수함을 확인합니다. 45일을 지난 발송 기록은 다음 발송 처리 때 정리됩니다.
- 잠시 중단하려면 먼저 Supabase Cron의 `admin-sms-notifications` 작업을 비활성화하고 Vault의 `admin_sms_worker_url` 항목을 제거합니다. 접수는 계속 받고, 중단 중 접수에는 새 문자 알림이 쌓이지 않습니다.

[SENS 프로젝트 생성](https://guide.ncloud-docs.com/docs/sens-project) · [발신번호 등록](https://guide.ncloud-docs.com/docs/sens-callingno) · [SENS SMS 발송 API](https://api.ncloud-docs.com/docs/sens-sms-send) · [SENS 요금](https://www.ncloud.com/charge/price/ko) · [Supabase Edge Function 예약 실행](https://supabase.com/docs/guides/functions/schedule-functions)
