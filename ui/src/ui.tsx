/** Small shared pieces: fields, drop zone, prompt box, choice cards, price card, notices. */
import { AlertTriangle, CheckCircle2, ImagePlus, Loader2 } from 'lucide-react'
import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Quote } from './api'
import { C } from './theme'
import type { T } from './i18n'

export const SECTION: CSSProperties = {
  background: C.panel,
  border: `1px solid ${C.border}`,
  borderRadius: 14,
  padding: 18,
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

/** Dashed drop zone. Keyboard: Enter or Space opens the file picker. */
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
  const pick = (list: FileList | null) => {
    const all = Array.from(list ?? []).filter((f) => /^image\/(jpeg|png|gif|webp)$/.test(f.type))
    onFiles(multiple ? all : all.slice(0, 1))
  }
  return (
    <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
      <div
        role="button"
        tabIndex={0}
        aria-describedby={`${id}-d`}
        aria-label={label}
        className="ps-drop"
        data-over={over}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            input.current?.click()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          pick(e.dataTransfer.files)
        }}
      >
        <ImagePlus size={26} color={C.yellow} aria-hidden />
        <div style={{ fontWeight: 600, color: C.text, marginTop: 6 }}>{label}</div>
        <div id={`${id}-d`} style={{ fontSize: 13 }}>
          {files.length === 0 ? t('drop.hint') : files.length === 1 ? files[0]!.name : t('drop.count', { n: files.length })}
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple={multiple} hidden onChange={(e) => pick(e.target.files)} />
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
