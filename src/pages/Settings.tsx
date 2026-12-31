import { useState } from 'react'
import { Link } from 'react-router'
import { AmountField, PercentField, TextField } from '../components/forms'
import { Bell, Book, Chat, Chevron, GiftIcon, Info, Lock, Logout, Person, Report, Restore, Save, Tag, User } from '../components/icons'
import { BackHeader, Empty, Header, useAction, useFeedback, useGoBack } from '../components/ui'
import { dateTimeLabel } from '../lib/format'
import { createBackup, logOut, restoreBackup } from '../lib/firebase'
import { updateProfile, useStore } from '../lib/store'
import type { Backup, Profile } from '../lib/types'
import pkg from '../../package.json'

const Item = ({ to, icon, children }: { to: string; icon: React.ReactNode; children: string }) => <Link to={to}>{icon}{children}<span className="chev"><Chevron /></span></Link>

export function SettingsPage() {
  const { profile, user } = useStore()
  const { confirm, toast } = useFeedback()
  const out = async () => {
    if (!(await confirm({ title: 'ログアウトしますか？', body: '入力途中の下書きは削除されます。', ok: 'ログアウト' }))) return
    try { await logOut() } catch (e) { console.error(e); toast(e instanceof Error ? e.message : 'ログアウトできませんでした', true) }
  }
  return (
    <main className="screen"><Header title="設定" />
      <div className="stack">
        <div className="profile"><span className="avatar"><Person /></span><div style={{ minWidth: 0 }}><b>{profile.displayName}</b><span className="sub">{user.email}</span></div></div>
        <h2 className="section-title">メニュー</h2>
        <div className="card menu"><Item to="/gifts" icon={<GiftIcon />}>ご祝儀・プレゼント</Item><Item to="/reports" icon={<Report />}>分析・レポート</Item></div>
        <h2 className="section-title">アカウント</h2>
        <div className="card menu"><Item to="/settings/profile" icon={<User />}>プロフィール設定</Item><Item to="/finance/categories" icon={<Tag />}>カテゴリ設定</Item><Item to="/settings/notifications" icon={<Bell size={24} />}>通知設定</Item><Item to="/settings/password" icon={<Lock />}>パスワード設定</Item>
          <button onClick={out}><Logout />ログアウト<span className="chev"><Chevron /></span></button></div>
        <h2 className="section-title">データ・バックアップ</h2>
        <div className="card menu"><Item to="/settings/backup" icon={<Save />}>データのバックアップ</Item><Item to="/settings/restore" icon={<Restore />}>データの復元</Item></div>
        <h2 className="section-title">その他</h2>
        <div className="card menu"><Item to="/settings/guide" icon={<Book />}>使い方ガイド</Item><Item to="/settings/contact" icon={<Chat />}>お問い合わせ</Item><Item to="/settings/about" icon={<Info />}>アプリについて</Item></div>
      </div>
    </main>
  )
}
const Page = ({ title, children }: { title: string; children: React.ReactNode }) => <main className="screen plain"><BackHeader title={title} fallback="/settings" />{children}</main>

export function ProfilePage() {
  const { profile } = useStore()
  const back = useGoBack('/settings')
  const [displayName, setName] = useState(profile.displayName)
  const [annualSavingsGoal, setGoal] = useState(profile.annualSavingsGoal)
  const [savingsRateGoal, setRate] = useState(profile.savingsRateGoal)
  const [error, setError] = useState('')
  const { busy, run } = useAction()
  const submit = async () => {
    if (!displayName.trim()) return setError('お名前を入力してください')
    if (await run(() => updateProfile({ displayName: displayName.trim(), annualSavingsGoal, savingsRateGoal }), '保存しました')) back()
  }
  return (
    <Page title="プロフィール設定"><form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <TextField label="お名前" value={displayName} onChange={setName} error={error} />
      <AmountField label="年間貯蓄目標（個人）" value={annualSavingsGoal} onChange={setGoal} note="1月〜12月の貯蓄合計の目標です。" />
      <PercentField label="目標貯蓄率" value={savingsRateGoal} onChange={setRate} />
      <button className="btn" disabled={busy}>保存する</button></form></Page>
  )
}
const NOTICES: [keyof Profile['notifications'], string, string][] = [
  ['monthlyInput', '収支の未入力', '先月分と、25日以降の今月分'], ['giftReturn', 'お返しの未対応', '対応していないお返しがあるとき'], ['backup', 'バックアップの失敗', '直近のバックアップが失敗したとき'],
]
export function NotificationSettings() {
  const { notifications } = useStore().profile
  const { busy, run } = useAction()
  return (
    <Page title="通知設定"><div className="card menu">{NOTICES.map(([k, name, note]) => (
      <label key={k} style={{ minHeight: 72 }}><span>{name}<br /><small className="note">{note}</small></span>
        <input type="checkbox" role="switch" className="switch" disabled={busy} checked={notifications[k]} onChange={(e) => run(() => updateProfile({ notifications: { ...notifications, [k]: e.target.checked } }), '保存しました')} /></label>
    ))}</div><p className="note" style={{ margin: '14px 6px' }}>ホーム右上のベルに表示します。スマートフォンへのプッシュ通知は送りません。</p></Page>
  )
}
export function PasswordPage() {
  return (
    <Page title="パスワード設定"><div className="stack guide"><p>このアプリは Google アカウントでログインするため、専用のパスワードはありません。パスワードや2段階認証は、Google アカウントの画面で変更できます。</p>
      <a className="btn" href="https://myaccount.google.com/security" target="_blank" rel="noopener noreferrer">Google アカウントを開く</a></div></Page>
  )
}

