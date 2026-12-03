/**
 * A large viewer for one picture or video: dark backdrop, the media as big as the window
 * allows, a title bar with actions, and Previous / Next when there is a list.
 * Keyboard: Esc closes, Left / Right move, Tab stays inside (aria-modal).
 * The caller gives a blob URL or a local object URL: never a Petiht URL (security.md 4).
 */
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { C } from './theme'
import type { T } from './i18n'
import { Spinner } from './ui'

export function Lightbox({
  t,
  title,
  src,
  video = false,
  loading = false,
  error,
  actions,
  footer,
  stage,
  position,
  onPrev,
  onNext,
  onClose,
}: {
  t: T
  title: string
  src: string | null
  video?: boolean
  loading?: boolean
  error?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  /** Custom content for the stage instead of the media (the archive's before/after slider). */
  stage?: ReactNode
  /** "3 / 12", shown next to the title when browsing a list. */
  position?: string
  onPrev?: () => void
  onNext?: () => void
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(e.target.tagName)
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowLeft' && onPrev && !typing) {
        e.preventDefault()
        onPrev()
      } else if (e.key === 'ArrowRight' && onNext && !typing) {
        e.preventDefault()
        onNext()
      } else if (e.key === 'Tab') {
        const els = boxRef.current ? [...boxRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), video, a[href], [tabindex]:not([tabindex="-1"])')] : []
        if (els.length === 0) return
        const first = els[0]!
        const last = els[els.length - 1]!
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, onPrev, onNext])

  const arrow = (side: 'left' | 'right', onClick: () => void, label: string) => (
    <button type="button" className="ps-lb-arrow" onClick={onClick} aria-label={label} style={{ [side]: 12 }}>
      {side === 'left' ? <ChevronLeft size={26} aria-hidden /> : <ChevronRight size={26} aria-hidden />}
    </button>
  )
  return (
    <div className="ps-lb" data-testid="lightbox-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="ps-lb-h" data-testid="lightbox" className="ps-lb-box">
        <div className="ps-lb-bar">
          <h2 id="ps-lb-h" className="ps-lb-title">
            {title}
            {position && <span style={{ color: C.muted, fontWeight: 500, marginLeft: 8, fontSize: 13 }}>{position}</span>}
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {actions}
            <button ref={closeRef} type="button" className="ps-btn" onClick={onClose} aria-label={t('preview.close')} data-testid="lightbox-close">
              <X size={16} aria-hidden /> {t('preview.closeShort')}
            </button>
          </div>
        </div>
        <div className="ps-lb-stage">
          {stage ? (
            stage
          ) : src ? (
            video ? (
              <video src={src} controls autoPlay playsInline className="ps-lb-media" aria-label={title} data-testid="lightbox-video" />
            ) : (
              <img src={src} alt={title} className="ps-lb-media" data-testid="lightbox-img" />
            )
          ) : error ? (
            <div style={{ maxWidth: 520 }}>{error}</div>
          ) : (
            loading && <Spinner label={t('loading')} />
          )}
          {onPrev && arrow('left', onPrev, t('preview.prev'))}
          {onNext && arrow('right', onNext, t('preview.next'))}
        </div>
        {footer && <div style={{ padding: '10px 16px 14px', color: C.muted }}>{footer}</div>}
      </div>
    </div>
  )
}
