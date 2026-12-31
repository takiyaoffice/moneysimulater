import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AmountField, AmountInput, DraftBanner, MemoField, MonthPicker } from '../components/forms'
import { Chevron, Down, Up } from '../components/icons'
import { BackHeader, Bar, Empty, Fab, Header, Money, Pick, Tabs, useAction, useFeedback, useGoBack, useQueryState, VIS_ITEMS } from '../components/ui'
import { annualSavings, findMonth, savingsOf, savingsRate, sumMap } from '../lib/calc'
import { FIXED_CATEGORY_IDS, VISIBILITY_LABEL } from '../lib/constants'
import { useDraft } from '../lib/draft'
import { addMonths, isMonth, monthLabel, signedYen, thisMonth, yen } from '../lib/format'
import { newId, remove, saveAll, updateProfile, useStore, write } from '../lib/store'
import type { AmountMap, Budget, Category, MonthlyFinance, Visibility } from '../lib/types'

const TABS = [['main', '収支'], ['budget', '予算'], ['history', '履歴']] as ['main' | 'budget' | 'history', string][]
const VIS = ['private', 'shared'] as const

function useMonthParam(): [string, (m: string) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get('month')
  const max = thisMonth()
  return [isMonth(raw) && raw <= max ? raw : max, (m) => setParams((p) => { p.set('month', m); return p }, { replace: true })]
}
/** 金額のある項目だけをカテゴリ順に。削除済みカテゴリも金額があれば残す */
const rowsOf = (cats: Category[], amounts: AmountMap) => cats.filter((c) => amounts[c.id]).map((c) => ({ name: c.name, amount: amounts[c.id] }))

function Accordion({ title, value, red, open: initial = true, children }: { title: string; value: number; red?: boolean; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial)
  return (
    <section className={`acc${red ? ' red' : ''}`}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>{title}<Money value={value} />{open ? <Up /> : <Down />}</button>
      {open && <div className="rows">{children}</div>}
    </section>
  )
}

export function FinancePage() {
  const [tab, setTab] = useQueryState('tab', ['main', 'budget', 'history'] as const, 'main')
  const [vis, setVis] = useQueryState<Visibility>('scope', VIS, 'private')
  const [month, setMonth] = useMonthParam()
  const q = `month=${month}&scope=${vis}`
  return (
    <main className="screen has-fab">
      <Header title="家計管理"><Pick small items={VIS_ITEMS} value={vis} onChange={setVis} /></Header>
      <Tabs items={TABS} value={tab} onChange={setTab} />
      {tab !== 'history' && <MonthPicker month={month} max={thisMonth()} onChange={setMonth} />}
      {tab === 'main' && <MonthView month={month} vis={vis} />}
      {tab === 'budget' && <BudgetView month={month} vis={vis} />}
      {tab === 'history' && <History vis={vis} />}
      <Fab label={tab === 'budget' ? '予算を設定' : '入力する'} to={tab === 'budget' ? `/finance/budget?${q}` : `/finance/input?${q}`} />
    </main>
  )
}

function MonthView({ month, vis }: { month: string; vis: Visibility }) {
  const s = useStore()
  const f = findMonth(s.monthlyFinances, month, vis)
  if (!f) return <Empty title={`${monthLabel(month)}の${VISIBILITY_LABEL[vis]}収支は未入力です`}>「入力する」から、月の合計をまとめて登録できます。</Empty>
  const rate = savingsRate(f)
  const target = findMonth(s.budgets, month, vis)?.savingsTarget
  const list = (cats: Category[], m: AmountMap) => rowsOf(cats, m).map((r) => <div key={r.name}>{r.name}<Money value={r.amount} /></div>)
  return (
    <div className="stack">
      <Accordion title="収入合計" value={f.incomeTotal}>{list(s.profile.incomeCategories, f.incomes)}</Accordion>
      <Accordion title="支出合計" value={f.expenseTotal} red>{list(s.profile.expenseCategories, f.expenses)}</Accordion>
      <Accordion title="貯蓄額" value={savingsOf(f)} open={false}>
        <div>貯蓄率<span className="num">{rate === null ? '—' : `${rate.toFixed(1)}%`}</span></div>
        {!!target && <div>貯蓄目標との差<span className="num">{signedYen(savingsOf(f) - target)}</span></div>}
      </Accordion>
      {f.memo && <section className="card"><h3 className="h3">メモ</h3><p style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{f.memo}</p></section>}
    </div>
  )
}

