/**
 * Bundle entry (`ui.entry` = dist/index.mjs): the Kiro Crew AppHost lazy-imports this
 * module and renders its default export as the app's page.
 */
import { activeLocale, useAppApi } from '@kirocrew/app-sdk'
import { useMemo } from 'react'
import { studioApi, type Lang } from './api'
import StudioPage from './StudioPage'

function hostLang(): Lang {
  try {
    const l = activeLocale().slice(0, 2).toLowerCase()
    return l === 'fr' || l === 'ht' ? l : 'en'
  } catch {
    return 'en'
  }
}

export default function PetihtStudio() {
  const api = useAppApi()
  const studio = useMemo(() => studioApi(api), [api])
  return <StudioPage studio={studio} initialLang={hostLang()} />
}