// ---- バックアップ ----
const KIND = { auto: '自動', manual: '手動', 'pre-restore': '復元前の退避' }
/** サーバー処理が途中で落ちると running のまま残るため、上限時間を過ぎたら失敗とみなす */
const statusOf = (b: Backup) => (b.status === 'running' && Date.now() - (b.startedAt?.getTime() ?? 0) > 10 * 60_000 ? 'failed' : b.status)
const STATUS = { running: '実行中', success: '成功', failed: '失敗' }
const useBackups = () => [...useStore().backups].sort((a, b) => (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0))

export function BackupPage() {
  const list = useBackups()
  const { toast } = useFeedback()
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try { await createBackup(); toast('バックアップしました') } catch (e) { console.error(e); toast('バックアップに失敗しました。通信状況を確認してください。', true) } finally { setBusy(false) }
  }
  return (
    <Page title="データのバックアップ"><div className="stack">
      <p className="note">毎日午前3時ごろに自動でバックアップします。30日分と、各月最初の自動分を12か月保存します。</p>
      <button className="btn" disabled={busy} onClick={go}>{busy ? 'バックアップ中…' : '今すぐバックアップ'}</button>
      {list.length ? <div className="card" style={{ padding: '4px 18px' }}>{list.map((b) => {
        const st = statusOf(b)
        return <div className="item" key={b.id}><span className="grow"><b>{dateTimeLabel(b.startedAt)}</b><span className="note">{KIND[b.kind]}{st === 'success' && `・${b.docCount}件・${Math.max(1, Math.round(b.sizeBytes / 1024))}KB`}</span></span><span className={`tag${st === 'failed' ? ' pending' : ''}`}>{STATUS[st]}</span></div>
      })}</div> : <Empty title="まだバックアップがありません" />}
    </div></Page>
  )
}
export function RestorePage() {
  const list = useBackups().filter((b) => b.status === 'success')
  const { toast, confirm } = useFeedback()
  const [busy, setBusy] = useState('')
  const go = async (b: Backup) => {
    if (!(await confirm({ title: 'この時点に戻しますか？', ok: '復元する', danger: true, body: `${dateTimeLabel(b.startedAt)} の内容に置き換えます。それ以降の入力は消えますが、現在の状態は自動で退避するので、あとから戻せます。` }))) return
    setBusy(b.id)
    try { const r = await restoreBackup({ backupId: b.id }); toast(`${r.data.docCount}件を復元しました`) } catch (e) { console.error(e); toast('復元に失敗しました。もう一度実行するか、「復元前の退避」から戻してください。', true) } finally { setBusy('') }
  }
  return (
    <Page title="データの復元">{busy && <p className="banner" role="status" style={{ padding: 14, marginBottom: 14 }}>復元しています。画面を閉じずにお待ちください…</p>}
      {list.length ? <div className="stack"><p className="note">戻したい日時を選んでください。</p><div className="card" style={{ padding: '4px 18px' }}>{list.map((b) => (
        <button className="item" key={b.id} disabled={!!busy} onClick={() => go(b)}><span className="grow"><b>{dateTimeLabel(b.startedAt)}</b><span className="note">{KIND[b.kind]}・{b.docCount}件</span></span><Chevron /></button>
      ))}</div></div> : <Empty title="復元できるバックアップがありません" action="バックアップする" to="/settings/backup" />}</Page>
  )
}

const GUIDE = [
  ['1. 資産と負債を登録する', '「資産」で、銀行預金や NISA などの残高を登録します。自分のものは「個人」、夫婦で管理しているものは「共有」を選んでください。'],
  ['2. 月末に収支を入力する', '「家計」の「入力する」から、カテゴリごとの合計を入力します。2か月目からは「前月の金額をコピー」が使えます。'],
  ['3. 月末に残高を更新する', '「資産」で各項目を開き、金額を今の残高に直して保存します。月ごとの推移は自動で記録されます。売却や完済のときは、削除せず 0 円に更新してください。'],
  ['4. 将来を試算する', '「シミュレーション」で車の購入や旅行などの予定を登録すると、5年後の資産への影響が分かります。'],
  ['5. お返しを管理する', '「その他」の「ご祝儀・プレゼント」に記録します。「未対応」タブで、お返しがまだの方を確認できます。受取額は家計の収入には入りません。'],
  ['共有口座に入金したとき', '個人の家計では「支出」、共有の家計では「収入」として入力します。個人と共有の家計は合算しないため、二重にはなりません。'],
]
export const GuidePage = () => <Page title="使い方ガイド"><div className="stack guide">{GUIDE.map(([t, b]) => <section className="card" key={t}><h2>{t}</h2><p>{b}</p></section>)}</div></Page>
export function ContactPage() {
  const url = import.meta.env.VITE_CONTACT_URL
  return <Page title="お問い合わせ">{url ? <div className="stack guide"><p>不具合やご要望は、以下からお送りください。</p><a className="btn" href={url} target="_blank" rel="noopener noreferrer">問い合わせページを開く</a></div> : <Empty title="問い合わせ先が未設定です">公開時の設定（VITE_CONTACT_URL）で指定できます。</Empty>}</Page>
}
export const AboutPage = () => (
  <Page title="アプリについて"><div className="stack guide"><section className="card"><h2>家計・資産管理</h2><p>バージョン {pkg.version}</p></section>
    <section className="card"><h2>データの取り扱い</h2><p>入力したデータは Firebase に保存され、ログインした本人だけが閲覧・編集できます。</p></section>
    <section className="card"><h2>試算について</h2><p>将来シミュレーションは入力条件に基づく試算であり、結果を保証するものではありません。投資の助言を目的としたものでもありません。</p></section></div></Page>
)