function BudgetView({ month, vis }: { month: string; vis: Visibility }) {
  const s = useStore()
  const b = findMonth(s.budgets, month, vis)
  const f = findMonth(s.monthlyFinances, month, vis)
  const saved = annualSavings(s.monthlyFinances, month.slice(0, 4))
  const goal = s.profile.annualSavingsGoal
  return (
    <div className="stack">
      {b ? <>
        <BudgetCard title="収入目標" target={b.incomeTarget} actual={f?.incomeTotal ?? 0} />
        <BudgetCard title="支出予算" target={b.expenseBudget} actual={f?.expenseTotal ?? 0} spend />
        <BudgetCard title="貯蓄目標" target={b.savingsTarget} actual={f ? savingsOf(f) : 0} />
        {!f && <p className="note">この月の収支が未入力のため、実績は 0 円で表示しています。</p>}
      </> : <Empty title={`${monthLabel(month)}の${VISIBILITY_LABEL[vis]}予算は未設定です`}>「予算を設定」から目標額を登録できます。</Empty>}
      {vis === 'private' && (
        <section className="card">
          <div className="row"><h2>年間貯蓄目標（{month.slice(0, 4)}年）</h2><Link className="link" to="/settings/profile">変更</Link></div>
          {goal > 0 ? <><p className="row" style={{ margin: '4px 0 10px' }}><span className="num">{yen(saved)} / {yen(goal)}</span><b className="num">{Math.floor((saved / goal) * 100)}%</b></p><Bar value={(saved / goal) * 100} thin /></>
            : <p className="sub">未設定です</p>}
        </section>
      )}
    </div>
  )
}
export function BudgetCard({ title, target, actual, spend }: { title: string; target: number; actual: number; spend?: boolean }) {
  const pct = target > 0 ? (actual / target) * 100 : null
  const diff = actual - target
  const over = !!spend && diff > 0
  return (
    <section className="card">
      <div className="row"><h2>{title}</h2><b className="num md">{pct === null ? '—' : `${Math.floor(pct)}%`}</b></div>
      <p className="row sub" style={{ margin: '8px 0 10px' }}><span>実績 <Money value={actual} /></span><span>{spend ? '予算' : '目標'} <Money value={target} /></span></p>
      <Bar value={pct ?? 0} thin over={over} />
      <p className="sub" style={{ marginTop: 10 }}>
        {spend ? (over ? <span className="down">予算を {yen(diff)} 超過</span> : <>予算の残り {yen(-diff)}</>) : diff >= 0 ? <span className="up">目標を {yen(diff)} 上回りました</span> : <>目標まであと {yen(-diff)}</>}
      </p>
    </section>
  )
}

function History({ vis }: { vis: Visibility }) {
  const s = useStore()
  const navigate = useNavigate()
  const list = s.monthlyFinances.filter((f) => f.visibility === vis).sort((a, b) => b.month.localeCompare(a.month))
  if (!list.length) return <Empty title="まだ履歴がありません">月次収支を入力すると、ここに並びます。</Empty>
  return (
    <div className="card" style={{ padding: '4px 18px' }}>
      {list.map((f) => (
        <button key={f.id} className="item" onClick={() => navigate(`/finance?month=${f.month}&scope=${vis}`)}>
          <span className="grow"><b>{monthLabel(f.month)}</b><span className="sub num">収入 {yen(f.incomeTotal)}<br />支出 {yen(f.expenseTotal)}</span></span>
          <span style={{ textAlign: 'right' }}><span className="sub">貯蓄</span><br /><Money value={savingsOf(f)} className={savingsOf(f) < 0 ? 'down' : ''} /></span><Chevron />
        </button>
      ))}
    </div>
  )
}

// ---- 入力 ----
function useScopeMonth() {
  const [vis, setVis] = useQueryState<Visibility>('scope', VIS, 'private')
  const [month, setMonth] = useMonthParam()
  return { vis, setVis, month, setMonth }
}
export function FinanceInput() {
  const p = useScopeMonth()
  return (
    <main className="screen plain">
      <BackHeader title="月次収支の入力" fallback="/finance" />
      <Tabs items={[['private', '個人の家計'], ['shared', '共有の家計']]} value={p.vis} onChange={p.setVis} />
      <MonthPicker month={p.month} max={thisMonth()} onChange={p.setMonth} />
      <FinanceForm key={`${p.month}_${p.vis}`} month={p.month} vis={p.vis} />
    </main>
  )
}
type FinanceDraft = Pick<MonthlyFinance, 'incomes' | 'expenses' | 'memo'>
const nonZero = (m: AmountMap) => Object.fromEntries(Object.entries(m).filter(([, v]) => v > 0))

