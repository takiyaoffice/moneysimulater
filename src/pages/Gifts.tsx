import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { AmountField, Chips, DateField, DraftBanner, Field, MemoField, TextField } from '../components/forms'
import { Chevron } from '../components/icons'
import { BackHeader, Empty, Fab, Header, Money, Pick, Tabs, useAction, useFeedback, useGoBack, useQueryState } from '../components/ui'
import { giftsByEvent, giftsBySender, giftSummary } from '../lib/calc'
import { GIFT_EVENTS, SENDER_KINDS } from '../lib/constants'
import { useDraft } from '../lib/draft'
import { slashDate, today, yen } from '../lib/format'
import { newId, remove, saveAll, useStore, write } from '../lib/store'
import type { Gift, GiftSender, Input, SenderKind } from '../lib/types'

const withSama = (n: string) => (n.endsWith('様') ? n : `${n} 様`)
const NEW = '__new'
const KINDS = Object.entries(SENDER_KINDS) as [SenderKind, string][]

export function GiftsPage() {
  const s = useStore()
  const [tab, setTab] = useQueryState('tab', ['all', 'pending', 'senders'] as const, 'all')
  const gifts = [...s.gifts].sort((a, b) => b.receivedDate.localeCompare(a.receivedDate))
  const pending = gifts.filter((g) => g.returnStatus === 'pending')
  return (
    <main className="screen has-fab">
      <Header title="ご祝儀・プレゼント" />
      <Tabs items={[['all', '一覧'], ['pending', '未対応'], ['senders', '贈り主']]} value={tab} onChange={setTab} />
      {tab === 'all' && <><Totals /><GiftList list={gifts} empty={<Empty title="まだ登録がありません">「追加する」から、いただいたご祝儀やプレゼントを記録できます。</Empty>} /></>}
      {tab === 'pending' && <>
        {pending.length > 0 && <div className="summary"><div className="row"><span>お返し未対応</span><b className="num md">{pending.length}件</b></div><div className="row sub"><span>受取額の合計</span><Money value={giftSummary(pending).total} /></div></div>}
        <GiftList list={pending} toReturn empty={<Empty title="未対応のお返しはありません" />} /></>}
      {tab === 'senders' && <Breakdown />}
      <Fab label="追加する" to="/gifts/new" />
    </main>
  )
}
function Totals() {
  const t = giftSummary(useStore().gifts)
  return (
    <section className="card" style={{ marginBottom: 12 }}>
      <p className="label">受取総額（合計）</p><p style={{ margin: '6px 0 12px' }}><Money size="xl" value={t.total} /></p>
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr' }}>
        <div><p className="sub">お返し済み（{t.doneCount}件）</p><Money size="md" value={t.doneAmount} /></div><div><p className="sub">未対応（{t.pendingCount}件）</p><Money size="md" value={t.pendingAmount} /></div>
      </div>
    </section>
  )
}
function GiftList({ list, empty, toReturn }: { list: Gift[]; empty: React.ReactNode; toReturn?: boolean }) {
  const s = useStore()
  const navigate = useNavigate()
  if (!list.length) return <>{empty}</>
  return (
    <div>{list.map((g) => {
      const sender = s.giftSenders.find((x) => x.id === g.senderId)
      return (
        <button className="gift" key={g.id} onClick={() => navigate(`/gifts/${g.id}${toReturn ? '/return' : ''}`)}>
          <span style={{ minWidth: 0 }}><b>{sender ? withSama(sender.name) : '（贈り主不明）'}</b><p className="sub num">{slashDate(g.receivedDate)}（{g.eventName}）</p>
            {g.amount > 0 && <Money size="md" value={g.amount} />}{g.item && <p className="sub">{g.item}</p>}</span>
          <span className={`tag${g.returnStatus === 'pending' ? ' pending' : ''}`}>{g.returnStatus === 'pending' ? '未対応' : '対応済み'}</span>
        </button>
      )
    })}</div>
  )
}
function Breakdown() {
  const s = useStore()
  const navigate = useNavigate()
  const [by, setBy] = useQueryState('by', ['sender', 'event'] as const, 'sender')
  const senders = giftsBySender(s.gifts, s.giftSenders)
  const events = giftsByEvent(s.gifts)
  return (
    <div className="stack">
      <Pick items={[['sender', '贈り主別'], ['event', 'イベント別']]} value={by} onChange={setBy} />
      {by === 'sender' ? <>
        {senders.length ? <div className="card" style={{ padding: '4px 18px' }}>{senders.map((x) => (
          <button className="item" key={x.sender.id} onClick={() => navigate(`/gifts/sender/${x.sender.id}`)}>
            <span className="grow"><b>{withSama(x.sender.name)}</b><span className="note">{SENDER_KINDS[x.sender.kind]}・{x.count}回{x.pendingCount > 0 && `・未対応${x.pendingCount}件`}</span></span><Money value={x.total} /><Chevron /></button>
        ))}</div> : <Empty title="贈り主が登録されていません" />}
        <button className="btn-ghost" style={{ marginTop: 0 }} onClick={() => navigate('/gifts/sender/new')}>＋ 贈り主を登録</button>
      </> : events.length ? <div className="card" style={{ padding: '4px 18px' }}>{events.map((x) => (
        <div className="item" key={x.event}><span className="grow"><b>{x.event}</b><span className="note">{x.count}件{x.pendingCount > 0 && `・未対応${x.pendingCount}件`}</span></span><Money value={x.total} /></div>
      ))}</div> : <Empty title="まだ登録がありません" />}
    </div>
  )
}

