import { useState, type CSSProperties } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Chart, Donut } from '../components/charts'
import { AmountField, DateField, DraftBanner, MemoField, TextField } from '../components/forms'
import { Chevron, Down, Info, TypeIcon } from '../components/icons'
import { BackHeader, ChangeText, Empty, Fab, Header, Money, Pick, Sheet, Tabs, useAction, useFeedback, useGoBack, useQueryState } from '../components/ui'
import { assetsOf, balanceAt, firstRecordedMonth, inScope, liabilitiesOf, netChange, netOf, netWorthAt, sum, withBalance, type NetWorth } from '../lib/calc'
import { ASSET_GROUPS, ASSET_TYPES, LIABILITY_GROUPS, LIABILITY_TYPES } from '../lib/constants'
import { useDraft } from '../lib/draft'
import { dateLabel, lastMonths, monthLabel, shortMonth, slashDate, thisMonth, today } from '../lib/format'
import { newId, remove, saveAll, useStore, write } from '../lib/store'
import type { Asset, AssetType, Holding, Liability, LiabilityType, Scope, Visibility } from '../lib/types'

const TABS = ['summary', 'assets', 'liabilities', 'trend'] as const
export const SCOPE_ITEMS: [Scope, string][] = [['private', '個人'], ['shared', '共有'], ['total', '合計']]
const SCOPE_NAME = { private: '個人', shared: '共有', total: '合計' }

export function AssetsPage() {
  const s = useStore()
  const [tab, setTab] = useQueryState('tab', TABS, 'summary')
  const [scope, setScope] = useQueryState<Scope>('scope', ['private', 'shared', 'total'], 'total')
  const [info, setInfo] = useState(false)
  const fab = tab === 'assets' || tab === 'liabilities'
  const newScope = scope === 'shared' ? '?scope=shared' : ''
  return (
    <main className={`screen${fab ? ' has-fab' : ''}`}>
      <Header title="資産・負債"><button className="icon-btn" aria-label="計算方法の説明" onClick={() => setInfo(true)}><Info /></button></Header>
      <Tabs items={[['summary', 'サマリー'], ['assets', '資産'], ['liabilities', '負債'], ['trend', '推移']]} value={tab} onChange={setTab} />
      {tab === 'summary' && <Summary scope={scope} setScope={setScope} />}
      {tab === 'assets' && <><Pick items={SCOPE_ITEMS} value={scope} onChange={setScope} /><HoldingList kind="assets" list={s.assets} scope={scope} /><Fab label="資産を追加" to={`/assets/new${newScope}`} /></>}
      {tab === 'liabilities' && <><Pick items={SCOPE_ITEMS} value={scope} onChange={setScope} /><HoldingList kind="liabilities" list={s.liabilities} scope={scope} /><Fab label="負債を追加" to={`/liabilities/new${newScope}`} /></>}
      {tab === 'trend' && <Trend scope={scope} setScope={setScope} />}
      {info && (
        <Sheet title="計算方法" onClose={() => setInfo(false)}>
          <div className="stack guide" style={{ gap: 12, padding: '0 6px' }}>
            <p>純資産 ＝ 資産 − 負債<br />合計純資産 ＝ 個人純資産 ＋ 共有純資産</p>
            <p>資産はそれぞれ「個人」か「共有」のどちらか一方に属するため、二重に数えられることはありません。</p>
            <p>更新していない月は、直前に登録した残高を引き継ぎます。</p>
            <button className="btn" onClick={() => setInfo(false)}>閉じる</button>
          </div>
        </Sheet>
      )}
    </main>
  )
}

const cssVar = (c: string) => ({ '--c': c }) as CSSProperties

function Composition({ title, list, groups }: { title: string; list: Holding[]; groups: typeof ASSET_GROUPS }) {
  const month = thisMonth()
  const slices = groups.map((g) => ({ ...g, value: sum(list.filter((a) => g.types.includes(a.type)).map((a) => balanceAt(a, month))) }))
  const total = sum(slices.map((x) => x.value))
  return (
    <>
      <h3>{title}</h3><p style={{ marginTop: 6 }}><Money size="md" value={total} /></p>
      {total > 0 ? (
        <div className="compo"><Donut slices={slices} size={122} thickness={27} label={title} />
          <ul>{slices.filter((x) => x.value > 0).map((x) => (
            <li key={x.name} style={cssVar(x.color)}><span>{x.name}</span><div className="row"><Money value={x.value} /><small className="num">({Math.round((x.value / total) * 100)}%)</small></div></li>
          ))}</ul></div>
      ) : <p className="sub" style={{ marginTop: 10 }}>登録がありません</p>}
    </>
  )
}

