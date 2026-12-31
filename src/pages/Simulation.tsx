import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Chart } from '../components/charts'
import { AmountField, Chips, DateField, DraftBanner, MemoField, PercentField, TextField } from '../components/forms'
import { Pencil } from '../components/icons'
import { BackHeader, ChangeText, Empty, Fab, Header, Money, Pick, Tabs, useAction, useFeedback, useGoBack, useQueryState, VIS_ITEMS } from '../components/ui'
import { change, sum } from '../lib/calc'
import { LIFE_EVENTS, VISIBILITY_LABEL } from '../lib/constants'
import { useDraft } from '../lib/draft'
import { addMonths, isMonth, monthLabel, signedYen, thisMonth, yen } from '../lib/format'
import { allScenarios, BASE_ID, emptySide, isUpcoming, resolveBaseline, runScenario, YEARS } from '../lib/simulation'
import { newId, remove, saveAll, useStore, write } from '../lib/store'
import type { LifeEvent, Scenario, ScenarioSide, Visibility } from '../lib/types'

const LABELS = ['現在', '1年後', '2年後', '3年後', '4年後', '5年後']
const eventYen = (e: LifeEvent) => (e.direction === 'expense' ? `¥-${e.amount.toLocaleString('ja-JP')}` : `+${yen(e.amount)}`)
export const Disclaimer = () => <p className="note">入力した条件に基づく試算です。将来の資産を保証するものではありません。</p>

export function SimulationPage() {
  const [tab, setTab] = useQueryState('tab', ['list', 'result'] as const, 'list')
  return (
    <main className="screen has-fab">
      <Header title="将来シミュレーション" />
      <Tabs items={[['list', 'シナリオ一覧'], ['result', 'シミュレーション結果']]} value={tab} onChange={setTab} />
      {tab === 'list' ? <ScenarioList /> : <Results />}
      <Fab label="シナリオ作成" to="/simulation/scenario/new" />
    </main>
  )
}

function EventRows({ events }: { events: LifeEvent[] }) {
  const navigate = useNavigate()
  return <>{events.map((e) => (
    <button key={e.id} className="ev" onClick={() => navigate(`/simulation/event/${e.id}`)}>
      <span className="num">{monthLabel(e.month)}</span><span>{e.name} <small>{VISIBILITY_LABEL[e.visibility]}</small></span>
      <span className={`num ${e.direction === 'expense' ? 'down' : 'up'}`}>{eventYen(e)}</span>
    </button>
  ))}</>
}

function ScenarioList() {
  const s = useStore()
  const navigate = useNavigate()
  const month = thisMonth()
  const past = s.lifeEvents.filter((e) => !isUpcoming(e, month)).sort((a, b) => b.month.localeCompare(a.month))
  return (
    <div className="stack">
      {allScenarios(s.simulationScenarios).map((sc) => {
        const r = runScenario(sc, s, month)
        return (
          <section className="card scenario" key={sc.id}>
            <h2>{sc.name}</h2>
            <p className="label">最終資産（5年後）</p>
            <p className="xl"><Money size="xl" value={r.total[YEARS]} /></p>
            <ChangeText label="" value={change(r.total[YEARS], r.total[0])} digits={0} />
            <div style={{ marginTop: 14 }}><Chart title={`${sc.name}の資産推移`} labels={LABELS} unit="man" height={205} legend={false}
              lines={[{ name: '合計純資産', color: 'var(--blue-line)', values: r.total, area: true, hollow: true }]} /></div>
            <div className="events"><h3 className="h3">ライフイベント</h3>
              {r.events.length ? <EventRows events={r.events} /> : <p className="sub" style={{ padding: '12px 0' }}>今後5年間の予定はありません</p>}
              <button className="link" onClick={() => navigate('/simulation/event/new')}>＋ ライフイベントを追加</button></div>
            <button className="btn-ghost" onClick={() => navigate(`/simulation/scenario/${sc.id}`)}><Pencil />シナリオを編集</button>
          </section>
        )
      })}
      {past.length > 0 && <section className="card events" style={{ marginTop: 0 }}><h3 className="h3">試算の対象外のイベント（今月以前・5年より先）</h3><EventRows events={past} /></section>}
      <Disclaimer />
    </div>
  )
}

