import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, test } from 'node:test'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({ appType: 'custom', configFile: false, plugins: [react()], logLevel: 'silent', server: { middlewareMode: true } })
const { JoinOpenScoreCTA } = await vite.ssrLoadModule('/src/components/home/JoinOpenScoreCTA.tsx')
after(() => vite.close())

test('phone and tablet step numbers stay together while long labels can wrap', async () => {
  const css = await readFile(new URL('../../styles/home-responsive-about-join.css', import.meta.url), 'utf8')
  const stepRules = [...css.matchAll(/\.responsive-join__steps li\s*\{([^}]+)\}/g)]
  const numberRules = [...css.matchAll(/\.responsive-join__step-number\s*\{([^}]+)\}/g)]
  const columns = stepRules.map(match => match[1].match(/grid-template-columns:\s*([^;]+)/)?.[1]).filter(Boolean)
  assert.deepEqual(columns, ['minmax(1.5em, max-content) minmax(0, 1fr)'])
  assert.match(numberRules.map(match => match[1]).join('\n'), /white-space:\s*nowrap;/)
})

test('CMS recruitment target reaches the responsive home fact', () => {
  const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(JoinOpenScoreCTA, { presentation: 'figma-open-score', joinInfo: { target: '초등 고학년\n중학생' } })))
  assert.match(html, /초등 고학년 · 중학생/)
  // Desktop keeps the current reference group wording.
  assert.match(html, /유소년반 · 청소년반 · 대학부/)
})
