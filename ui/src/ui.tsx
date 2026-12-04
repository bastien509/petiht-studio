/** Small shared pieces: fields, drop zone, prompt box, choice cards, price card, notices. */
import { AlertTriangle, CheckCircle2, ImagePlus, Loader2, Maximize2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react'
import type { Quote } from './api'
import { C } from './theme'
import type { T } from './i18n'
import { Lightbox } from './lightbox'

/** A section card in the look in use (read at render time: the Halloween look can be switched on). */
export function section(): CSSProperties {
  return {
    background: C.panel,
    border: `1px solid ${C.frame}`,
    borderRadius: 14,
    padding: 18,
    // The Halloween frames glow a little (C.frame is the plain border on Petiht's own look).
    boxShadow: C.frame === C.border ? undefined : '0 0 18px rgba(255, 120, 20, 0.16), inset 0 0 30px rgba(0, 0, 0, 0.35)',
  }
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string, hintId?: string) => ReactNode }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div style={{ display: 'grid', gap: 4, marginBottom: 12 }}>
      <label htmlFor={id} style={{ fontWeight: 600 }}>
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <div id={hintId} style={{ color: C.muted, fontSize: 13 }}>
          {hint}
        </div>
      )}
    </div>
  )
}

export function Notice({ tone, children }: { tone: 'warn' | 'ok' | 'info'; children: ReactNode }) {
  const Icon = tone === 'ok' ? CheckCircle2 : AlertTriangle
  return (
    <div
      role={tone === 'warn' ? 'alert' : 'status'}
      style={{
        display: 'flex',
        gap: 10,
        alignItems: 'flex-start',
        padding: '10px 12px',
        borderRadius: 10,
        background: C.panel2,
        borderLeft: `4px solid ${tone === 'ok' ? C.ok : C.yellow}`,
        color: C.text,
      }}
    >
      {tone !== 'info' && <Icon size={18} color={tone === 'ok' ? C.ok : C.yellow} aria-hidden style={{ flex: 'none', marginTop: 2 }} />}
      <div>{children}</div>
    </div>
  )
}

export function Spinner({ label }: { label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <Loader2 size={16} aria-hidden style={{ animation: 'ps-spin 1s linear infinite' }} />
      {label}
      <style>{'@keyframes ps-spin { to { transform: rotate(360deg) } }'}</style>
    </span>
  )
}

/** Object URLs for the chosen files (this computer only), revoked when the files change (R16.3). */
function useFileUrls(files: File[]): Map<File, string> {
  const [urls, setUrls] = useState<Map<File, string>>(new Map())
  useEffect(() => {
    const m = new Map(files.map((f) => [f, URL.createObjectURL(f)] as const))
    setUrls(m)
    return () => m.forEach((u) => URL.revokeObjectURL(u))
  }, [files])
  return urls
}

export function fileSize(bytes: number): string {
  const nf = (n: number, d: number) => n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d })
  return bytes >= 1024 * 1024 ? `${nf(bytes / 1048576, 1)} MB` : `${nf(Math.max(1, Math.round(bytes / 1024)), 0)} KB`
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified

/**
 * Dashed drop zone with a preview of what was chosen (R16).
 * Empty: the dashed zone (Enter or Space opens the picker). One photo: a sharp thumbnail
 * (contain, rounded, dark), name, size, Replace, Remove. Several: count, a grid of small
 * thumbnails with a Remove each, Add more, Remove all.
 */