function Results() {
  const s = useStore()
  const month = thisMonth()
  const list = allScenarios(s.simulationScenarios)
  const [id, setId] = useQueryState('scenario', list.map((x) => x.id), BASE_ID)
  const sc = list.find((x) => x.id === id) ?? list[0]
  const r = runScenario(sc, s, month)
  const without = runScenario({ ...sc, excludedEventIds: s.lifeEvents.map((e) => e.id) }, s, month)
  return (
    <div className="stack">
      {list.length > 1 && <div className="chips" style={{ marginTop: 0 }}>{list.map((x) => <button key={x.id} aria-pressed={x.id === sc.id} onClick={() => setId(x.id)}>{x.name}</button>)}</div>}
      <section className="card scenario"><h2>{sc.name}</h2>
        <Chart title="個人・共有・合計の資産推移" labels={LABELS} unit="man" lines={[
          { name: '合計', color: 'var(--blue-line)', values: r.total, area: true, hollow: true },
          { name: '個人', color: 'var(--c-estate)', values: r.private }, { name: '共有', color: 'var(--c-invest)', values: r.shared },
        ]} /></section>
      {([['個人資産の予測', r.private], ['共有資産の予測', r.shared], ['合計', r.total]] as [string, number[]][]).map(([name, v]) => (
        <section className="card" key={name}><h2>{name}</h2><p className="note">純資産（資産 − 負債）</p>
          <div className="rows" style={{ padding: 0 }}>{[1, 3, 5].map((y) => <div key={y}>{y}年後<span style={{ textAlign: 'right' }}><Money size="md" value={v[y]} /><br /><small className={`num ${v[y] < v[0] ? 'down' : 'up'}`}>{signedYen(v[y] - v[0])}</small></span></div>)}</div></section>
      ))}
      <section className="card"><h2>年ごとの純資産</h2>
        <table><thead><tr><th /><th>個人</th><th>共有</th><th>合計</th></tr></thead><tbody>{LABELS.map((l, i) => (
          <tr key={l}><td>{l}</td>{[r.private[i], r.shared[i], r.total[i]].map((v, k) => <td key={k} className="num">{Math.round(v / 10000).toLocaleString()}万</td>)}</tr>))}</tbody></table></section>
      <section className="card"><h2>ライフイベントによる影響</h2>
        <div className="rows" style={{ padding: 0 }}>
          <div>イベントなしの5年後<Money value={without.total[YEARS]} /></div>
          <div>イベントありの5年後<Money value={r.total[YEARS]} /></div>
          <div>差額<span className={`num ${r.total[YEARS] < without.total[YEARS] ? 'down' : 'up'}`}>{signedYen(r.total[YEARS] - without.total[YEARS])}</span></div>
        </div>
        <p className="note">内訳：個人 {signedYen(sum(r.events.filter((e) => e.visibility === 'private').map((e) => (e.direction === 'income' ? e.amount : -e.amount))))} ／ 共有 {signedYen(sum(r.events.filter((e) => e.visibility === 'shared').map((e) => (e.direction === 'income' ? e.amount : -e.amount))))}</p></section>
      <Disclaimer />
    </div>
  )
}

// ---- シナリオ編集 ----
export function ScenarioForm() {
  const { id = 'new' } = useParams()
  const s = useStore()
  const saved = id === 'new' ? undefined : allScenarios(s.simulationScenarios).find((x) => x.id === id)
  return (
    <main className="screen plain"><BackHeader title={id === 'new' ? 'シナリオの作成' : 'シナリオの編集'} fallback="/simulation" />
      {id !== 'new' && !saved ? <Empty title="このシナリオは見つかりません" /> : <ScenarioFields key={id} saved={saved} />}
    </main>
  )
}
type ScenarioDraft = Pick<Scenario, 'name' | 'private' | 'shared' | 'returnRate' | 'inflationRate' | 'excludedEventIds'>

