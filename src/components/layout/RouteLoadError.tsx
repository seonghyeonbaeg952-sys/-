import { useEffect } from 'react'
import { useRouteError } from 'react-router'
import { Button } from '../common/Button'

// Only retry a rejected route import. Optional background imports must never
// reload a working page, and ordinary render errors should stay on this screen.
const failedImport = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css for/i

export function RouteLoadError() {
  const error = useRouteError()
  const english = new URLSearchParams(window.location.search).get('lang') === 'en'

  useEffect(() => {
    if (error instanceof Error && failedImport.test(error.message)) {
      // The same early startup guard also handles a missing application entry.
      window.dispatchEvent(new Event('smyc:module-error'))
    }
  }, [error])

  return (
    <main className="route-loading-screen" lang={english ? 'en' : 'ko'}>
      <div className="route-loading-screen__content">
        <h1 role="alert">{english ? 'We couldn’t load this page.' : '페이지를 불러오지 못했습니다.'}</h1>
        <p>{english ? 'Check your connection and try again.' : '인터넷 연결을 확인한 후 다시 시도해 주세요.'}</p>
        <Button focusTone="dark" variant="secondary" onClick={() => window.location.reload()}>
          {english ? 'Reload page' : '다시 불러오기'}
        </Button>
      </div>
    </main>
  )
}
