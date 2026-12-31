import { Link, useNavigate } from 'react-router'
import { Donut } from '../components/charts'
import { Bell, Chevron } from '../components/icons'
import { BackHeader, Bar, ChangeText, Empty, Header, Money } from '../components/ui'
import { annualSavings, assetsOf, balanceAt, findMonth, giftSummary, liabilitiesOf, netChange, netOf, netWorthAt, savingsOf, sum } from '../lib/calc'
import { ASSET_GROUPS } from '../lib/constants'
import { addMonths, monthLabel, monthRange, thisMonth, yen } from '../lib/format'
import { useStore } from '../lib/store'
import type { Visibility } from '../lib/types'

export function HomePage() {
  const s = useStore()
  const navigate = useNavigate()
  const month = thisMonth()
  const finance = findMonth(s.monthlyFinances, month, 'private')
  const net = netWorthAt(s.assets, s.liabilities, month)
  const saved = annualSavings(s.monthlyFinances, month.slice(0, 4))
  const goal = s.profile.annualSavingsGoal
  const rate = goal ? Math.floor((saved / goal) * 100) : 0
  const notices = useNotices()
  const slices = ASSET_GROUPS.map((g) => ({ ...g, value: sum(s.assets.filter((a) => g.types.includes(a.type)).map((a) => balanceAt(a, month))) }))

  const column = (v: Visibility, name: string) => (
    <div><dl>
      <dt className="key">{name}資産</dt><dd className="first"><Money size="lg" value={assetsOf(net, v)} /></dd>
      <dt>{name}負債</dt><dd><Money size="lg" value={liabilitiesOf(net, v)} /></dd>
      <dt>純資産</dt><dd><Money size="lg" value={netOf(net, v)} /></dd>
    </dl></div>
  )
  return (
    <main className="screen">
      <Header title="ホーム" home>
        <Link to="/notifications" className="icon-btn" aria-label={`お知らせ ${notices.length}件`}><Bell />{notices.length > 0 && <i className="dot" />}</Link>
      </Header>
      <div className="stack">
        <button className="hero" onClick={() => navigate(finance ? '/finance' : `/finance/input?month=${month}`)}>
          <div className="hero-head">今月の収支<span>{monthRange(month)}</span>{!finance && <em>未入力</em>}</div>
          <div className="row">収入<Money value={finance?.incomeTotal ?? 0} /></div>
          <div className="row">支出<Money value={finance?.expenseTotal ?? 0} /></div>
          <div className="row total">貯蓄<Money value={finance ? savingsOf(finance) : 0} /></div>
        </button>
        <Link to="/assets" className="card networth">
          <div><p className="label">純資産総額</p><p className="xl"><Money size="xl" value={net.totalNet} /></p>
            <ChangeText value={netChange(s.assets, s.liabilities, month, 'total')} /></div>
          <Donut slices={slices} size={96} thickness={17} label="資産の内訳" />
        </Link>
        <section className="card cols" aria-label="個人と共有の内訳">{column('private', '個人')}{column('shared', '共有')}</section>
        <Link to="/finance?tab=budget" className="card">
          <p className="label">年間貯蓄目標</p>
          {goal > 0 ? <>
            <div className="row" style={{ alignItems: 'flex-end', marginBottom: 11 }}>
              <span className="num"><b style={{ fontSize: 18.5, fontWeight: 600 }}>{yen(saved)}</b><span className="sub" style={{ fontSize: 16.5 }}> / {yen(goal)}</span></span>
              <span style={{ textAlign: 'right' }}><span className="sub">達成率</span><br /><b className="num" style={{ fontSize: 19, fontWeight: 600 }}>{rate}%</b></span>
            </div><Bar value={rate} />
          </> : <p className="link">目標を設定する<Chevron /></p>}
        </Link>
      </div>
    </main>
  )
}

interface Notice { text: string; to: string }
export function useNotices(): Notice[] {
  const s = useStore()
  const n = s.profile.notifications
  const month = thisMonth()
  const out: Notice[] = []
  if (n.monthlyInput) {
    const prev = addMonths(month, -1)
    // 使い始める前の月は催促しない
    const started = s.profile.createdAt ? s.profile.createdAt < new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1) : false
    if (started && !findMonth(s.monthlyFinances, prev, 'private')) out.push({ text: `${monthLabel(prev)}の収支が未入力です`, to: `/finance/input?month=${prev}` })
    if (new Date().getDate() >= 25 && !findMonth(s.monthlyFinances, month, 'private')) out.push({ text: `${monthLabel(month)}の収支を入力しましょう`, to: `/finance/input?month=${month}` })
  }
  const pending = giftSummary(s.gifts).pendingCount
  if (n.giftReturn && pending) out.push({ text: `お返しが未対応のものが${pending}件あります`, to: '/gifts?tab=pending' })
  const latest = [...s.backups].sort((a, b) => (b.startedAt?.getTime() ?? 0) - (a.startedAt?.getTime() ?? 0))[0]
  if (n.backup && latest?.status === 'failed') out.push({ text: '直近のバックアップに失敗しました', to: '/settings/backup' })
  return out
}
export function NotificationsPage() {
  const notices = useNotices()
  return (
    <main className="screen plain"><BackHeader title="お知らせ" fallback="/" />
      {notices.length ? <div className="card menu">{notices.map((n) => <Link key={n.text} to={n.to}><Bell size={24} />{n.text}<span className="chev"><Chevron /></span></Link>)}</div>
        : <Empty title="お知らせはありません">未入力の月や未対応のお返しがあると、ここに表示されます。</Empty>}
    </main>
  )
}
