import { initializeApp } from 'firebase/app'
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential, signInWithPopup, signInWithRedirect, signOut,
} from 'firebase/auth'
import {
  clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, persistentLocalCache,
  persistentMultipleTabManager, terminate, waitForPendingWrites,
} from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { clearDrafts } from './draft'

const env = import.meta.env
export const isConfigured = !!(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID)
const useEmulators = env.VITE_USE_EMULATORS === 'true'

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || 'unset',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'unset',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  appId: env.VITE_FIREBASE_APP_ID || 'unset',
})
export const auth = getAuth(app)
auth.languageCode = 'ja'
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
const functions = getFunctions(app, 'asia-northeast1')

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
}

export async function signIn() {
  if (useEmulators) {
    // エミュレーターだけが受け付ける擬似トークン。本番の Firebase では無効
    const token = JSON.stringify({ sub: 'emulator-user', email: 'example@gmail.com', email_verified: true, name: '山田 太郎' })
    await signInWithCredential(auth, GoogleAuthProvider.credential(token))
    return
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    await signInWithPopup(auth, provider)
  } catch (e) {
    const code = (e as { code?: string }).code
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider)
      return
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return
    throw e
  }
}

/** 未送信の入力を送り切ってから、端末内のデータも消してログアウトする */
export async function logOut() {
  if (!navigator.onLine) throw new Error('オフラインのためログアウトできません。通信できる場所でもう一度お試しください。')
  const sent = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), 10000)),
  ])
  if (!sent) throw new Error('未送信のデータがあるためログアウトできません。通信状況を確認してください。')
  clearDrafts()
  await signOut(auth)
  await terminate(db)
  await clearIndexedDbPersistence(db).catch(() => undefined)
  location.replace('/')
}

export const createBackup = httpsCallable<void, { backupId: string }>(functions, 'createBackup', { timeout: 300000 })
export const restoreBackup = httpsCallable<{ backupId: string }, { docCount: number }>(functions, 'restoreBackup', { timeout: 540000 })
