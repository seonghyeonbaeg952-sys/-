# 보안 문제 신고

홈페이지에서 개인정보 노출이나 권한 오류를 발견하면 [공식 문의 페이지](https://seoulmotetyouthchoir.com/contact?section=inquiry#form)로 비공개 연락을 요청해 주세요. GitHub에 비공개 보안 신고 버튼이 표시된다면 그 경로도 사용할 수 있습니다.

처음에는 문제가 발생한 메뉴, 확인한 시각, 개인정보를 가린 증상 설명만 보내 주세요. 공개 이슈나 댓글에 접수 내용, 단원 정보, 비밀번호, 인증 링크, 세션 정보, 사진 원본을 올리지 마세요. 다른 사람의 기록을 열거나 실제 접수·발송을 반복할 필요가 없습니다.

## 저장소 관리

- 변경 파일을 스테이징한 다음 `pnpm check:repository`로 Git 인덱스를 점검합니다. 이 검사는 파일 경로와 일부 비밀값 형식을 확인합니다. 과거 이력이나 모든 바이너리 내용까지 검사하지 않습니다.
- 테스트에는 가상 데이터를 사용합니다. 브라우저 프로필, 자동 로그인 상태, 네트워크 기록, 지원서와 운영 DB 백업은 저장소에 넣지 마세요.
- `pnpm audit`와 `pnpm audit --prod`로 알려진 의존성 경보를 확인합니다. 버전 변경 후 잠금 파일과 빌드 결과를 함께 검증합니다.
- 비밀값이 공개됐다면 먼저 해당 서비스에서 접근 키나 세션을 폐기하고 재발급합니다. 공개 이력에 남은 자료는 저장소 관리자와 함께 [GitHub의 민감 데이터 삭제 절차](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)에 따라 처리합니다.
