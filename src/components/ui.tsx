import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router'
import { signedPct, signedYen, yen } from '../lib/format'
import type { Change } from '../lib/calc'
import { errorMessage, setLateErrorListener, type SaveResult } from '../lib/store'
import type { Visibility } from '../lib/types'
import { Back, NavIcon, Plus } from './icons'

// ---- 通知・確認 ----
interface ConfirmOptions { title: string; body?: string; ok?: string; danger?: boolean }
interface Feedback {
  toast: (message: string, error?: boolean) => void
  confirm: (o: ConfirmOptions) => Promise<boolean>
}
const FeedbackCtx = createContext<Feedback | null>(null)
export const useFeedback = () => useContext(FeedbackCtx)!

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [ask, setAsk] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const timer = useRef(0)

  const toast = useCallback((text: string, error = false) => {
    clearTimeout(timer.current)
    setMessage({ text, error })
    timer.current = window.setTimeout(() => setMessage(null), error ? 6000 : 2800)
  }, [])
  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), [])
  useEffect(() => { setLateErrorListener((m) => toast(m, true)) }, [toast])
  useEffect(() => { if (ask) dialog.current?.showModal() }, [ask])
  const answer = (v: boolean) => { ask?.resolve(v); setAsk(null) }
  const value = useMemo(() => ({ toast, confirm }), [toast, confirm])

  return (
    <FeedbackCtx.Provider value={value}>
      {children}
      <div role="status" aria-live="polite">{message && <div className={`toast${message.error ? ' error' : ''}`}>{message.text}</div>}</div>
      {ask && (
        <dialog ref={dialog} className="confirm" onCancel={(e) => { e.preventDefault(); answer(false) }}>
          <h2>{ask.title}</h2>
          {ask.body && <p>{ask.body}</p>}
          <div className="acts">
            <button className="btn white" onClick={() => answer(false)}>キャンセル</button>
            <button className={`btn${ask.danger ? ' del' : ''}`} onClick={() => answer(true)}>{ask.ok ?? 'OK'}</button>
          </div>
        </dialog>
      )}
    </FeedbackCtx.Provider>
  )
}

/** 保存・削除の共通処理。二重送信を防ぎ、結果を必ず知らせる */
export function useAction() {
  const { toast } = useFeedback()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const run = useCallback(async (fn: () => Promise<SaveResult>, done: string): Promise<boolean> => {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      const r = await fn()
      toast(r === 'queued' ? '端末に保存しました。通信できしだい自動で送信します。' : done)
      return true
    } catch (e) {
      console.error(e)
      toast(errorMessage(e), true)
      return false
    } finally {
      lock.current = false
      setBusy(false)
    }
  }, [toast])
  return { busy, run }
}

// ---- 画面の骨組み ----
export function Header({ title, home, children }: { title: string; home?: boolean; children?: ReactNode }) {
  return <header className={`header${home ? ' home' : ''}`}><h1>{title}</h1>{children}</header>
}
/** 直接開かれて戻り先が無いときは fallback へ */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  const { key } = useLocation()
  return useCallback(() => (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1)), [key, navigate, fallback])
}
export function BackHeader({ title, fallback }: { title: string; fallback: string }) {
  const back = useGoBack(fallback)
  return <header className="header back"><button className="icon-btn" aria-label="戻る" onClick={back}><Back /></button><h1>{title}</h1></header>
}
export function Tabs<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={k === value} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  )
}
/** タブの状態を URL に持たせる（詳細画面から戻ったときに保たれる） */
export function useQueryState<T extends string>(name: string, allowed: readonly T[], initial: T): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get(name) as T
  const set = (v: T) => setParams((p) => { p.set(name, v); return p }, { replace: true })
  return [allowed.includes(raw) ? raw : initial, set]
}
export function Pick<T extends string>({ items, value, onChange, small }: { items: [T, string][]; value: T; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className={small ? 'pill' : 'seg'} role="group">
      {items.map(([k, label]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  )
}
export const VIS_ITEMS: [Visibility, string][] = [['private', '個人'], ['shared', '共有']]

const NAV = [
  ['/', 'ホーム', NavIcon.home], ['/finance', '家計', NavIcon.finance], ['/assets', '資産', NavIcon.assets],
  ['/simulation', 'シミュレーション', NavIcon.simulation], ['/settings', 'その他', NavIcon.more],
] as const
export function BottomNav() {
  return (
    <nav className="nav" aria-label="メインメニュー">
      {NAV.map(([to, label, icon]) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
          {({ isActive }) => <>{icon(isActive)}{label}</>}
        </NavLink>
      ))}
    </nav>
  )
}
export function Fab({ label, to }: { label: string; to: string }) {
  const navigate = useNavigate()
  return <button className="fab" onClick={() => navigate(to)}><Plus />{label}</button>
}

// ---- 表示部品 ----
export function Money({ value, size = 'sm', className = '' }: { value: number; size?: 'xl' | 'lg' | 'md' | 'sm'; className?: string }) {
  const s = yen(value)
  return <span className={`num ${size}${s.length > 11 ? ' long' : ''} ${className}`}>{s}</span>
}
export function ChangeText({ value, label = '前月比', digits }: { value: Change | null; label?: string; digits?: number }) {
  if (!value) return <p className="sub">{label} —</p>
  return (
    <p className="sub">{label}{label && ' '}
      <span className={`num ${value.diff < 0 ? 'down' : 'up'}`}>{signedYen(value.diff)}{value.pct !== null && `（${signedPct(value.pct, digits)}）`}</span>
    </p>
  )
}
export function Bar({ value, thin, over }: { value: number; thin?: boolean; over?: boolean }) {
  const w = Math.min(100, Math.max(0, value))
  return <div className={`bar${thin ? ' thin' : ''}${over ? ' over' : ''}`} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${w}%` }} /></div>
}
export function Empty({ title, children, action, to }: { title: string; children?: ReactNode; action?: string; to?: string }) {
  const navigate = useNavigate()
  return (
    <div className="empty"><b>{title}</b>{children && <p>{children}</p>}
      {action && to && <button className="btn" onClick={() => navigate(to)}>{action}</button>}
    </div>
  )
}
export const Loading = ({ label = '読み込み中…' }: { label?: string }) => <div className="center"><div className="spinner" /><p className="sub">{label}</p></div>

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="sheet" onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === ref.current) onClose() }}>
      <h2>{title}</h2>{children}
    </dialog>
  )
}
