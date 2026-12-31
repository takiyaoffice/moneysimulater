import { Chart } from '../components/charts'
import { Empty, Header, Money, Pick, Tabs, useQueryState, VIS_ITEMS } from '../components/ui'
import { change, findMonth, savingsOf, savingsRate } from '../lib/calc'
import { addMonths, lastMonths, monthLabel, shortMonth, signedPct, signedYen, thisMonth, yen } from '../lib/format'
import { allScenarios, resolveBaseline, runScenario, YEARS } from '../lib/simulation'
import { useStore } from '../lib/store'
import type { MonthlyFinance, Scope, Visibility } from '../lib/types'
import { Trend } from './Assets'
import { BudgetCard } from './Finance'
import { Disclaimer } from './Simulation'

export function ReportsPage() {
  const s = useStore()
  const [tab, setTab] = useQueryState('tab', ['balance', 'assets', 'rate'] as const, 'balance')
  const [vis, setVis] = useQueryState<Visibility>('scope', ['private', 'shared'], 'private')
  const [assetScope, setAssetScope] = useQueryState<Scope>('assetScope', ['private', 'shared', 'total'], 'total')
  const list = s.monthlyFinances.filter((f) => f.visibility === vis)
  // 月末入力の運用なので、今月が未入力なら入力済みの最新月を振り返る
  const latest = list.map((f) => f.month).filter((m) => m <= thisMonth()).sort().at(-1)
  return (
    <main className="screen">
      <Header title="分析・レポート">{tab !== 'assets' && <Pick small items={VIS_ITEMS} value={vis} onChange={setVis} />}</Header>
      <Tabs items={[['balance', '収支分析'], ['assets', '資産推移'], ['rate', '貯蓄率']]} value={tab} onChange={setTab} />
      {tab === 'assets' ? <div className="stack"><Trend scope={assetScope} setScope={setAssetScope} /><FutureImpact /></div>
        : !latest ? <Empty title="分析するデータがありません" action="収支を入力する" to={`/finance/input?scope=${vis}`}>月次収支を入力すると、推移や前月との比較を表示します。</Empty>
          : tab === 'balance' ? <Balance vis={vis} month={latest} /> : <Rate vis={vis} month={latest} />}
    </main>
  )
}

function RateChart({ rows, months }: { rows: (MonthlyFinance | undefined)[]; months: string[] }) {
  const goal = useStore().profile.savingsRateGoal
  return <Chart title="貯蓄率の推移" labels={months.map(shortMonth)} unit="pct" goal={goal || undefined} height={250} lines={[{ name: '貯蓄率', color: 'var(--c-saving)', values: rows.map((f) => (f ? savingsRate(f) : null)) }]} />
}

function Balance({ vis, month }: { vis: Visibility; month: string }) {
  const s = useStore()
  const months = lastMonths(month, 6)
  const rows = months.map((m) => findMonth(s.monthlyFinances, m, vis))
  const now = findMonth(s.monthlyFinances, month, vis)!
  const prev = findMonth(s.monthlyFinances, addMonths(month, -1), vis)
  const lastYear = findMonth(s.monthlyFinances, addMonths(month, -12), vis)
  const budget = findMonth(s.budgets, month, vis)
  const is = month === thisMonth()
  return (
    <div className="stack">
      <section className="card"><h2>月次収支の推移</h2>
        <Chart title="月次収支の推移" labels={months.map(shortMonth)} unit="man" height={262}
          bars={[{ name: '収入', color: 'var(--c-income)', values: rows.map((f) => f?.incomeTotal ?? null) }, { name: '支出', color: 'var(--c-expense)', values: rows.map((f) => f?.expenseTotal ?? null) }]}
          lines={[{ name: '貯蓄', color: 'var(--c-saving)', values: rows.map((f) => (f ? savingsOf(f) : null)) }]} /></section>
      <section className="card"><h2 style={{ marginBottom: 16 }}>貯蓄率の推移</h2><RateChart rows={rows} months={months} /></section>
      <section className="card review"><h2 style={{ marginBottom: 8 }}>{is ? '今月' : monthLabel(month)}の振り返り</h2><ul>{review(now, prev, budget?.expenseBudget, s.profile.savingsRateGoal).map((t) => <li key={t}>{t}</li>)}</ul></section>
      <Compare title="前月との比較" now={now} before={prev} missing={`${monthLabel(addMonths(month, -1))}の収支が未入力です`} />
      <Compare title="前年同月との比較" now={now} before={lastYear} missing={`${monthLabel(addMonths(month, -12))}の収支が未入力です`} />
      <p className="section-title">予算と実績（{monthLabel(month)}）</p>
      {budget ? <><BudgetCard title="収入" target={budget.incomeTarget} actual={now.incomeTotal} /><BudgetCard title="支出" target={budget.expenseBudget} actual={now.expenseTotal} spend /><BudgetCard title="貯蓄" target={budget.savingsTarget} actual={savingsOf(now)} /></>
        : <section className="card"><p className="sub">この月の予算は未設定です</p></section>}
    </div>
  )
}
function review(now: MonthlyFinance, prev: MonthlyFinance | undefined, budget: number | undefined, goal: number): string[] {
  const out: string[] = []
  if (prev) {
    const d = now.expenseTotal - prev.expenseTotal
    out.push(d === 0 ? '支出は先月と同じでした。' : `支出は先月より${yen(Math.abs(d))}${d < 0 ? '減少' : '増加'}しました。`)
  }
  if (budget) out.push(now.expenseTotal <= budget ? `支出は予算内に収まり、${yen(budget - now.expenseTotal)}の余裕がありました。` : `支出が予算を${yen(now.expenseTotal - budget)}超えました。`)
  const rate = savingsRate(now)
  if (rate !== null && goal > 0) out.push(`貯蓄率は${rate.toFixed(1)}%で、目標の${goal}%を${rate >= goal ? '達成しました' : '下回りました'}。`)
  return out.length ? out : ['翌月も入力すると、変化を確認できます。']
}
function Compare({ title, now, before, missing }: { title: string; now: MonthlyFinance; before?: MonthlyFinance; missing: string }) {
  const row = (name: string, a: number, b: number, upIsGood: boolean) => {
    const c = change(a, b)
    const good = c.diff === 0 ? '' : c.diff > 0 === upIsGood ? 'up' : 'down'
    return <div key={name}>{name}<span style={{ textAlign: 'right' }}><Money value={a} /><br /><small className={`num ${good}`}>{signedYen(c.diff)}{c.pct !== null && `（${signedPct(c.pct)}）`}</small></span></div>
  }
  return (
    <section className="card"><h2>{title}</h2>
      {before ? <div className="rows" style={{ padding: 0 }}>{row('収入', now.incomeTotal, before.incomeTotal, true)}{row('支出', now.expenseTotal, before.expenseTotal, false)}{row('貯蓄', savingsOf(now), savingsOf(before), true)}</div>
        : <p className="sub" style={{ marginTop: 6 }}>{missing}</p>}</section>
  )
}

