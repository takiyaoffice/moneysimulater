import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Calendar, Next, Prev } from './icons'
import { addMonths, dateLabel, isMonth, monthLabel } from '../lib/format'

export function Field({ label, error, note, children }: { label: string; error?: string; note?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="field"><label htmlFor={id}>{label}</label>{children(id)}
      {error && <p className="err" role="alert">{error}</p>}{note && <p className="note">{note}</p>}
    </div>
  )
}
export function TextField({ label, value, onChange, placeholder, error, max = 100, note }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; error?: string; max?: number; note?: ReactNode
}) {
  return <Field label={label} error={error} note={note}>{(id) => <input id={id} className="input" value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}</Field>
}
export function MemoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Field label="メモ">{(id) => <textarea id={id} className="input" value={value} maxLength={2000} placeholder="メモを入力（任意）" onChange={(e) => onChange(e.target.value)} />}</Field>
}

const digits = (s: string) => s.normalize('NFKC').replace(/\D/g, '')

/** 3 桁区切りで表示しながら整数を入力する。途中を編集してもカーソルが飛ばない */
export function AmountInput({ id, value, onChange, signed, label }: {
  id?: string; value: number; onChange: (v: number) => void; signed?: boolean; label?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  const [negative, setNegative] = useState(value < 0)
  const abs = Math.abs(value)
  const neg = value === 0 ? negative : value < 0
  const text = abs === 0 ? '' : abs.toLocaleString('ja-JP')

  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return
    let left = caret.current
    let pos = text.length
    // 末尾から数えて同じ桁数の位置へ戻す
    while (left > 0 && pos > 0) { pos--; if (text[pos] !== ',') left-- }
    ref.current.setSelectionRange(pos, pos)
    caret.current = null
  })
  return (
    <div className="affix">
      {signed && (
        <button type="button" className="sign" aria-label={neg ? '減少（タップで増加に変更）' : '増加（タップで減少に変更）'}
          onClick={() => { setNegative(!neg); if (abs) onChange(neg ? abs : -abs) }}>{neg ? '−' : '＋'}</button>
      )}
      <span aria-hidden="true">¥</span>
      <input ref={ref} id={id} aria-label={label} inputMode="numeric" autoComplete="off" placeholder="0" value={text}
        onChange={(e) => {
          const el = e.target
          caret.current = digits(el.value.slice(el.selectionStart ?? el.value.length)).length
          const n = Number(digits(el.value).slice(0, 12))
          onChange(neg ? -n : n)
        }} />
    </div>
  )
}
export function AmountField({ label, error, note, ...rest }: { label: string; value: number; onChange: (v: number) => void; error?: string; note?: ReactNode; signed?: boolean }) {
  return <Field label={label} error={error} note={note}>{(id) => <AmountInput id={id} {...rest} />}</Field>
}
export function PercentField({ label, value, onChange, note }: { label: string; value: number; onChange: (v: number) => void; note?: ReactNode }) {
  const [text, setText] = useState(value ? String(value) : '')
  return (
    <Field label={label} note={note}>{(id) => (
      <div className="affix">
        <input id={id} inputMode="decimal" placeholder="0" value={text} onChange={(e) => {
          const t = e.target.value.normalize('NFKC').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 5)
          setText(t)
          onChange(Math.min(50, Number(t) || 0))
        }} onBlur={() => setText(value ? String(value) : '')} /><span>%</span>
      </div>
    )}</Field>
  )
}
export function DateField({ label, value, onChange, max, min, type = 'date', error, note }: {
  label: string; value: string; onChange: (v: string) => void; max?: string; min?: string; type?: 'date' | 'month'; error?: string; note?: ReactNode
}) {
  return (
    <Field label={label} error={error} note={note}>{(id) => (
      <div className="pick"><input id={id} type={type} className="input" value={value} max={max} min={min} onChange={(e) => onChange(e.target.value)} />
        <span aria-hidden="true" className={`shown${value ? '' : ' none'}`}>{!value ? '選んでください' : type === 'month' ? monthLabel(value) : dateLabel(value)}</span><Calendar /></div>
    )}</Field>
  )
}
export function Chips({ items, value, onPick }: { items: string[]; value: string; onPick: (v: string) => void }) {
  return <div className="chips">{items.map((x) => <button type="button" key={x} aria-pressed={x === value} onClick={() => onPick(x)}>{x}</button>)}</div>
}
export function MonthPicker({ month, max, onChange }: { month: string; max: string; onChange: (m: string) => void }) {
  return (
    <div className="month">
      <div><button type="button" className="icon-btn" aria-label="前の月" onClick={() => onChange(addMonths(month, -1))}><Prev /></button></div>
      <strong>{monthLabel(month)}</strong>
      <div>
        <button type="button" className="icon-btn" aria-label="次の月" disabled={month >= max} onClick={() => onChange(addMonths(month, 1))}><Next /></button>
        <label className="icon-btn"><Calendar />
          <input type="month" aria-label="年月を選ぶ" value={month} max={max}
            onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* 未対応ブラウザは標準動作に任せる */ } }}
            onChange={(e) => { if (isMonth(e.target.value) && e.target.value <= max) onChange(e.target.value) }} />
        </label>
      </div>
    </div>
  )
}
export function DraftBanner({ show, onDiscard }: { show: boolean; onDiscard: () => void }) {
  return show ? <div className="banner"><span>入力途中の内容を復元しました</span><button type="button" className="link" onClick={onDiscard}>破棄</button></div> : null
}