// ---- 贈答品 ----
const returnFields = (g?: Gift) => ({ returnStatus: g?.returnStatus ?? ('pending' as const), returnItem: g?.returnItem ?? '', returnAmount: g?.returnAmount ?? 0, returnDate: g?.returnDate ?? '' })

export function GiftForm() {
  const { id = 'new' } = useParams()
  const saved = useStore().gifts.find((g) => g.id === id)
  return (
    <main className="screen plain"><BackHeader title={id === 'new' ? 'いただきものの登録' : 'いただきものの詳細'} fallback="/gifts" />
      {id !== 'new' && !saved ? <Empty title="この記録は見つかりません" /> : <GiftFields key={id} saved={saved} />}</main>
  )
}
function KindPick({ value, onChange }: { value: SenderKind; onChange: (k: SenderKind) => void }) {
  return <div className="field"><p className="lbl">贈り主の区分</p><Pick items={KINDS} value={value} onChange={onChange} /></div>
}
function GiftFields({ saved }: { saved?: Gift }) {
  const s = useStore()
  const navigate = useNavigate()
  const back = useGoBack('/gifts')
  const { confirm } = useFeedback()
  const { busy, run } = useAction()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const senders = [...s.giftSenders].sort((a, b) => a.name.localeCompare(b.name, 'ja'))
  const d = useDraft(`${s.user.uid}:gift:${saved?.id ?? 'new'}`, {
    senderId: saved?.senderId ?? (senders.length ? '' : NEW), newName: '', newKind: 'individual' as SenderKind,
    receivedDate: saved?.receivedDate ?? today(), eventName: saved?.eventName ?? '', amount: saved?.amount ?? 0, item: saved?.item ?? '', memo: saved?.memo ?? '',
  })
  const v = d.value
  const submit = async () => {
    const e: Record<string, string> = {}
    const isNew = v.senderId === NEW
    const name = v.newName.trim()
    if (isNew ? !name : !senders.some((x) => x.id === v.senderId)) e.sender = isNew ? '贈り主の名前を入力してください' : '贈り主を選んでください'
    else if (isNew && senders.some((x) => x.name === name)) e.sender = '同じ名前の贈り主が登録済みです。一覧から選んでください'
    if (!v.eventName.trim()) e.event = 'イベント名を入力してください'
    if (!v.receivedDate || v.receivedDate > today()) e.date = '受取日を今日までの日付で入力してください'
    if (!v.amount && !v.item.trim()) e.amount = '金額か品物のどちらかを入力してください'
    setErrors(e)
    if (Object.keys(e).length) return
    const senderId = isNew ? newId('giftSenders') : v.senderId
    const data: Input<Gift> = {
      visibility: 'shared', senderId, receivedDate: v.receivedDate, eventName: v.eventName.trim(), amount: v.amount, item: v.item.trim(), memo: v.memo, ...returnFields(saved),
    }
    const writes = [write('gifts', saved?.id ?? newId('gifts'), !!saved, data)]
    if (isNew) writes.push(write('giftSenders', senderId, false, { visibility: 'shared', name, kind: v.newKind, memo: '' }))
    if (await run(() => saveAll(writes), '保存しました')) { d.clear(); back() }
  }
  const del = async () => {
    if (!saved || !(await confirm({ title: 'この記録を削除しますか？', body: 'お返しの記録も一緒に削除されます。', ok: '削除する', danger: true }))) return
    if (await run(() => remove('gifts', saved.id), '削除しました')) { d.clear(); back() }
  }
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DraftBanner show={d.restored} onDiscard={d.discard} />
      {saved && (
        <section className="card"><div className="row"><h2>お返し</h2><span className={`tag${saved.returnStatus === 'pending' ? ' pending' : ''}`}>{saved.returnStatus === 'pending' ? '未対応' : '対応済み'}</span></div>
          {saved.returnStatus === 'done' && <p className="sub" style={{ marginTop: 6 }}>{slashDate(saved.returnDate)}{saved.returnItem && `・${saved.returnItem}`}{saved.returnAmount > 0 && `・${yen(saved.returnAmount)}`}</p>}
          <button type="button" className="btn-ghost" onClick={() => navigate(`/gifts/${saved.id}/return`)}>{saved.returnStatus === 'pending' ? 'お返しを記録する' : 'お返しの内容を編集'}</button></section>
      )}
      {senders.length > 0 && <Field label="贈り主" error={v.senderId !== NEW ? errors.sender : undefined}>{(id) => (
        <select id={id} className="input" value={v.senderId} onChange={(e) => d.patch({ senderId: e.target.value })}>
          <option value="" disabled>選んでください</option><option value={NEW}>＋ 新しい贈り主を登録</option>
          {senders.map((x) => <option key={x.id} value={x.id}>{x.name}（{SENDER_KINDS[x.kind]}）</option>)}
        </select>)}</Field>}
      {v.senderId === NEW && <><TextField label="贈り主の名前" value={v.newName} onChange={(newName) => d.patch({ newName })} placeholder="例）田中 太郎" error={errors.sender} /><KindPick value={v.newKind} onChange={(newKind) => d.patch({ newKind })} /></>}
      <DateField label="受取日" value={v.receivedDate} max={today()} onChange={(receivedDate) => d.patch({ receivedDate })} error={errors.date} />
      <div><TextField label="イベント名" value={v.eventName} onChange={(eventName) => d.patch({ eventName })} placeholder="例）結婚祝い" error={errors.event} /><Chips items={GIFT_EVENTS} value={v.eventName} onPick={(eventName) => d.patch({ eventName })} /></div>
      <AmountField label="金額" value={v.amount} onChange={(amount) => d.patch({ amount })} error={errors.amount} note="品物の場合は、おおよその金額でも空欄でも構いません。家計の収入には計上されません。" />
      <TextField label="品物の内容" value={v.item} onChange={(item) => d.patch({ item })} placeholder="例）食器セット" max={500} />
      <MemoField value={v.memo} onChange={(memo) => d.patch({ memo })} />
      <button className="btn" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
      {saved && <button type="button" className="btn danger" disabled={busy} onClick={del}>この記録を削除</button>}
    </form>
  )
}