function FinanceForm({ month, vis }: { month: string; vis: Visibility }) {
  const s = useStore()
  const id = `${month}_${vis}`
  const saved = findMonth(s.monthlyFinances, month, vis)
  const prev = findMonth(s.monthlyFinances, addMonths(month, -1), vis)
  const back = useGoBack('/finance')
  const { confirm } = useFeedback()
  const { busy, run } = useAction()
  const d = useDraft<FinanceDraft>(`${s.user.uid}:finance:${id}`, { incomes: saved?.incomes ?? {}, expenses: saved?.expenses ?? {}, memo: saved?.memo ?? '' })
  const incomeTotal = sumMap(d.value.incomes)
  const expenseTotal = sumMap(d.value.expenses)

  const submit = async () => {
    const data = { month, visibility: vis, incomes: nonZero(d.value.incomes), expenses: nonZero(d.value.expenses), incomeTotal, expenseTotal, memo: d.value.memo }
    if (await run(() => saveAll([write('monthlyFinances', id, !!saved, data)]), `${monthLabel(month)}の収支を保存しました`)) { d.clear(); back() }
  }
  const del = async () => {
    if (!(await confirm({ title: `${monthLabel(month)}の収支を削除しますか？`, body: 'この操作は取り消せません。', ok: '削除する', danger: true }))) return
    if (await run(() => remove('monthlyFinances', id), '削除しました')) { d.clear(); back() }
  }
  const copy = async () => {
    if ((incomeTotal || expenseTotal) && !(await confirm({ title: '前月の金額で上書きしますか？', body: '今入力されている金額は置き換わります。', ok: '上書きする' }))) return
    if (prev) d.patch({ incomes: prev.incomes, expenses: prev.expenses })
  }
  const fields = (key: 'incomes' | 'expenses', cats: Category[]) =>
    cats.filter((c) => !c.archived || d.value[key][c.id]).map((c) => (
      <div className="amount-row" key={c.id}><span>{c.name}</span>
        <AmountInput label={c.name} value={d.value[key][c.id] ?? 0} onChange={(v) => d.patch({ [key]: { ...d.value[key], [c.id]: v } })} /></div>
    ))
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DraftBanner show={d.restored} onDiscard={d.discard} />
      {prev && <button type="button" className="btn-ghost" style={{ marginTop: 0 }} onClick={copy}>前月の金額をコピー</button>}
      <section className="card"><div className="row" style={{ marginBottom: 8 }}><h2>収入</h2><Money size="md" value={incomeTotal} /></div>{fields('incomes', s.profile.incomeCategories)}</section>
      <section className="card"><div className="row" style={{ marginBottom: 8 }}><h2>支出</h2><Money size="md" value={expenseTotal} /></div>{fields('expenses', s.profile.expenseCategories)}
        <p className="note" style={{ marginTop: 8 }}>内訳が分からない分は「その他」にまとめて構いません。</p></section>
      <Link className="link" to="/finance/categories">カテゴリを編集<Chevron /></Link>
      <div className="summary"><div className="row"><span>貯蓄額（収入 − 支出）</span><Money size="md" value={incomeTotal - expenseTotal} /></div></div>
      <MemoField value={d.value.memo} onChange={(memo) => d.patch({ memo })} />
      <button className="btn" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
      {saved && <button type="button" className="btn danger" disabled={busy} onClick={del}>この月の収支を削除</button>}
    </form>
  )
}

