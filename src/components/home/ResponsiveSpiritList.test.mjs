import assert from 'node:assert/strict'
import { after, test } from 'node:test'

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { createServer } from 'vite'

const vite = await createServer({
  appType: 'custom',
  cacheDir: 'node_modules/.vite-concert-spirit-test',
  configFile: false,
  logLevel: 'silent',
  root: process.cwd(),
  server: { middlewareMode: true },
})
const { HomeSpiritChorusOrbit } = await vite.ssrLoadModule(
  '/src/components/home/HomeSpiritChorusOrbit.tsx',
)
const { HOME_CONTENT_DEFAULTS_V2 } = await vite.ssrLoadModule(
  '/src/constants/homeContentV2.ts',
)
const { resolveHomeContentForDevice, getHomeEditorFields } = await vite.ssrLoadModule('/src/lib/homeDeviceContent.ts')
const { resolveEnglishHomeCopy } = await vite.ssrLoadModule('/src/features/sample-language/sampleEnglishCopy.ts')
const { translateEnglish } = await vite.ssrLoadModule('/src/features/sample-language/englishRegistry.ts')
const { SampleLanguageContext } = await vite.ssrLoadModule('/src/features/sample-language/useSampleLanguage.ts')

after(async () => {
  await vite.close()
})

const wrapper = {
  ...HOME_CONTENT_DEFAULTS_V2.spiritWrapper,
  orbitEyebrow: '데스크톱 전용 상단 문구',
  orbitHeadline: '데스크톱 첫 줄\n데스크톱 둘째 줄',
  ctaLabel: '데스크톱 자세히',
  responsiveEyebrow: '편집한 반응형 상단 문구',
  responsiveTitle: '편집한 첫 줄\n편집한 둘째 줄',
  responsiveDescription: '편집한 소개 첫 줄\n편집한 소개 둘째 줄',
  responsiveCtaLabel: '편집한 정신 자세히',
  responsiveLabel1: '편집한 합창단 정신',
  responsiveLabel2: '편집한 연혁',
  responsiveLabel3: '편집한 공동체',
  responsiveLabel4: '편집한 입단과 후원',
  responsiveLabel5: '이전 다섯째 항목',
}

function renderAtWidth(width, content = wrapper, language = 'ko', display = {}) {
  const originalWindow = globalThis.window
  globalThis.window = {
    innerWidth: width,
    innerHeight: 900,
    ...display,
    matchMedia() {
      return {
        matches: false,
      }
    },
  }

  try {
    return renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(SampleLanguageContext, { value: {
          enabled: true, isSample: false, language, setLanguage() {}, href: path => path,
          translate: source => source, translateHome: value => value, translateData: value => value,
        } }, React.createElement(HomeSpiritChorusOrbit, { sections: [], wrapper: content })),
      ),
    )
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window
    } else {
      globalThis.window = originalWindow
    }
  }
}

test('the mobile and tablet poster has a localized caption and stays out of the accessibility tree', () => {
  for (const width of [390, 834]) {
    for (const [language, caption] of [
      ['ko', '오케스트라 뒤에서 악보를 들고 노래하는 합창단의 흑백 공연 장면'],
      ['en', 'A black-and-white still of the choir singing from scores behind the orchestra'],
    ]) {
      const html = renderAtWidth(width, wrapper, language)
      const image = html.match(/<div aria-hidden="true"><div[^>]*home-responsive-spirit__still[^>]*>(<img\b[^>]*>)/)?.[1]
      assert.ok(image?.includes('alt="' + caption + '"'))
      assert.ok(image.includes('src="' + wrapper.backgroundPosterUrl + '"'))
    }
    const custom = { ...wrapper, backgroundPosterUrl: '/replacement.webp', responsiveTitle: '새 영상 제목' }
    assert.match(renderAtWidth(width, custom), /<img\b[^>]*alt="새 영상 제목"/)
    assert.doesNotMatch(renderAtWidth(width, { ...wrapper, backgroundPosterUrl: '' }), /home-responsive-spirit__still/)
  }
})