export function GiftReturnForm() {
  const { id } = useParams()
  const saved = useStore().gifts.find((g) => g.id === id)
  return (
    <main className="screen plain"><BackHeader title="お返しの管理" fallback="/gifts?tab=pending" />
      {saved ? <ReturnFields key={id} saved={saved} /> : <Empty title="この記録は見つかりません" />}</main>
  )
}
function ReturnFields({ saved }: { saved: Gift }) {
  const s = useStore()
  const back = useGoBack('/gifts?tab=pending')
  const { busy, run } = useAction()
  const [error, setError] = useState('')
  const sender = s.giftSenders.find((x) => x.id === saved.senderId)
  // 未対応の記録を開くのは対応した報告のためなので「対応済み」を初期値にする
  const init = returnFields(saved)
  const d = useDraft(`${s.user.uid}:return:${saved.id}`, saved.returnStatus === 'pending' ? { ...init, returnStatus: 'done' as 'done' | 'pending', returnDate: init.returnDate || today() } : { ...init, returnStatus: init.returnStatus as 'done' | 'pending' })
  const v = d.value
  const submit = async () => {
    if (v.returnStatus === 'done' && (!v.returnDate || v.returnDate > today())) return setError('お返しをした日を今日までの日付で入力してください')
    const { visibility, senderId, eventName, receivedDate, amount, item, memo } = saved
    const data = { visibility, senderId, eventName, receivedDate, amount, item, memo, ...v, returnItem: v.returnItem.trim(), returnDate: v.returnStatus === 'done' ? v.returnDate : '' }
    if (await run(() => saveAll([write('gifts', saved.id, true, data)]), 'お返しの状況を保存しました')) { d.clear(); back() }
  }
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DraftBanner show={d.restored} onDiscard={d.discard} />
      <section className="card"><h2>{sender ? withSama(sender.name) : '（贈り主不明）'}</h2><p className="sub">{slashDate(saved.receivedDate)}（{saved.eventName}）</p>
        {saved.amount > 0 && <Money size="md" value={saved.amount} />}{saved.item && <p className="sub">{saved.item}</p>}</section>
      <div className="field"><p className="lbl">対応状況</p><Pick items={[['pending', '未対応'], ['done', '対応済み']]} value={v.returnStatus} onChange={(returnStatus) => d.patch({ returnStatus })} /></div>
      <TextField label="お返しの内容" value={v.returnItem} onChange={(returnItem) => d.patch({ returnItem })} placeholder="例）カタログギフト" max={500} />
      <AmountField label="お返しの金額" value={v.returnAmount} onChange={(returnAmount) => d.patch({ returnAmount })} />
      {v.returnStatus === 'done' && <DateField label="お返しをした日" value={v.returnDate} max={today()} onChange={(returnDate) => d.patch({ returnDate })} error={error} />}
      <button className="btn" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
    </form>
  )
}

