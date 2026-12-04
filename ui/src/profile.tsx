/**
 * The header's profile menu (spec profile-menu): the credit chip and the profile button open
 * one drop-down with the account summary and Buy AI credits, Wallet · Add money, Get Pro /
 * Manage Pro, Settings and Sign out. Menu button pattern (WAI-ARIA APG): aria-haspopup,
 * aria-expanded, role="menu" / "menuitem", roving focus with the arrow keys, Home / End,
 * Esc closes and gives focus back, Tab and a click outside close it.
 */
import { ChevronDown, Coins, Crown, LogIn, LogOut, Settings, Wallet } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import type { PortalTarget } from './api'
import type { T } from './i18n'
import { usePortal } from './portal'
import { C } from './theme'
import { credits } from './ui'

const MENU_ID = 'ps-profile-menu'
const EDGE = 8 // px kept free between the menu and the window's edges

function Avatar({ name, pro, size = 30 }: { name: string; pro: boolean; size?: number }) {
  return (
    <span className="ps-avatar-sm" style={{ width: size, height: size, background: C.blue, fontSize: size > 30 ? 18 : 14 }} aria-hidden>
      {name.slice(0, 1).toUpperCase()}
      {pro && <span className="ps-avatar-crown" data-testid="pro-crown"><Crown size={11} strokeWidth={2.6} /></span>}
    </span>
  )
}

export function ProfileMenu({ t, username, balance, onSettings, onSignOut }: {
  t: T
  username: string
  balance: number | null
  onSettings: () => void
  onSignOut: () => void
}) {
  const p = usePortal()
  const isPro = !!p?.isPro
  const [open, setOpen] = useState(false)
  const [align, setAlign] = useState<'right' | 'left'>('right')
  const wrapRef = useRef<HTMLSpanElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const returnTo = useRef<HTMLButtonElement | null>(null)
  const focusOnOpen = useRef<'first' | 'last'>('first')
  const n = balance == null ? '…' : credits(balance)

  const items = () => [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
  const focusAt = (i: number) => {
    const els = items()
    if (els.length) els[(i + els.length) % els.length]!.focus()
  }
  const show = (from: HTMLButtonElement | null, where: 'first' | 'last' = 'first') => {
    returnTo.current = from
    focusOnOpen.current = where
    setAlign('right')
    setOpen(true)
  }
  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) (returnTo.current ?? btnRef.current)?.focus()
  }, [])

  // Keep the menu inside the window: right-aligned under the button, or from its left edge when that does not fit.
  useLayoutEffect(() => {
    if (!open || !panelRef.current) return
    const r = panelRef.current.getBoundingClientRect()
    if (align === 'right' && r.left < EDGE) setAlign('left')
    else focusAt(focusOnOpen.current === 'first' ? 0 : -1)
  }, [open, align])

  // A click outside closes it.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      show(e.currentTarget, e.key === 'ArrowUp' ? 'last' : 'first')
    }
  }
  const onButtonClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (open) close(false)
    else show(e.currentTarget) // Enter and Space reach here too, as a click
  }
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const els = items()
    const i = els.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(i + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(i - 1) }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0) }
    else if (e.key === 'End') { e.preventDefault(); focusAt(-1) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true) }
    else if (e.key === 'Tab') setOpen(false) // focus moves on as usual
  }
  const buy = (to: PortalTarget) => {
    close(true)
    p?.open(to) // the one-time link; the watch (focus, every 15 s for 5 minutes) starts once it opens
  }
  const plan = isPro ? (p?.packageName ? t('profile.pro', { package: p.packageName }) : t('profile.proNoName')) : t('profile.free')

  return (
    <span className="ps-profile" ref={wrapRef}>
      <button type="button" className="ps-pill ps-credits ps-credit-chip" data-testid="credits-badge" aria-haspopup="menu" aria-expanded={open} aria-controls={MENU_ID}
        aria-label={t('profile.creditsChip', { n })} onClick={onButtonClick} onKeyDown={onButtonKey}
        style={{ background: C.yellow, color: C.onYellow, borderColor: C.yellow }}>
        <span className="ps-pill-ico" style={{ background: C.onYellow, color: C.yellow }} aria-hidden>
          <Coins size={14} />
        </span>
        <strong>{t('header.credits', { n })}</strong>
      </button>
      <button type="button" ref={btnRef} id="ps-profile-btn" className="ps-pill ps-profile-btn" data-testid="profile-btn" aria-haspopup="menu" aria-expanded={open}
        aria-controls={MENU_ID} onClick={onButtonClick} onKeyDown={onButtonKey}>
        <Avatar name={username} pro={isPro} />
        <span className="ps-profile-name">@{username}</span>
        {isPro && <span className="ps-sr"> · {t('profile.proSr')}</span>}
        <span className="ps-sr"> · {t('profile.menu')}</span>
        <ChevronDown size={16} aria-hidden className="ps-profile-caret" />
      </button>
      {open && (
        <div ref={panelRef} className={`ps-menu ps-menu-${align}`} data-testid="profile-menu" data-align={align}>
          <div className="ps-menu-head" data-testid="profile-summary">
            <Avatar name={username} pro={isPro} size={40} />
            <div style={{ minWidth: 0 }}>
              <div className="ps-menu-name">@{username}</div>
              <div className="ps-menu-sub" data-testid="profile-credits">{t('header.credits', { n })}</div>
              <div className="ps-menu-sub" data-testid="profile-plan">{plan}</div>
            </div>
          </div>
          <div role="menu" id={MENU_ID} ref={menuRef} aria-label={t('profile.menu')} onKeyDown={onMenuKey}>
            <button type="button" role="menuitem" tabIndex={-1} className="ps-menu-item" data-testid="menu-credits" onClick={() => buy('credits')}>
              <Coins size={18} aria-hidden /> {t('portal.buyCredits')}
            </button>
            <button type="button" role="menuitem" tabIndex={-1} className="ps-menu-item" data-testid="menu-topup" onClick={() => buy('topup')}>
              <Wallet size={18} aria-hidden /> {t('profile.topup')}
            </button>
            <button type="button" role="menuitem" tabIndex={-1} className="ps-menu-item" data-testid="menu-pro" onClick={() => buy('pro')}>
              <Crown size={18} aria-hidden /> {isPro ? t('profile.managePro') : t('portal.getPro')}
            </button>
            <button type="button" role="menuitem" tabIndex={-1} className="ps-menu-item" data-testid="menu-settings" onClick={() => { close(false); onSettings() }}>
              <Settings size={18} aria-hidden /> {t('header.settings')}
            </button>
            <div role="separator" className="ps-menu-sep" />
            <button type="button" role="menuitem" tabIndex={-1} className="ps-menu-item" data-testid="menu-signout" onClick={() => { close(false); onSignOut() }}>
              <LogOut size={18} aria-hidden /> {t('settings.signOut')}
            </button>
          </div>
        </div>
      )}
    </span>
  )
}

/** Signed out: the profile button is "Sign in" and opens Settings → Petiht account. */
export function SignInButton({ t, onClick }: { t: T; onClick: () => void }) {
  return (
    <button type="button" id="ps-signin-btn" className="ps-pill ps-profile-btn" data-testid="signin-btn" aria-controls="ps-settings" onClick={onClick}>
      <span className="ps-pill-ico" style={{ background: C.blue, color: '#fff' }} aria-hidden><LogIn size={15} /></span>
      <span className="ps-profile-name">{t('setup.signIn')}</span>
    </button>
  )
}