function ScenarioFields({ saved }: { saved?: Scenario }) {
  const s = useStore()
  const month = thisMonth()
  const back = useGoBack('/simulation')
  const { confirm } = useFeedback()
  const { busy, run } = useAction()
  const [vis, setVis] = useState<Visibility>('private')
  const [error, setError] = useState('')
  // 新規は基本シナリオの条件を引き継ぎ、違う部分だけ直せばよいようにする
  const src = saved ?? allScenarios(s.simulationScenarios)[0]
  const d = useDraft<ScenarioDraft>(`${s.user.uid}:scenario:${saved?.id ?? 'new'}`, {
    name: saved?.name ?? '', private: { ...emptySide(), ...src.private }, shared: { ...emptySide(), ...src.shared },
    returnRate: src.returnRate, inflationRate: src.inflationRate, excludedEventIds: src.excludedEventIds,
  })
  const v = d.value
  const side = v[vis]
  const set = (p: Partial<ScenarioSide>) => d.patch({ [vis]: { ...side, ...p } })
  const base = resolveBaseline({ ...side, auto: true }, s, vis, month)
  const preview = runScenario({ ...src, ...v }, s, month)
  const before = runScenario(src, s, month)
  const upcoming = s.lifeEvents.filter((e) => isUpcoming(e, month)).sort((a, b) => a.month.localeCompare(b.month))
  // 転職の片方だけ入力された状態では意図しない試算になる
  const jobError = (x: ScenarioSide) => (x.jobChangeIncome > 0) !== (x.jobChangeMonth !== '')

  const submit = async () => {
    if (!v.name.trim()) return setError('シナリオ名を入力してください')
    const bad = (['private', 'shared'] as const).find((k) => jobError(v[k]))
    if (bad) { setVis(bad); return setError('転職は「時期」と「転職後の月収」の両方を入力してください') }
    const id = saved?.id ?? newId('simulationScenarios')
    const exists = s.simulationScenarios.some((x) => x.id === id)
    // 削除済みイベントの ID を持ち続けない
    const excludedEventIds = v.excludedEventIds.filter((x) => s.lifeEvents.some((e) => e.id === x))
    const data = { ...v, name: v.name.trim(), excludedEventIds, visibility: 'private' as const }
    if (await run(() => saveAll([write('simulationScenarios', id, exists, data)]), 'シナリオを保存しました')) { d.clear(); back() }
  }
  const del = async () => {
    if (!saved || !(await confirm({ title: `「${saved.name}」を削除しますか？`, body: 'ライフイベントは削除されません。', ok: '削除する', danger: true }))) return
    if (await run(() => remove('simulationScenarios', saved.id), '削除しました')) { d.clear(); back() }
  }
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DraftBanner show={d.restored} onDiscard={d.discard} />
      <TextField label="シナリオ名" value={v.name} onChange={(name) => d.patch({ name })} placeholder="例）楽観シナリオ" max={40} />
      <div className="summary" style={{ position: 'sticky', top: 'calc(var(--safe-t) + 8px)', zIndex: 4, boxShadow: '0 4px 14px rgb(23 43 99 / .1)' }}>
        <div className="row"><span className="sub">5年後の合計純資産</span><Money size="md" value={preview.total[YEARS]} /></div>
        <div className="row note"><span>{saved ? '編集前' : '基本シナリオ'}との差</span><span className="num">{signedYen(preview.total[YEARS] - before.total[YEARS])}</span></div>
      </div>
      <Pick items={VIS_ITEMS} value={vis} onChange={setVis} />
      <div className="form" key={vis}>
        <section className="card form">
          <label className="row"><h2>基準値を実績から自動計算</h2><input type="checkbox" role="switch" className="switch" checked={side.auto} onChange={(e) => set(e.target.checked ? { auto: true } : { auto: false, monthlyIncome: base.monthlyIncome, annualBonus: base.annualBonus, monthlyExpense: base.monthlyExpense })} /></label>
          {side.auto ? <>
            <div className="rows" style={{ padding: 0 }}><div>月収（ボーナス除く）<Money value={base.monthlyIncome} /></div><div>年間ボーナス<Money value={base.annualBonus} /></div><div>月の支出<Money value={base.monthlyExpense} /></div></div>
            <p className="note">{base.months ? `直近12か月のうち入力済み ${base.months} か月分から計算しています。臨時収入は含みません。` : `${VISIBILITY_LABEL[vis]}の収支が未入力のため 0 円です。手入力にするにはスイッチをオフにしてください。`}</p>
          </> : <>
            <AmountField label="月収（ボーナス除く）" value={side.monthlyIncome} onChange={(monthlyIncome) => set({ monthlyIncome })} />
            <AmountField label="年間ボーナス" value={side.annualBonus} onChange={(annualBonus) => set({ annualBonus })} />
            <AmountField label="月の支出" value={side.monthlyExpense} onChange={(monthlyExpense) => set({ monthlyExpense })} />
          </>}
        </section>
        <section className="card form"><h2>収入の変化</h2>
          <PercentField label="昇給率（年）" value={side.raiseRate} onChange={(raiseRate) => set({ raiseRate })} />
          <AmountField label="ボーナスの変化（年）" signed value={side.bonusChange} onChange={(bonusChange) => set({ bonusChange })} />
          <DateField label="転職の時期" type="month" min={addMonths(month, 1)} value={side.jobChangeMonth} onChange={(m) => set({ jobChangeMonth: isMonth(m) ? m : '' })} />
          <AmountField label="転職後の月収" value={side.jobChangeIncome} onChange={(jobChangeIncome) => set({ jobChangeIncome })} />
        </section>
        <section className="card form"><h2>支出の変化</h2>
          <AmountField label="生活費の増減（月）" signed value={side.livingChange} onChange={(livingChange) => set({ livingChange })} />
          <AmountField label="固定費の増減（月）" signed value={side.fixedChange} onChange={(fixedChange) => set({ fixedChange })} />
          <AmountField label="ローンの元金返済（月）" value={side.monthlyPrincipal} onChange={(monthlyPrincipal) => set({ monthlyPrincipal })} note="支出に含まれている返済額のうち、元金の分です。負債の減少として反映します。" />
        </section>
      </div>
      <section className="card form"><h2>共通の前提</h2>
        <PercentField label="投資の利回り（年）" value={v.returnRate} onChange={(returnRate) => d.patch({ returnRate })} note="今ある証券・NISA・その他投資に適用します。0% なら利回りを考慮しません。" />
        <PercentField label="インフレ率（年）" value={v.inflationRate} onChange={(inflationRate) => d.patch({ inflationRate })} note="毎年の支出の増加率として反映します。" />
      </section>
      <section className="card"><h2>反映するライフイベント</h2>
        {upcoming.length ? <div className="rows" style={{ padding: 0 }}>{upcoming.map((e) => (
          <label key={e.id}><span>{e.name}<br /><small className="note">{monthLabel(e.month)}・{VISIBILITY_LABEL[e.visibility]}・{eventYen(e)}</small></span>
            <input type="checkbox" role="switch" className="switch" checked={!v.excludedEventIds.includes(e.id)} onChange={(x) => d.patch({ excludedEventIds: x.target.checked ? v.excludedEventIds.filter((i) => i !== e.id) : [...v.excludedEventIds, e.id] })} /></label>
        ))}</div> : <p className="sub" style={{ marginTop: 8 }}>今後5年間の予定はありません</p>}
      </section>
      <Disclaimer />
      {error && <p className="down" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
      {saved && saved.id !== BASE_ID && <button type="button" className="btn danger" disabled={busy} onClick={del}>このシナリオを削除</button>}
    </form>
  )
}

