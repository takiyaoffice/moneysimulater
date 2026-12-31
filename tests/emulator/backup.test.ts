import { createRequire } from 'node:module'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { prune, runBackup, runRestore } from '../../functions/src/backup'

// Timestamp の同一性を保つため、functions 側と同じ firebase-admin を使う
const require = createRequire(new URL('../../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getFirestore, Timestamp } = require('firebase-admin/firestore')
const { getStorage } = require('firebase-admin/storage')

let db: any
let bucket: any
let uid = ''
let n = 0
beforeAll(() => {
  const app = initializeApp({ projectId: 'demo-moneysimulater', storageBucket: 'demo-moneysimulater.appspot.com' })
  db = getFirestore(app)
  bucket = getStorage(app).bucket()
})
beforeEach(() => { uid = `u${Date.now()}-${n++}` })
const at = (p: string) => db.doc(`users/${uid}${p}`)

describe('バックアップと復元', () => {
  it('変更・追加・削除を元に戻し、日時の型も保つ', async () => {
    const createdAt = new Timestamp(1700000000, 123000000)
    await at('').set({ displayName: '前', createdAt })
    await at('/assets/a').set({ amount: 100, balances: { '2026-05': 100 }, createdAt })
    await at('/gifts/g').set({ amount: 1 })
    const { backupId, docCount } = await runBackup(db, bucket, uid, 'manual')
    expect(docCount).toBe(3)
    expect((await at(`/backups/${backupId}`).get()).data()).toMatchObject({ status: 'success', kind: 'manual', docCount: 3 })

    await at('').update({ displayName: '後' })
    await at('/assets/a').update({ amount: 999 })
    await at('/assets/b').set({ amount: 5 })
    await at('/gifts/g').delete()
    expect(await runRestore(db, bucket, uid, backupId)).toEqual({ docCount: 3 })

    expect((await at('').get()).data().displayName).toBe('前')
    const a = (await at('/assets/a').get()).data()
    expect(a.amount).toBe(100)
    expect(a.createdAt.isEqual(createdAt)).toBe(true)
    expect((await at('/assets/b').get()).exists).toBe(false)
    expect((await at('/gifts/g').get()).exists).toBe(true)

    // 退避分から「復元前」にも戻せる
    const saved = (await db.collection(`users/${uid}/backups`).get()).docs.find((d: any) => d.data().kind === 'pre-restore')
    await runRestore(db, bucket, uid, saved.id)
    expect((await at('/assets/a').get()).data().amount).toBe(999)
    expect((await at('/assets/b').get()).exists).toBe(true)
  })
  it('失敗を記録し、失敗分からは復元しない', async () => {
    await at('').set({ displayName: 'x' })
    const broken = { file: () => ({ save: () => Promise.reject(new Error('容量不足')) }) } as any
    await expect(runBackup(db, broken, uid, 'auto')).rejects.toThrow('容量不足')
    const rec = (await db.collection(`users/${uid}/backups`).get()).docs[0]
    expect(rec.data()).toMatchObject({ status: 'failed', error: '容量不足' })
    await expect(runRestore(db, bucket, uid, rec.id)).rejects.toThrow()
    await expect(runRestore(db, bucket, uid, 'missing')).rejects.toThrow()
  })
  it('30日分と、各月最初の自動分を12か月残す', async () => {
    const now = Date.UTC(2026, 5, 30, 0)
    const add = (id: string, iso: string, kind = 'auto', status = 'success') => at(`/backups/${id}`).set({ startedAt: Timestamp.fromMillis(Date.parse(iso)), kind, status })
    await Promise.all([
      add('recent', '2026-06-20T00:00:00Z'), add('manualRecent', '2026-06-21T00:00:00Z', 'manual'),
      add('mar1', '2026-03-01T00:00:00Z'), add('mar2', '2026-03-02T00:00:00Z'), add('marManual', '2026-02-28T20:00:00Z', 'manual'),
      add('feb1Failed', '2026-02-01T00:00:00Z', 'auto', 'failed'), add('feb2', '2026-02-02T00:00:00Z'), add('ancient', '2025-01-01T00:00:00Z'),
    ])
    expect(await prune(db, bucket, uid, now)).toBe(4)
    expect((await db.collection(`users/${uid}/backups`).get()).docs.map((d: any) => d.id).sort()).toEqual(['feb2', 'manualRecent', 'mar1', 'recent'])
  })
})
