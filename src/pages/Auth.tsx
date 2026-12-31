import type { User } from 'firebase/auth'
import { useState } from 'react'
import { AmountField, PercentField, TextField } from '../components/forms'
import { Google, TypeIcon } from '../components/icons'
import { useAction, useFeedback } from '../components/ui'
import { logOut, signIn } from '../lib/firebase'
import { createProfile } from '../lib/store'

export function Login() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const go = async () => {
    setBusy(true)
    setError('')
    try {
      await signIn()
    } catch (e) {
      console.error(e)
      setError('ログインできませんでした。通信状況を確認して、もう一度お試しください。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login">
      <div className="brand"><div className="logo"><TypeIcon type="nisa" size={50} /></div>
        <h1>家計・資産管理</h1><p className="sub">個人の家計と、夫婦の共有資産を<br />ひとつにまとめて把握する</p></div>
      <div className="stack">
        {error && <p className="note down" role="alert">{error}</p>}
        <button className="btn white" disabled={busy} onClick={go}><Google />{busy ? 'ログイン中…' : 'Googleでログイン'}</button>
        <p className="note">データはログインした本人だけが閲覧・編集できます。</p>
      </div>
    </main>
  )
}

/** 許可リストに無い Google アカウントでログインしたとき */
export function Denied({ email }: { email: string | null }) {
  const { toast } = useFeedback()
  return (
    <main className="center"><b>このアカウントでは利用できません</b><p className="sub">{email}<br />利用を許可された Google アカウントでログインしてください。</p>
      <button className="btn" onClick={() => logOut().catch((e) => toast(e instanceof Error ? e.message : 'ログアウトできませんでした', true))}>別のアカウントでログイン</button></main>
  )
}

export function Onboarding({ user }: { user: User }) {
  const [displayName, setName] = useState(user.displayName ?? '')
  const [annualSavingsGoal, setGoal] = useState(0)
  const [savingsRateGoal, setRate] = useState(20)
  const [error, setError] = useState('')
  const { busy, run } = useAction()
  const submit = () => {
    if (!displayName.trim()) return setError('お名前を入力してください')
    void run(() => createProfile({ displayName: displayName.trim(), annualSavingsGoal, savingsRateGoal }), '登録しました')
  }
  return (
    <main className="screen plain">
      <header className="header"><h1>はじめに</h1></header>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); submit() }}>
        <p className="sub">あとから「その他」でいつでも変更できます。</p>
        <TextField label="お名前" value={displayName} onChange={setName} error={error} />
        <AmountField label="年間貯蓄目標（個人）" value={annualSavingsGoal} onChange={setGoal} note="1月〜12月の貯蓄合計の目標です。決まっていなければ空欄で構いません。" />
        <PercentField label="目標貯蓄率" value={savingsRateGoal} onChange={setRate} note="収入のうち貯蓄に回したい割合です。" />
        <button className="btn" disabled={busy}>はじめる</button>
      </form>
    </main>
  )
}