function Summary({ scope, setScope }: { scope: Scope; setScope: (s: Scope) => void }) {
  const s = useStore()
  const month = thisMonth()
  const net = netWorthAt(s.assets, s.liabilities, month)
  if (!s.assets.length && !s.liabilities.length) return <Empty title="資産・負債が未登録です" action="資産を登録する" to="/assets/new">銀行預金や NISA、夫婦の共有口座などを登録しましょう。</Empty>
  const rows: [string, number, string][] = scope === 'total'
    ? [['個人純資産', net.privateNet, 'var(--c-deposit)'], ['共有純資産', net.sharedNet, 'var(--c-invest)']]
    : [[`${SCOPE_NAME[scope]}資産`, assetsOf(net, scope), 'var(--c-deposit)'], [`${SCOPE_NAME[scope]}負債`, liabilitiesOf(net, scope), 'var(--c-other)']]
  return (
    <div className="stack">
      <section className="card">
        <p className="label">{scope === 'total' ? '純資産総額' : `${SCOPE_NAME[scope]}純資産`}</p>
        <p style={{ margin: '8px 0 6px' }}><Money size="xl" value={netOf(net, scope)} /></p>
        <ChangeText value={netChange(s.assets, s.liabilities, month, scope)} />
        <div style={{ margin: '24px -4px 14px' }}><Pick items={SCOPE_ITEMS} value={scope} onChange={setScope} /></div>
        {rows.map(([name, v, c]) => <div className="row pair" key={name}><span className="dot-label" style={cssVar(c)}>{name}</span><Money size="md" value={v} /></div>)}
        <div className="divide" />
        <Composition title={`資産構成（${SCOPE_NAME[scope]}）`} list={inScope(s.assets, scope)} groups={ASSET_GROUPS} />
      </section>
      <section className="card"><Composition title={`負債構成（${SCOPE_NAME[scope]}）`} list={inScope(s.liabilities, scope)} groups={LIABILITY_GROUPS} /></section>
    </div>
  )
}

function HoldingList({ kind, list, scope }: { kind: 'assets' | 'liabilities'; list: (Asset | Liability)[]; scope: Scope }) {
  const navigate = useNavigate()
  const word = kind === 'assets' ? '資産' : '負債'
  const types: Record<string, string> = kind === 'assets' ? ASSET_TYPES : LIABILITY_TYPES
  const scopes: Visibility[] = scope === 'total' ? ['private', 'shared'] : [scope]
  return (
    <div className="stack" style={{ marginTop: 18 }}>
      {scopes.map((v) => {
        const items = list.filter((h) => h.visibility === v).sort((a, b) => b.amount - a.amount)
        return (
          <section className="card" key={v} style={{ paddingBottom: 6 }}>
            <div className="row" style={{ marginBottom: 6 }}><h2>{SCOPE_NAME[v]}{word}</h2><Money size="md" value={sum(items.map((h) => h.amount))} /></div>
            {items.length ? items.map((h) => (
              <button className="item" key={h.id} onClick={() => navigate(`/${kind}/${h.id}`)}>
                <span className="badge-ico"><TypeIcon type={h.type} /></span>
                <span className="grow"><b>{h.name}</b><span className="note">{types[h.type]}・{slashDate(h.valuationDate.startsWith(today().slice(0, 4)) ? h.valuationDate.slice(5) : h.valuationDate)}</span></span>
                <Money value={h.amount} /><Chevron />
              </button>
            )) : <p className="sub" style={{ padding: '10px 0 16px' }}>{SCOPE_NAME[v]}{word}は登録されていません</p>}
          </section>
        )
      })}
    </div>
  )
}

