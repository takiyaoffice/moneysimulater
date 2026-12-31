import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

let env: RulesTestEnvironment
let me: Firestore
let other: Firestore
let guest: Firestore
let password: Firestore
let stranger: Firestore
let unverified: Firestore

const google = { email: 'me@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com', identities: {} } } as const
const stamp = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
const base = (visibility = 'private') => ({ ownerUid: 'me', visibility, ...stamp() })
const asset = (p = {}) => ({ ...base(), name: '普通預金', type: 'deposit', amount: 100, balances: { '2026-05': 100 }, institution: '', valuationDate: '2026-05-20', memo: '', ...p })
const gift = (p = {}) => ({ ...base('shared'), senderId: 's1', eventName: '結婚祝い', receivedDate: '2026-05-01', amount: 1, item: '', memo: '', returnStatus: 'pending', returnItem: '', returnAmount: 0, returnDate: '', ...p })
const month = (p = {}) => ({ ...base(), month: '2026-05', incomes: {}, expenses: {}, incomeTotal: 0, expenseTotal: 0, memo: '', ...p })

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
  const as = (uid: string, token: Parameters<typeof env.authenticatedContext>[1]) => env.authenticatedContext(uid, token).firestore() as unknown as Firestore
  me = as('me', google)
  other = as('other', { ...google, email: 'other@example.com' })
  password = as('me', { ...google, firebase: { sign_in_provider: 'password', identities: {} } })
  stranger = as('stranger', { ...google, email: 'stranger@example.com' })
  unverified = as('me', { ...google, email_verified: false })
  guest = env.unauthenticatedContext().firestore() as unknown as Firestore
})
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    for (const email of ['me@example.com', 'other@example.com']) await c.firestore().doc(`allowedUsers/${email}`).set({})
  })
})
afterAll(() => env.cleanup())

describe('アクセス権限', () => {
  it('本人は読み書き・削除できる', async () => {
    const ref = doc(me, 'users/me/assets/a')
    await assertSucceeds(setDoc(ref, asset()))
    await assertSucceeds(updateDoc(ref, { amount: 200, balances: { '2026-06': 200 }, updatedAt: serverTimestamp() }))
    await assertSucceeds(getDocs(collection(me, 'users/me/assets')))
    await assertSucceeds(deleteDoc(ref))
  })
  it('他人・未ログイン・Google 以外のログインは拒否する', async () => {
    await assertSucceeds(setDoc(doc(me, 'users/me/assets/a'), asset({ visibility: 'shared' })))
    for (const db of [other, guest, password, unverified]) {
      await assertFails(getDoc(doc(db, 'users/me/assets/a')))
      await assertFails(getDocs(collection(db, 'users/me/assets')))
      await assertFails(setDoc(doc(db, 'users/me/assets/b'), asset()))
      await assertFails(deleteDoc(doc(db, 'users/me/assets/a')))
      await assertFails(getDoc(doc(db, 'users/me')))
    }
    await assertFails(getDocs(collectionGroup(me, 'assets')))
  })
  it('許可リストに無い人は自分の場所も使えず、リスト自体も触れない', async () => {
    await assertFails(setDoc(doc(stranger, 'users/stranger/assets/a'), asset({ ownerUid: 'stranger' })))
    await assertFails(getDoc(doc(stranger, 'users/stranger')))
    await assertFails(setDoc(doc(stranger, 'allowedUsers/stranger@example.com'), {}))
    await assertFails(getDoc(doc(me, 'allowedUsers/me@example.com')))
  })
  it('バックアップ記録は閲覧のみ、未定義の場所は使えない', async () => {
    await assertSucceeds(getDocs(collection(me, 'users/me/backups')))
    await assertFails(setDoc(doc(me, 'users/me/backups/x'), { status: 'success' }))
    await assertFails(setDoc(doc(me, 'users/me/unknown/x'), base()))
    await assertFails(getDoc(doc(me, 'anything/x')))
  })
})

describe('値の検証', () => {
  it('所有者・区分・日時の偽装を拒否する', async () => {
    const ref = doc(me, 'users/me/assets/a')
    await assertFails(setDoc(ref, asset({ ownerUid: 'other' })))
    await assertFails(setDoc(ref, asset({ visibility: 'public' })))
    await assertFails(setDoc(ref, asset({ createdAt: Timestamp.fromMillis(0) })))
    await assertFails(setDoc(ref, asset({ extra: 1 })))
    await assertSucceeds(setDoc(ref, asset()))
    await assertFails(updateDoc(ref, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { amount: 5 }))
  })
  it('不正な金額・種類・日付を拒否する', async () => {
    const ref = doc(me, 'users/me/assets/a')
    for (const p of [{ amount: -1 }, { amount: 1.5 }, { amount: '1' }, { amount: 2e12 }, { type: 'mortgage' }, { name: '' }, { valuationDate: '2026/05/20' }]) await assertFails(setDoc(ref, asset(p)))
  })
  it('月次データは年月と区分が ID と一致すること', async () => {
    await assertSucceeds(setDoc(doc(me, 'users/me/monthlyFinances/2026-05_private'), month()))
    await assertFails(setDoc(doc(me, 'users/me/monthlyFinances/2026-05_shared'), month()))
    await assertFails(setDoc(doc(me, 'users/me/monthlyFinances/2026-13_private'), month({ month: '2026-13' })))
  })
  it('ご祝儀は共有データに限り、対応済みなら日付が必要', async () => {
    const ref = doc(me, 'users/me/gifts/g')
    await assertSucceeds(setDoc(ref, gift()))
    await assertFails(setDoc(doc(me, 'users/me/gifts/h'), gift({ visibility: 'private' })))
    await assertFails(updateDoc(ref, { returnStatus: 'done', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, { returnStatus: 'done', returnDate: '2026-05-10', updatedAt: serverTimestamp() }))
  })
  it('基本シナリオは削除できない', async () => {
    const sc = { ...base(), name: '基本', private: {}, shared: {}, returnRate: 0, inflationRate: 0, excludedEventIds: [] }
    for (const id of ['base', 'x']) await assertSucceeds(setDoc(doc(me, `users/me/simulationScenarios/${id}`), sc))
    await assertFails(deleteDoc(doc(me, 'users/me/simulationScenarios/base')))
    await assertSucceeds(deleteDoc(doc(me, 'users/me/simulationScenarios/x')))
  })
})
