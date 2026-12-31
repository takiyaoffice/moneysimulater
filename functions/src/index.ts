import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { logger, setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { prune, runBackup, runRestore } from './backup.js'

initializeApp()
setGlobalOptions({ region: 'asia-northeast1', maxInstances: 2, memory: '512MiB' })

const deps = () => ({ db: getFirestore(), bucket: getStorage().bucket() })

async function requireUid(req: CallableRequest<unknown>): Promise<string> {
  if (!req.auth || req.auth.token.firebase?.sign_in_provider !== 'google.com') {
    throw new HttpsError('unauthenticated', 'ログインが必要です')
  }
  // Firestore の Security Rules と同じ許可リストで判定する
  const { email, email_verified } = req.auth.token
  if (!email || !email_verified || !(await getFirestore().doc(`allowedUsers/${email}`).get()).exists) {
    throw new HttpsError('permission-denied', 'このアカウントでは利用できません')
  }
  return req.auth.uid
}

export const scheduledBackup = onSchedule(
  { schedule: '0 3 * * *', timeZone: 'Asia/Tokyo', timeoutSeconds: 540, retryCount: 2 },
  async () => {
    const { db, bucket } = deps()
    const users = await db.collection('users').select().get()
    let failures = 0
    for (const u of users.docs) {
      try {
        await runBackup(db, bucket, u.id, 'auto')
        await prune(db, bucket, u.id)
      } catch (e) {
        failures++
        logger.error('自動バックアップに失敗', { uid: u.id, error: e })
      }
    }
    if (failures) throw new Error(`${failures} 件のバックアップに失敗しました`)
  },
)

export const createBackup = onCall({ timeoutSeconds: 300 }, async (req) => {
  const uid = await requireUid(req)
  const { db, bucket } = deps()
  try {
    return await runBackup(db, bucket, uid, 'manual')
  } catch (e) {
    logger.error('手動バックアップに失敗', { uid, error: e })
    throw new HttpsError('internal', 'バックアップに失敗しました')
  }
})

export const restoreBackup = onCall<{ backupId?: unknown }>({ timeoutSeconds: 540 }, async (req) => {
  const uid = await requireUid(req)
  const id = req.data?.backupId
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new HttpsError('invalid-argument', 'バックアップの指定が正しくありません')
  const { db, bucket } = deps()
  try {
    return await runRestore(db, bucket, uid, id)
  } catch (e) {
    logger.error('復元に失敗', { uid, backupId: id, error: e })
    throw new HttpsError('internal', '復元に失敗しました')
  }
})