for (const width of [390, 834, 1023, 1024]) {
  test(`${width}px에서는 CMS 반응형 문구와 네 정신 구간을 표시한다`, () => {
    const markup = renderAtWidth(width)

    assert.ok(markup.includes('편집한 반응형 상단 문구'))
    assert.ok(markup.includes('편집한 첫 줄\n편집한 둘째 줄'))
    assert.ok(markup.includes('편집한 소개 첫 줄\n편집한 소개 둘째 줄'))
    assert.ok(markup.includes('편집한 정신 자세히'))
    assert.equal(markup.match(/<li\b/g)?.length, 4)
    for (const label of [
      '편집한 합창단 정신',
      '편집한 연혁',
      '편집한 공동체',
      '편집한 입단과 후원',
    ]) {
      assert.ok(markup.includes(label), label)
    }
    assert.ok(!markup.includes('이전 다섯째 항목'))
    assert.match(markup, /href="\/spirit"/)
    assert.equal(markup.match(/<a\b/g)?.length, 1)
    assert.doesNotMatch(markup, /<video\b|role="tablist"|role="tabpanel"/)
    assert.ok(!markup.includes('데스크톱 첫 줄'))
  })
}

for (const [device, width] of [['mobile', 390], ['tablet', 834]]) {
  test(`${device} shows the Spirit page order in Korean and English`, () => {
    const retiredKey = `home.${device}.spiritWrapper.responsiveLabel5`
    const korean = resolveHomeContentForDevice({ [retiredKey]: '이전 다섯째 항목' }, device)
    const english = resolveEnglishHomeCopy(korean, {}, device, translateEnglish)
    assert.ok(!getHomeEditorFields(device).some(({ key }) => key === retiredKey))

    function listLabels(html) {
      return [...html.matchAll(/<li\b[^>]*>[\s\S]*?<\/span><span>([^<]+)<\/span><\/li>/g)].map(match => match[1])
    }
    assert.deepEqual(listLabels(renderAtWidth(width, korean.spiritWrapper)), ['합창단 정신', '이어 온 정신과 연혁', '함께 부르는 공동체', '입단과 후원'])
    assert.deepEqual(listLabels(renderAtWidth(width, english.spiritWrapper)), ['Our Spirit', 'Our Heritage', 'A community of voices', 'Joining and support'])
  })
}

for (const width of [1440]) {
  test(`${width}px에서는 반응형 CMS 변경이 기존 영상과 원형 정신 표현에 영향을 주지 않는다`, () => {
    const markup = renderAtWidth(width)

    assert.ok(markup.includes('데스크톱 전용 상단 문구'))
    assert.ok(markup.includes('데스크톱 첫 줄'))
    assert.ok(markup.includes('데스크톱 둘째 줄'))
    assert.ok(markup.includes('데스크톱 자세히'))
    assert.match(markup, /<video\b/)
    assert.equal(markup.match(/<button\b/g)?.length, 6)
    assert.equal(markup.match(/class="home-spirit-chorus-orbit__playback"/g)?.length, 1)
    assert.equal(markup.match(/aria-controls="home-spirit-chorus-orbit-detail"/g)?.length, 5)
    assert.ok(!markup.includes('편집한 첫 줄'))
    assert.ok(!markup.includes('편집한 합창단 정신'))
  })
}

test('large, tall and high-density desktops get the sharper film with the original as a fallback', () => {
  for (const [width, display] of [[1904, {}], [1440, { innerHeight: 940 }], [1440, { devicePixelRatio: 2 }]]) {
    const html = renderAtWidth(width, wrapper, 'ko', display)
    assert.match(html, /poster="[^"]*1440p\.webp"/)
    assert.deepEqual([...html.matchAll(/<source src="([^"]+)"/g)].map(m => m[1]), [
      '/videos/spirit/spirit-cinematic-orbit-1440p.mp4', wrapper.backgroundVideoUrl,
    ])
  }
  assert.doesNotMatch(renderAtWidth(1440), /1440p\./)
  for (const connection of [{ saveData: true }, { effectiveType: '3g' }]) {
    const html = renderAtWidth(1920, wrapper, 'ko', { navigator: { connection } })
    assert.doesNotMatch(html, /1440p\./)
    assert.ok(html.includes(wrapper.backgroundVideoUrl))
  }
})

test('the high-resolution variant never replaces custom CMS films or poster images', () => {
  const changed = { ...wrapper, backgroundPosterUrl: '/poster.webp', backgroundVideoUrl: '/custom.mp4' }
  const html = renderAtWidth(1920, changed)
  assert.doesNotMatch(html, /spirit-cinematic-orbit/)
  assert.ok(html.includes('poster="/poster.webp"') && html.includes('src="/custom.mp4"'))
  const posterOnly = renderAtWidth(1920, { ...wrapper, backgroundPosterUrl: '/poster.webp' })
  assert.ok(posterOnly.includes('1440p.mp4') && posterOnly.includes('poster="/poster.webp"'))
  for (const width of [390, 834]) assert.doesNotMatch(renderAtWidth(width, wrapper, 'ko', { devicePixelRatio: 3 }), /1440p\.|<video/)
})
