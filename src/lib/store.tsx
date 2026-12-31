import { onAuthStateChanged, type User } from 'firebase/auth'
import {
  collection, doc, onSnapshot, serverTimestamp, Timestamp, writeBatch, type DocumentData, type DocumentSnapshot,
} from 'firebase/firestore'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_EXPENSE, DEFAULT_INCOME } from './constants'
import { auth, db } from './firebase'
import type { AppData, Entity, Input, Profile, WritableCollection } from './types'

const COLLECTIONS = [
  'monthlyFinances', 'budgets', 'assets', 'liabilities', 'lifeEvents', 'simulationScenarios', 'giftSenders', 'gifts', 'backups',
] as const satisfies readonly (keyof AppData)[]

function fromSnapshot<T>(snap: DocumentSnapshot<DocumentData>): T {
  const data = snap.data({ serverTimestamps: 'estimate' })!
  const out: Record<string, unknown> = { id: snap.id }
  for (const [k, v] of Object.entries(data)) out[k] = v instanceof Timestamp ? v.toDate() : v
  return out as T
}

// ---- 認証 ----
export function useAuthUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => onAuthStateChanged(auth, setUser), [])
  return user
}

// ---- 購読 ----
interface Store extends AppData { user: User; profile: Profile }
const Ctx = createContext<Store | null>(null)
export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider の外で useStore が呼ばれました')
  return s
}

export function StoreProvider({ user, children, loading, onboarding, failed }: {
  user: User; children: ReactNode; loading: ReactNode; onboarding: ReactNode; failed: (retry: () => void, denied: boolean) => ReactNode
}) {
  // undefined = 未取得、null = 未登録
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [data, setData] = useState<Partial<AppData>>({})
  const [error, setError] = useState<'denied' | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setError(null)
    const fail = (e: unknown) => { console.error(e); setError((e as { code?: string }).code === 'permission-denied' ? 'denied' : 'failed') }
    const root = doc(db, 'users', user.uid)
    const unsubs = [
      onSnapshot(root, { includeMetadataChanges: true }, (s) => {
        // キャッシュに無いだけの可能性があるうちは「未登録」と判断しない
        if (s.exists()) setProfile(fromSnapshot<Profile>(s))
        else if (!s.metadata.fromCache) setProfile(null)
      }, fail),
      ...COLLECTIONS.map((name) =>
        onSnapshot(collection(root, name), (s) => {
          setData((d) => ({ ...d, [name]: s.docs.map((x) => fromSnapshot(x)) }))
        }, fail),
      ),
    ]
    return () => unsubs.forEach((u) => u())
  }, [user.uid, attempt])

  const store = useMemo(
    () => (profile && COLLECTIONS.every((c) => data[c]) ? ({ ...(data as AppData), user, profile } as Store) : null),
    [profile, data, user],
  )
  if (error) return failed(() => setAttempt((n) => n + 1), error === 'denied')
  if (profile === null) return onboarding
  if (!store) return loading
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

// ---- 書き込み ----
export type SaveResult = 'saved' | 'queued'
type Listener = (message: string) => void
let onLateError: Listener = () => undefined
export const setLateErrorListener = (l: Listener) => { onLateError = l }

export function errorMessage(e: unknown) {
  const code = (e as { code?: string }).code ?? ''
  if (code.includes('permission-denied')) return '保存できませんでした。入力内容に不正な値がないか確認してください。'
  if (code.includes('unavailable') || code.includes('network')) return '通信できませんでした。電波状況を確認してください。'
  if (code.includes('not-found')) return '対象のデータが見つかりません。すでに削除された可能性があります。'
  return '処理に失敗しました。時間をおいてもう一度お試しください。'
}

/** オフラインでは送信完了を待たない（Firestore が接続後に自動送信する） */
async function settle(p: Promise<void>): Promise<SaveResult> {
  let late = false
  const guarded = p.then((): SaveResult => 'saved', (e) => {
    if (!late) throw e
    onLateError(errorMessage(e))
    return 'queued' as const
  })
  const wait = new Promise<SaveResult>((r) => setTimeout(() => { late = true; r('queued') }, navigator.onLine ? 8000 : 0))
  return Promise.race([guarded, wait])
}

const uid = () => {
  if (!auth.currentUser) throw new Error('ログインしていません')
  return auth.currentUser.uid
}
const ref = (c: WritableCollection, id: string) => doc(db, 'users', uid(), c, id)
export const newId = (c: WritableCollection) => doc(collection(db, 'users', uid(), c)).id

type EntityOf<C extends WritableCollection> = AppData[C][number]
export interface Write { collection: WritableCollection; id: string; exists: boolean; data: object }

export function write<C extends WritableCollection>(
  c: C, id: string, exists: boolean, data: EntityOf<C> extends Entity ? Input<EntityOf<C>> : never,
): Write {
  return { collection: c, id, exists, data }
}
/** まとめて保存する。途中で失敗したら 1 件も反映されない */
export function saveAll(writes: Write[]): Promise<SaveResult> {
  const batch = writeBatch(db)
  for (const w of writes) {
    const target = ref(w.collection, w.id)
    if (w.exists) batch.update(target, { ...w.data, updatedAt: serverTimestamp() })
    else batch.set(target, { ...w.data, ownerUid: uid(), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  }
  return settle(batch.commit())
}
export function remove(c: WritableCollection, id: string): Promise<SaveResult> {
  const batch = writeBatch(db)
  batch.delete(ref(c, id))
  return settle(batch.commit())
}

export type ProfileInput = Partial<Omit<Input<Profile>, 'visibility'>>
export function createProfile(p: { displayName: string; annualSavingsGoal: number; savingsRateGoal: number }) {
  const batch = writeBatch(db)
  batch.set(doc(db, 'users', uid()), {
    ...p,
    incomeCategories: DEFAULT_INCOME, expenseCategories: DEFAULT_EXPENSE,
    notifications: { monthlyInput: true, giftReturn: true, backup: true },
    ownerUid: uid(), visibility: 'private', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  })
  return settle(batch.commit())
}
export function updateProfile(p: ProfileInput) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'users', uid()), { ...p, updatedAt: serverTimestamp() })
  return settle(batch.commit())
}