function Rate({ vis, month }: { vis: Visibility; month: string }) {
  const s = useStore()
  const months = lastMonths(month, 12)
  const rows = months.map((m) => findMonth(s.monthlyFinances, m, vis))
  return (
    <div className="stack">
      <section className="card"><h2 style={{ marginBottom: 16 }}>貯蓄率の推移（12か月）</h2><RateChart rows={rows} months={months} /></section>
      <section className="card"><h2>月ごとの貯蓄額</h2><div style={{ marginTop: 14 }}><Chart title="月ごとの貯蓄額" labels={months.map(shortMonth)} unit="man" bars={[{ name: '貯蓄額', color: 'var(--c-income)', values: rows.map((f) => (f ? savingsOf(f) : null)) }]} /></div>
        <table><thead><tr><th>年月</th><th>貯蓄額</th><th>貯蓄率</th></tr></thead><tbody>{rows.filter((f) => !!f).reverse().map((f) => <tr key={f.id}><td>{monthLabel(f.month)}</td><td className="num">{yen(savingsOf(f))}</td><td className="num">{savingsRate(f)?.toFixed(1) ?? '—'}{savingsRate(f) !== null && '%'}</td></tr>)}</tbody></table></section>
    </div>
  )
}

/** 直近の収支や予定が、5 年後の資産にどれだけ効くか */
function FutureImpact() {
  const s = useStore()
  const month = thisMonth()
  const base = allScenarios(s.simulationScenarios)[0]
  const total = runScenario(base, s, month).total
  const noEvents = runScenario({ ...base, excludedEventIds: s.lifeEvents.map((e) => e.id) }, s, month).total
  const latest = s.monthlyFinances.filter((f) => f.visibility === 'private').sort((a, b) => b.month.localeCompare(a.month))[0]
  const b = resolveBaseline(base.private, s, 'private', month)
  // ボーナスの有無で月ごとに大きく振れるため、支出の差だけを比べる
  const spend = latest ? (b.monthlyExpense - latest.expenseTotal) * YEARS * 12 : null
  const cell = (n: number) => <span className={`num ${n < 0 ? 'down' : 'up'}`}>{signedYen(n)}</span>
  return (
    <section className="card"><h2>将来資産への影響</h2><p className="note">「{base.name}」での5年後の合計純資産：{yen(total[YEARS])}</p>
      <div className="rows" style={{ padding: 0 }}>
        <div>ライフイベントの影響{cell(total[YEARS] - noEvents[YEARS])}</div>
        {spend !== null && <div><span>{monthLabel(latest.month)}の支出が<br />5年間続いた場合</span>{cell(spend)}</div>}
        <div>毎月の貯蓄を1万円増やした場合{cell(10000 * YEARS * 12)}</div>
      </div><Disclaimer /></section>
  )
}