export function Trend({ scope, setScope }: { scope: Scope; setScope: (s: Scope) => void }) {
  const s = useStore()
  const months = lastMonths(thisMonth(), 12)
  const nets = months.map((m) => netWorthAt(s.assets, s.liabilities, m))
  // 記録を始める前の月を 0 円として描くと、資産が急増したように見えてしまう
  const first = firstRecordedMonth([...s.assets, ...s.liabilities]) ?? ''
  const pick = (f: (n: NetWorth) => number) => nets.map((n, i) => (months[i] < first ? null : f(n)))
  const labels = months.map(shortMonth)
  if (!s.assets.length && !s.liabilities.length) return <Empty title="推移を表示するデータがありません" action="資産を登録する" to="/assets/new" />
  return (
    <div className="stack">
      <Pick items={SCOPE_ITEMS} value={scope} onChange={setScope} />
      <section className="card"><h2>純資産の推移（{SCOPE_NAME[scope]}）</h2>
        <Chart title="純資産の推移" labels={labels} unit="man" lines={scope === 'total' ? [
          { name: '合計', color: 'var(--blue-line)', values: pick((n) => n.totalNet), area: true },
          { name: '個人', color: 'var(--c-estate)', values: pick((n) => n.privateNet) },
          { name: '共有', color: 'var(--c-invest)', values: pick((n) => n.sharedNet) },
        ] : [{ name: `${SCOPE_NAME[scope]}純資産`, color: 'var(--blue-line)', values: pick((n) => netOf(n, scope)), area: true }]} /></section>
      <section className="card"><h2>資産と負債の推移（{SCOPE_NAME[scope]}）</h2>
        <Chart title="資産と負債の推移" labels={labels} unit="man" bars={[
          { name: '資産', color: 'var(--c-income)', values: pick((n) => assetsOf(n, scope)) },
          { name: '負債', color: 'var(--c-expense)', values: pick((n) => liabilitiesOf(n, scope)) },
        ]} /></section>
      <section className="card"><h2>月ごとの純資産</h2>
        <table><thead><tr><th>年月</th><th>個人</th><th>共有</th><th>合計</th></tr></thead>
          <tbody>{months.map((m, i) => m >= first && <tr key={m}><td>{m.replace('-', '/')}</td>{[nets[i].privateNet, nets[i].sharedNet, nets[i].totalNet].map((v, k) => <td key={k} className="num">{Math.round(v / 10000).toLocaleString()}万</td>)}</tr>).reverse()}</tbody></table></section>
    </div>
  )
}

// ---- 詳細・登録 ----
type Kind = 'assets' | 'liabilities'
export function HoldingForm({ kind }: { kind: Kind }) {
  const { id = 'new' } = useParams()
  const s = useStore()
  const list: (Asset | Liability)[] = s[kind]
  const saved = list.find((h) => h.id === id)
  const word = kind === 'assets' ? '資産' : '負債'
  const title = id === 'new' ? `${word}の登録` : `${word}の詳細`
  return (
    <main className="screen plain"><BackHeader title={title} fallback={`/assets?tab=${kind}`} />
      {id !== 'new' && !saved ? <Empty title={`この${word}は見つかりません`} /> : <HoldingFields key={id} kind={kind} saved={saved} />}
    </main>
  )
}
interface HoldingDraft { visibility: Visibility; type: string; name: string; institution: string; amount: number; date: string; memo: string }