// ---- 贈り主 ----
export function SenderForm() {
  const { id = 'new' } = useParams()
  const saved = useStore().giftSenders.find((x) => x.id === id)
  return (
    <main className="screen plain"><BackHeader title={id === 'new' ? '贈り主の登録' : '贈り主の詳細'} fallback="/gifts?tab=senders" />
      {id !== 'new' && !saved ? <Empty title="この贈り主は見つかりません" /> : <SenderFields key={id} saved={saved} />}</main>
  )
}
function SenderFields({ saved }: { saved?: GiftSender }) {
  const s = useStore()
  const back = useGoBack('/gifts?tab=senders')
  const { confirm } = useFeedback()
  const { busy, run } = useAction()
  const [error, setError] = useState('')
  const d = useDraft(`${s.user.uid}:sender:${saved?.id ?? 'new'}`, { name: saved?.name ?? '', kind: saved?.kind ?? ('individual' as SenderKind), memo: saved?.memo ?? '' })
  const history = saved ? s.gifts.filter((g) => g.senderId === saved.id).sort((a, b) => b.receivedDate.localeCompare(a.receivedDate)) : []
  const submit = async () => {
    const name = d.value.name.trim()
    if (!name) return setError('名前を入力してください')
    if (s.giftSenders.some((x) => x.name === name && x.id !== saved?.id)) return setError('同じ名前の贈り主が登録済みです')
    if (await run(() => saveAll([write('giftSenders', saved?.id ?? newId('giftSenders'), !!saved, { visibility: 'shared', ...d.value, name })]), '保存しました')) { d.clear(); back() }
  }
  const del = async () => {
    if (!saved || !(await confirm({ title: `「${saved.name}」を削除しますか？`, ok: '削除する', danger: true }))) return
    if (await run(() => remove('giftSenders', saved.id), '削除しました')) { d.clear(); back() }
  }
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DraftBanner show={d.restored} onDiscard={d.discard} />
      <TextField label="贈り主の名前" value={d.value.name} onChange={(name) => d.patch({ name })} placeholder="例）田中 太郎" error={error} />
      <KindPick value={d.value.kind} onChange={(kind) => d.patch({ kind })} />
      <MemoField value={d.value.memo} onChange={(memo) => d.patch({ memo })} />
      <button className="btn" disabled={busy}>保存する</button>
      {saved && (history.length ? <section className="card"><div className="row"><h2>受取履歴</h2><Money size="md" value={giftSummary(history).total} /></div><GiftList list={history} empty={null} /></section>
        : <button type="button" className="btn danger" disabled={busy} onClick={del}>この贈り主を削除</button>)}
    </form>
  )
}