export function BudgetForm() {
  const p = useScopeMonth()
  return (
    <main className="screen plain">
      <BackHeader title="予算の設定" fallback="/finance?tab=budget" />
      <Tabs items={[['private', '個人の家計'], ['shared', '共有の家計']]} value={p.vis} onChange={p.setVis} />
      <MonthPicker month={p.month} max={thisMonth()} onChange={p.setMonth} />
      <BudgetFields key={`${p.month}_${p.vis}`} month={p.month} vis={p.vis} />
    </main>
  )
}
function BudgetFields({ month, vis }: { month: string; vis: Visibility }) {
  const s = useStore()
  const id = `${month}_${vis}`
  const saved = findMonth(s.budgets, month, vis)
  const prev = s.budgets.filter((b) => b.visibility === vis && b.month < month).sort((a, b) => b.month.localeCompare(a.month))[0]
  const back = useGoBack('/finance?tab=budget')
  const { confirm } = useFeedback()
  const { busy, run } = useAction()
  // 未設定の月は直近の予算を初期値にして、毎月の入力を省く
  const src: Pick<Budget, 'incomeTarget' | 'expenseBudget' | 'savingsTarget'> | undefined = saved ?? prev
  const d = useDraft(`${s.user.uid}:budget:${id}`, { incomeTarget: src?.incomeTarget ?? 0, expenseBudget: src?.expenseBudget ?? 0, savingsTarget: src?.savingsTarget ?? 0 })
  const v = d.value
  const submit = async () => {
    if (await run(() => saveAll([write('budgets', id, !!saved, { month, visibility: vis, ...v })]), '予算を保存しました')) { d.clear(); back() }
  }
  const del = async () => {
    if (!(await confirm({ title: `${monthLabel(month)}の予算を削除しますか？`, ok: '削除する', danger: true }))) return
    if (await run(() => remove('budgets', id), '削除しました')) { d.clear(); back() }
  }
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <DraftBanner show={d.restored} onDiscard={d.discard} />
      {!saved && prev && <p className="note">{monthLabel(prev.month)}の予算を初期値として入れています。</p>}
      <AmountField label="収入目標" value={v.incomeTarget} onChange={(incomeTarget) => d.patch({ incomeTarget })} />
      <AmountField label="支出予算" value={v.expenseBudget} onChange={(expenseBudget) => d.patch({ expenseBudget })} />
      <AmountField label="貯蓄目標" value={v.savingsTarget} onChange={(savingsTarget) => d.patch({ savingsTarget })}
        note={v.incomeTarget > 0 && v.incomeTarget - v.expenseBudget !== v.savingsTarget ? `収入目標 − 支出予算 は ${yen(v.incomeTarget - v.expenseBudget)} です。` : undefined} />
      <button className="btn" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
      {saved && <button type="button" className="btn danger" disabled={busy} onClick={del}>この月の予算を削除</button>}
    </form>
  )
}

export function CategoriesPage() {
  const s = useStore()
  const [kind, setKind] = useQueryState('kind', ['expense', 'income'] as const, 'expense')
  return (
    <main className="screen plain">
      <BackHeader title="カテゴリの編集" fallback="/finance/input" />
      <Tabs items={[['expense', '支出'], ['income', '収入']]} value={kind} onChange={setKind} />
      <CategoryForm key={kind} initial={kind === 'expense' ? s.profile.expenseCategories : s.profile.incomeCategories}
        save={(list) => updateProfile(kind === 'expense' ? { expenseCategories: list } : { incomeCategories: list })} />
    </main>
  )
}
function CategoryForm({ initial, save }: { initial: Category[]; save: (l: Category[]) => ReturnType<typeof updateProfile> }) {
  const [list, setList] = useState(initial)
  const back = useGoBack('/finance/input')
  const { toast } = useFeedback()
  const { busy, run } = useAction()
  const edit = (id: string, p: Partial<Category>) => setList(list.map((c) => (c.id === id ? { ...c, ...p } : c)))
  const submit = async () => {
    const cleaned = list.map((c) => ({ ...c, name: c.name.trim() }))
    const names = cleaned.filter((c) => !c.archived).map((c) => c.name)
    if (names.some((n) => !n)) return toast('カテゴリ名を入力してください', true)
    if (new Set(names).size !== names.length) return toast('同じ名前のカテゴリがあります', true)
    if (await run(() => save(cleaned), 'カテゴリを保存しました')) back()
  }
  const hidden = list.filter((c) => c.archived)
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <div className="stack" style={{ gap: 10 }}>
        {list.filter((c) => !c.archived).map((c) => (
          <div className="row" key={c.id}><input className="input" aria-label="カテゴリ名" maxLength={20} value={c.name} onChange={(e) => edit(c.id, { name: e.target.value })} />
            {FIXED_CATEGORY_IDS.includes(c.id) ? <span className="note" style={{ width: 56, textAlign: 'center' }}>固定</span>
              : <button type="button" className="link down" style={{ width: 56, justifyContent: 'center' }} onClick={() => edit(c.id, { archived: true })}>非表示</button>}</div>
        ))}
        <button type="button" className="btn-ghost" disabled={list.length >= 100} onClick={() => setList([...list, { id: newId('budgets'), name: '' }])}>＋ カテゴリを追加</button>
      </div>
      {hidden.length > 0 && <div><p className="label">非表示のカテゴリ</p>{hidden.map((c) => <div className="row" key={c.id}>{c.name}<button type="button" className="link" onClick={() => edit(c.id, { archived: false })}>戻す</button></div>)}</div>}
      <p className="note">非表示にしても、過去に入力した金額はそのまま残ります。</p>
      <button className="btn" disabled={busy}>保存する</button>
    </form>
  )
}
