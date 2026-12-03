/**
 * Three catalogs with the same keys (checked by tests/test_ui_source.py). English is the
 * source and the default. Kreyòl and French were written during this build and are
 * marked in the README as waiting for a native speaker's review.
 * `{name}` placeholders are filled by `t(key, {name: value})`.
 */
import en from './i18n/en.json'
import fr from './i18n/fr.json'
import ht from './i18n/ht.json'
import type { Lang } from './api'

export const LANGS: Lang[] = ['en', 'ht', 'fr']
export const LANG_NAMES: Record<Lang, string> = { en: 'English', ht: 'Kreyòl', fr: 'Français' }
export type MessageKey = keyof typeof en
const CATALOGS: Record<Lang, Record<string, string>> = { en, ht, fr }

export type T = (key: MessageKey, vars?: Record<string, string | number>) => string

export function translator(lang: Lang): T {
  const cat = CATALOGS[lang] ?? en
  return (key, vars) => {
    let s = cat[key] ?? en[key] ?? key
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
    return s
  }
}

/** A plain-words message for an error code, or the backend's own text (Petiht's words). */
export function errorText(t: T, code: string, message: string): string {
  const key = `err.${code}` as MessageKey
  if (key in en) return t(key)
  return message || t('err.ERROR')
}