export function DropZone({
  t,
  label,
  multiple = false,
  folder = false,
  files,
  onFiles,
}: {
  t: T
  label: string
  multiple?: boolean
  folder?: boolean
  files: File[]
  onFiles: (f: File[]) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const id = useId()
  const urls = useFileUrls(files)
  const appendRef = useRef(false)
  const pick = (list: FileList | null) => {
    const chosen = Array.from(list ?? []).filter((f) => /^image\/(jpeg|png|gif|webp)$/.test(f.type))
    if (!multiple) return chosen[0] ? onFiles([chosen[0]]) : undefined
    if (chosen.length === 0) return
    const base = appendRef.current ? files : []
    appendRef.current = false
    onFiles([...base, ...chosen.filter((c) => !base.some((b) => sameFile(b, c)))])
  }
  const open = (append = false) => {
    appendRef.current = append
    if (input.current) input.current.value = ''
    input.current?.click()
  }
  const dropHandlers = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setOver(false)
      appendRef.current = multiple && files.length > 0
      pick(e.dataTransfer.files)
    },
  }
  const one = files.length === 1 ? files[0]! : null
  const [big, setBig] = useState<number | null>(null)
  const bigFile = big != null ? files[big] : undefined
  const zoom = (f: File, i: number, style: CSSProperties, testid?: string) =>
    urls.get(f) ? (
      <button type="button" className="ps-zoom" onClick={() => setBig(i)} aria-label={t('drop.viewOf', { name: f.name })} title={t('drop.view')} style={{ flex: 'none' }}>
        <img src={urls.get(f)} alt={t('drop.previewOf', { name: f.name })} className="ps-thumb" style={style} data-testid={testid} />
        <span className="ps-zoom-tag" aria-hidden><Maximize2 size={14} /></span>
      </button>
    ) : null
  return (
    <div style={{ display: 'grid', gap: 8, marginBottom: 12 }} data-testid="dropzone" data-count={files.length}>
      {files.length === 0 ? (
        <div
          role="button"
          tabIndex={0}
          aria-describedby={`${id}-d`}
          aria-label={label}
          className="ps-drop"
          data-over={over}
          onClick={() => open()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              open()
            }
          }}
          {...dropHandlers}
        >
          <ImagePlus size={26} color={C.yellow} aria-hidden />
          <div style={{ fontWeight: 600, color: C.text, marginTop: 6 }}>{label}</div>
          <div id={`${id}-d`} style={{ fontSize: 13 }}>{t('drop.hint')}</div>
        </div>
      ) : one ? (
        <div className="ps-drop" data-over={over} {...dropHandlers} style={{ cursor: 'default', textAlign: 'left', display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', borderStyle: 'solid' }} data-testid="drop-single">
          {zoom(one, 0, { width: 'min(260px, 100%)', height: 190 }, 'drop-thumb')}
          <div style={{ flex: '1 1 180px', minWidth: 0 }}>
            <div style={{ fontWeight: 600, color: C.text }}>{label}</div>
            <div style={{ color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={one.name} data-testid="drop-name">{one.name}</div>
            <div style={{ color: C.muted, fontSize: 13 }} data-testid="drop-size">{fileSize(one.size)}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <button type="button" className="ps-btn" onClick={() => open()} aria-label={t('drop.replaceOf', { name: one.name })}>{t('drop.replace')}</button>
              <button type="button" className="ps-btn" onClick={() => onFiles([])} aria-label={t('drop.removeOf', { name: one.name })}>{t('drop.remove')}</button>
              {multiple && <button type="button" className="ps-btn" onClick={() => open(true)}>{t('drop.addMore')}</button>}
            </div>
          </div>
        </div>
      ) : (
        <div className="ps-drop" data-over={over} {...dropHandlers} style={{ cursor: 'default', textAlign: 'left', borderStyle: 'solid' }} data-testid="drop-grid">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ fontWeight: 600, color: C.text, flex: '1 1 auto' }} aria-live="polite" data-testid="drop-count">{t('drop.count', { n: files.length })}</div>
            <button type="button" className="ps-btn" onClick={() => open(true)}>{t('drop.addMore')}</button>
            <button type="button" className="ps-btn" onClick={() => onFiles([])}>{t('drop.removeAll')}</button>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))' }}>
            {files.map((f, i) => (
              <li key={`${f.name}-${f.size}-${f.lastModified}-${i}`} style={{ position: 'relative' }} data-testid="drop-cell" title={`${f.name} · ${fileSize(f.size)}`}>
                {zoom(f, i, { width: '100%', aspectRatio: '1 / 1' })}
                <button type="button" className="ps-x" onClick={() => onFiles(files.filter((x) => x !== f))} aria-label={t('drop.removeOf', { name: f.name })}>
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {bigFile && (
        <Lightbox
          t={t}
          title={bigFile.name}
          src={urls.get(bigFile) ?? null}
          position={files.length > 1 ? `${big! + 1} / ${files.length}` : undefined}
          footer={fileSize(bigFile.size)}
          onPrev={files.length > 1 ? () => setBig((b) => ((b ?? 0) - 1 + files.length) % files.length) : undefined}
          onNext={files.length > 1 ? () => setBig((b) => ((b ?? 0) + 1) % files.length) : undefined}
          onClose={() => setBig(null)}
        />
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple={multiple} hidden onChange={(e) => pick(e.target.files)} data-testid="drop-input" />
      {folder && (
        <>
          <input
            ref={folderInput}
            type="file"
            hidden
            multiple
            // @ts-expect-error: non-standard attribute for picking a whole folder (Chrome, Edge)
            webkitdirectory=""
            onChange={(e) => pick(e.target.files)}
          />
          <div>
            <button type="button" className="ps-link" onClick={() => folderInput.current?.click()}>
              {t('drop.folder')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function PromptBox({
  label,
  value,
  onChange,
  counter,
  over,
  placeholder,
  rows = 3,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  counter: string
  over: boolean
  placeholder?: string
  rows?: number
}) {
  const id = useId()
  return (
    <div style={{ display: 'grid', gap: 4, marginBottom: 12 }}>
      <label htmlFor={id} style={{ fontWeight: 600 }}>
        {label}
      </label>
      <textarea
        id={id}
        className="ps-input"
        rows={rows}
        value={value}
        placeholder={placeholder}
        aria-describedby={`${id}-c`}
        aria-invalid={over}
        onChange={(e) => onChange(e.target.value)}
        style={{ resize: 'vertical' }}
      />
      <div id={`${id}-c`} aria-live="polite" style={{ fontSize: 13, color: over ? C.yellow : C.muted, fontWeight: over ? 700 : 400, textAlign: 'right' }}>
        {counter}
      </div>
    </div>
  )
}

/** A radio group of cards. Arrow keys move the choice, like native radios. */
export function ChoiceCards<V extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: V
  options: { value: V; label: string }[]
  onChange: (v: V) => void
}) {
  const id = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const move = (i: number) => {
    const n = (i + options.length) % options.length
    onChange(options[n]!.value)
    refs.current[n]?.focus()
  }
  return (
    <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
      <div id={id} style={{ fontWeight: 600 }}>
        {label}
      </div>
      <div role="radiogroup" aria-labelledby={id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o, i) => (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            tabIndex={o.value === value ? 0 : -1}
            className="ps-card-choice"
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                e.preventDefault()
                move(i + 1)
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                e.preventDefault()
                move(i - 1)
              }
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId()
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 12 }}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, accentColor: C.yellow }} />
      <label htmlFor={id}>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {hint && <span style={{ display: 'block', color: C.muted, fontSize: 13 }}>{hint}</span>}
      </label>
    </div>
  )
}

export function credits(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

/** The light price card: Petiht's price, with Haiti blue accents. */
export function PriceCard({ t, quote, loading, count = 1 }: { t: T; quote: Quote | null; loading: boolean; count?: number }) {
  return (
    <div
      className="ps-on-light"
      aria-live="polite"
      data-testid="price-card"
      style={{ background: C.light, color: C.onLight, borderRadius: 10, padding: '10px 14px', borderLeft: `6px solid ${C.blue}`, marginBottom: 12 }}
    >
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: C.blue }}>{t('price.title')}</div>
      {loading || !quote ? (
        <div>{loading ? t('price.loading') : t('price.none')}</div>
      ) : count > 1 ? (
        <div style={{ fontSize: 16 }}>
          <strong style={{ color: C.blue }}>{t('price.batch', { n: count, price: credits(quote.credits) })}</strong>
          {quote.usd != null && <span> · {t('price.usdEach', { usd: quote.usd.toFixed(2) })}</span>}
        </div>
      ) : (
        <div style={{ fontSize: 16 }}>
          <strong style={{ color: C.blue }}>{t('price.credits', { price: credits(quote.credits) })}</strong>
          {quote.usd != null && <span> · ${quote.usd.toFixed(2)}</span>}
        </div>
      )}
      <div style={{ fontSize: 12 }}>{t('price.note')}</div>
    </div>
  )
}