function HoldingFields({ kind, saved }: { kind: Kind; saved?: Asset | Liability }) {
  const s = useStore()
  const [params] = useSearchParams()
  const isAsset = kind === 'assets'
  const word = isAsset ? '資産' : '負債'
  const types: Record<string, string> = isAsset ? ASSET_TYPES : LIABILITY_TYPES
  const back = useGoBack(`/assets?tab=${kind}`)
  const { confirm } = useFeedback()
  const { busy, run } = useAction()
  const [picking, setPicking] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; date?: string }>({})
  const d = useDraft<HoldingDraft>(`${s.user.uid}:${kind}:${saved?.id ?? 'new'}`, {
    visibility: saved?.visibility ?? (params.get('scope') === 'shared' ? 'shared' : 'private'),
    type: saved?.type ?? (isAsset ? 'deposit' : 'mortgage'),
    name: saved?.name ?? '', institution: saved?.institution ?? '', amount: saved?.amount ?? 0,
    // 金額の更新は「今日の残高」が基本。古い評価日のまま上書きして履歴を壊さないよう、毎回今日を初期値にする
    date: today(), memo: saved?.memo ?? '',
  })
  const v = d.value

  const submit = async () => {
    const e: typeof errors = {}
    if (!v.name.trim()) e.name = `${word}名を入力してください`
    if (!v.date) e.date = '評価日を入力してください'
    else if (v.date > today()) e.date = '未来の日付は指定できません'
    setErrors(e)
    if (Object.keys(e).length) return
    const { balances, amount } = withBalance(saved?.balances ?? {}, v.date.slice(0, 7), v.amount)
    const data = {
      visibility: v.visibility, name: v.name.trim(), institution: v.institution.trim(), memo: v.memo, balances, amount,
      valuationDate: saved && saved.valuationDate > v.date ? saved.valuationDate : v.date,
    }
    const id = saved?.id ?? newId(kind)
    const w = isAsset ? write('assets', id, !!saved, { ...data, type: v.type as AssetType }) : write('liabilities', id, !!saved, { ...data, type: v.type as LiabilityType })
    if (await run(() => saveAll([w]), `${word}を保存しました`)) { d.clear(); back() }
  }
  const del = async () => {
    if (!saved) return
    const ok = await confirm({
      title: `「${saved.name}」を削除しますか？`, ok: '削除する', danger: true,
      body: `過去の推移からも消えます。${isAsset ? '売却・解約' : '完済'}した場合は、削除せずに金額を 0 円へ更新してください。`,
    })
    if (ok && (await run(() => remove(kind, saved.id), '削除しました'))) { d.clear(); back() }
  }
  const history = Object.entries(saved?.balances ?? {}).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12)
  return (
    <>
      <Tabs items={[['private', `個人${word}`], ['shared', `共有${word}`]]} value={v.visibility} onChange={(visibility) => d.patch({ visibility })} />
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <button type="button" className="type-pick" aria-label={`種類：${types[v.type]}（変更する）`} onClick={() => setPicking(true)}>
          <i><TypeIcon type={v.type} size={56} /></i><span>{types[v.type]}<Down /></span></button>
        <DraftBanner show={d.restored} onDiscard={d.discard} />
        <TextField label={`${word}名`} value={v.name} onChange={(name) => d.patch({ name })} placeholder={isAsset ? '例）○○銀行 普通預金' : '例）○○銀行 住宅ローン'} error={errors.name} />
        <TextField label={isAsset ? '金融機関・口座' : '借入先'} value={v.institution} onChange={(institution) => d.patch({ institution })} placeholder={isAsset ? '例）○○銀行 本店' : '例）○○銀行'} />
        <AmountField label={isAsset ? '金額' : '残高'} value={v.amount} onChange={(amount) => d.patch({ amount })} />
        <DateField label="評価日" value={v.date} max={today()} onChange={(date) => d.patch({ date })} error={errors.date}
          note={saved ? 'この日の月の残高として記録します。過去の日付を選ぶと、過去の推移を修正できます。' : undefined} />
        <MemoField value={v.memo} onChange={(memo) => d.patch({ memo })} />
        <button className="btn" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
        {saved && <>
          <section className="card"><h2>残高の履歴</h2><p className="note">最終更新 {dateLabel(saved.valuationDate)}</p>
            <div className="rows" style={{ padding: 0, marginTop: 6 }}>{history.map(([m, a]) => <div key={m}>{monthLabel(m)}<Money value={a} /></div>)}</div></section>
          <button type="button" className="btn danger" disabled={busy} onClick={del}>この{word}を削除</button>
        </>}
      </form>
      {picking && (
        <Sheet title="種類を選ぶ" onClose={() => setPicking(false)}>
          <div className="menu" style={{ padding: '0 6px' }}>{Object.entries(types).map(([k, label]) => (
            <button key={k} type="button" onClick={() => { d.patch({ type: k }); setPicking(false) }}><span className="badge-ico"><TypeIcon type={k} /></span>{label}{k === v.type && <span className="chev up">選択中</span>}</button>
          ))}</div>
        </Sheet>
      )}
    </>
  )
}
