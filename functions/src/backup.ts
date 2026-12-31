import { Timestamp, type DocumentData, type Firestore } from 'firebase-admin/firestore'
import type { Storage } from 'firebase-admin/storage'

type Bucket = ReturnType<Storage['bucket']>
export type BackupKind = 'auto' | 'manual' | 'pre-restore'

/** バックアップ対象。backups 自体は含めない */
export const COLLECTIONS = [
  'monthlyFinances', 'budgets', 'assets', 'liabilities', 'lifeEvents', 'simulationScenarios', 'giftSenders', 'gifts',
] as const
const VERSION = 1
const DAILY_DAYS = 30
const MONTHLY_DAYS = 366
const DAY = 86_400_000

interface BackupFile {
  version: number
  uid: string
  exportedAt: string
  profile: DocumentData | null
  collections: Record<string, { id: string; data: DocumentData }[]>
}

// Timestamp は JSON にすると型が失われるため、目印を付けて往復できるようにする
export function encode(v: unknown): unknown {
  if (v instanceof Timestamp) return { __timestamp: [v.seconds, v.nanoseconds] }
  if (Array.isArray(v)) return v.map(encode)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]))
  return v
}
export function decode(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(decode)
  if (v && typeof v === 'object') {
    const t = (v as { __timestamp?: [number, number] }).__timestamp
    if (Array.isArray(t)) return new Timestamp(t[0], t[1])
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]))
  }
  return v
}

const pathOf = (uid: string, id: string) => `backups/${uid}/${id}.json`
const backupsOf = (db: Firestore, uid: string) => db.collection(`users/${uid}/backups`)

export async function runBackup(db: Firestore, bucket: Bucket, uid: string, kind: BackupKind) {
  const root = db.doc(`users/${uid}`)
  const record = backupsOf(db, uid).doc()
  await record.set({ status: 'running', kind, startedAt: Timestamp.now(), finishedAt: null, docCount: 0, sizeBytes: 0, error: '' })
  try {
    // 読み取り専用トランザクションで、全コレクションを同じ時点の内容で取り出す
    const file = await db.runTransaction(async (tx): Promise<BackupFile> => {
      const profile = await tx.get(root)
      const collections: BackupFile['collections'] = {}
      for (const name of COLLECTIONS) {
        const snap = await tx.get(root.collection(name))
        collections[name] = snap.docs.map((d) => ({ id: d.id, data: d.data() }))
      }
      return { version: VERSION, uid, exportedAt: new Date().toISOString(), profile: profile.data() ?? null, collections }
    }, { readOnly: true })
    const body = JSON.stringify(encode(file))
    await bucket.file(pathOf(uid, record.id)).save(body, { contentType: 'application/json', resumable: false })
    const docCount = Object.values(file.collections).reduce((n, c) => n + c.length, file.profile ? 1 : 0)
    await record.update({ status: 'success', finishedAt: Timestamp.now(), docCount, sizeBytes: Buffer.byteLength(body) })
    return { backupId: record.id, docCount }
  } catch (e) {
    await record.update({ status: 'failed', finishedAt: Timestamp.now(), error: String(e instanceof Error ? e.message : e).slice(0, 500) })
    throw e
  }
}

const jstMonth = (t: Timestamp) => new Date(t.toMillis() + 9 * 3_600_000).toISOString().slice(0, 7)

/** 30 日を過ぎたものを消す。各月で最初に成功した自動バックアップは 12 か月残す */
export async function prune(db: Firestore, bucket: Bucket, uid: string, now = Date.now()) {
  const snap = await backupsOf(db, uid).orderBy('startedAt').get()
  const keptMonths = new Set<string>()
  let deleted = 0
  for (const d of snap.docs) {
    const { startedAt, status, kind } = d.data() as { startedAt: Timestamp; status: string; kind: string }
    const age = (now - startedAt.toMillis()) / DAY
    const month = jstMonth(startedAt)
    const isMonthly = status === 'success' && kind === 'auto' && !keptMonths.has(month)
    if (isMonthly) keptMonths.add(month)
    if (age <= DAILY_DAYS || (isMonthly && age <= MONTHLY_DAYS)) continue
    await bucket.file(pathOf(uid, d.id)).delete({ ignoreNotFound: true })
    await d.ref.delete()
    deleted++
  }
  return deleted
}

export async function runRestore(db: Firestore, bucket: Bucket, uid: string, backupId: string) {
  const record = await backupsOf(db, uid).doc(backupId).get()
  if (record.data()?.status !== 'success') throw new Error('復元できるバックアップではありません')
  const [raw] = await bucket.file(pathOf(uid, backupId)).download()
  const file = decode(JSON.parse(raw.toString('utf8'))) as BackupFile
  if (file.version !== VERSION || file.uid !== uid) throw new Error('バックアップの形式が正しくありません')

  // 復元に失敗しても戻せるよう、先に現状を退避する
  await runBackup(db, bucket, uid, 'pre-restore')

  const root = db.doc(`users/${uid}`)
  let docCount = 0
  const put = db.bulkWriter()
  const results: Promise<unknown>[] = []
  if (file.profile) { results.push(put.set(root, file.profile)); docCount++ }
  for (const name of COLLECTIONS) {
    for (const { id, data } of file.collections[name] ?? []) {
      results.push(put.set(root.collection(name).doc(id), data))
      docCount++
    }
  }
  const written = Promise.all(results)
  await Promise.all([put.close(), written])

  // 書き戻しがすべて成功してから、バックアップに無いデータを消す
  const del = db.bulkWriter()
  const deletions: Promise<unknown>[] = []
  for (const name of COLLECTIONS) {
    const keep = new Set((file.collections[name] ?? []).map((d) => d.id))
    for (const r of await root.collection(name).listDocuments()) if (!keep.has(r.id)) deletions.push(del.delete(r))
  }
  await Promise.all([del.close(), Promise.all(deletions)])
  return { docCount }
}
