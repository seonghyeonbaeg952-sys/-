import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Check the index, including force-added files. Never log matching lines or secret values.
const excluded = [
  /(?:^|\/)\.env(?!\.example$)(?:\.[^/]*)?$/i,
  /(?:^|\/)(?:\.npmrc|\.pypirc|id_rsa|id_ed25519|service[-_]account[^/]*\.json)$/i,
  /\.(?:key|pem|pfx|p12|kdbx|jks|har|db|sqlite3?|dump)$/i,
  /(?:^|\/)(?:\.auth|user-data-dir|(?:browser|chrome|edge|playwright)-profile[^/]*)\//i,
  /(?:^|\/)(?:profile-[^/]+|User Data)\/(?:Default|Profile \d+)\//i,
  /(?:^|\/)(?:Local State|Login Data(?: For Account)?|Cookies|Web Data|History)(?:-journal|-shm|-wal)?$/i,
  /(?:^|\/)storage-?state[^/]*\.json$/i,
]
const signatures = [
  '-----BEGIN (OPENSSH |EC |RSA |DSA |ENCRYPTED )?PRIVATE KEY-----',
  '(^|[^a-zA-Z0-9_])(sb_secret_|sbp_|gh[pousr]_|github_pat_|npm_|sk_live_|sk-proj-)[a-zA-Z0-9_-]{20,}',
  '(postgres(ql)?|mysql|mongodb(\\+srv)?|redis)://[^ :/@]+:[^ $/@<>]{6,}@',
  '(^|[^[:alnum:]_])(AKIA|ASIA)[0-9A-Z]{16}([^[:alnum:]]|$)',
  'eyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{20,}',
]

export function riskyFileName(path) {
  return excluded.some(pattern => pattern.test(path.replaceAll('\\', '/')))
}

function git(cwd, args, allowNoMatch = false) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true })
  if (result.status !== 0 && !(allowNoMatch && result.status === 1)) {
    throw new Error('Git 인덱스를 확인할 수 없습니다. 저장소 루트에서 다시 실행하세요.')
  }
  return result.stdout.split('\0').filter(Boolean)
}

export function inspectIndex(cwd) {
  const files = git(cwd, ['ls-files', '--cached', '-z'])
  const paths = files.filter(riskyFileName)
  const content = git(cwd, ['grep', '--cached', '--no-textconv', '-I', '-l', '-z', '-E',
    ...signatures.flatMap(pattern => ['-e', pattern]), '--'], true)
  return { count: files.length, warnings: [...new Set([...paths, ...content])] }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = inspectIndex(process.cwd())
  if (result.warnings.length) {
    console.error('공개 전에 다음 파일을 확인하세요. 환경 설정, 개인 키, 브라우저 프로필은 커밋에서 제외하세요.')
    for (const path of result.warnings) console.error(JSON.stringify(path))
    process.exitCode = 1
  } else {
    console.log('Git 인덱스 검사 완료 · 파일 ' + result.count + '개 · 경고 0건')
  }
}