// ---- ライフイベント ----
export function LifeEventForm() {
  const { id = 'new' } = useParams()
  const s = useStore()
  const saved = s.lifeEvents.find((x) => x.id === id)
  return (
    <main className="screen plain"><BackHeader title={id === 'new' ? 'ライフイベントの登録' : 'ライフイベントの編集'} fallback="/simulation" />
      {id !== 'new' && !saved ? <Empty title="このイベントは見つかりません" /> : <LifeEventFields key={id} saved={saved} />}
    </main>
  )
}
function LifeEventFields({ saved }: { saved?: LifeEvent }) {
  const s = useStore()
  const [params] = useSearchParams()
  const back = useGoBack('/simulation')
  const { confirm } = useFeedback()
  const { busy, run } = useAction()
  const [errors, setErrors] = useState<{ name?: string; month?: string }>({})
  const d = useDraft(`${s.user.uid}:event:${saved?.id ?? 'new'}`, {
    visibility: saved?.visibility ?? ((params.get('scope') === 'shared' ? 'shared' : 'private') as Visibility),
    name: saved?.name ?? '', month: saved?.month ?? '', amount: saved?.amount ?? 0, direction: saved?.direction ?? ('expense' as 'income' | 'expense'), memo: saved?.memo ?? '',
  })
  const v = d.value
  const submit = async () => {
    const e: typeof errors = {}
    if (!v.name.trim()) e.name = 'イベント名を入力してください'
    if (!isMonth(v.month)) e.month = '実施予定の年月を入力してください'
    setErrors(e)
    if (Object.keys(e).length) return
    const id = saved?.id ?? newId('lifeEvents')
    if (await run(() => saveAll([write('lifeEvents', id, !!saved, { ...v, name: v.name.trim() })]), 'ライフイベントを保存しました')) { d.clear(); back() }
  }
  const del = async () => {
    if (!saved || !(await confirm({ title: `「${saved.name}」を削除しますか？`, body: 'すべてのシナリオから外れます。', ok: '削除する', danger: true }))) return
    if (await run(() => remove('lifeEvents', saved.id), '削除しました')) { d.clear(); back() }
  }
  return (
    <>
      <Tabs items={[['private', '個人'], ['shared', '共有']]} value={v.visibility} onChange={(visibility) => d.patch({ visibility })} />
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <DraftBanner show={d.restored} onDiscard={d.discard} />
        <div><TextField label="イベント名" value={v.name} onChange={(name) => d.patch({ name })} placeholder="例）車の買い替え" error={errors.name} /><Chips items={LIFE_EVENTS} value={v.name} onPick={(name) => d.patch({ name })} /></div>
        <DateField label="実施予定時期" type="month" value={v.month} onChange={(month) => d.patch({ month })} error={errors.month} note="来月から5年以内のイベントを試算に反映します。" />
        <Pick items={[['expense', '支出'], ['income', '収入']]} value={v.direction} onChange={(direction) => d.patch({ direction })} />
        <AmountField label="予定金額" value={v.amount} onChange={(amount) => d.patch({ amount })} note="住宅などをローンで購入する場合は、頭金と諸費用だけを入力してください。" />
        <MemoField value={v.memo} onChange={(memo) => d.patch({ memo })} />
        <button className="btn" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
        {saved && <button type="button" className="btn danger" disabled={busy} onClick={del}>このイベントを削除</button>}
      </form>
    </>
  )
}
