import { addMonths, lastMonths } from './format'
import type { AmountMap, Gift, GiftSender, Holding, MonthlyFinance, Scope, Visibility } from './types'

export const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0)
export const sumMap = (m: AmountMap) => sum(Object.values(m))

/** month 時点の残高。登録前の月は 0 */
export function balanceAt(h: Pick<Holding, 'balances'>, month: string): number {
  let latest = ''
  for (const m of Object.keys(h.balances)) if (m <= month && m > latest) latest = m
  return latest ? h.balances[latest] : 0
}
/** 残高マップに 1 か月分を書き込み、最新残高を返す */
export function withBalance(balances: AmountMap, month: string, amount: number) {
  const next = { ...balances, [month]: amount }
  const latest = Object.keys(next).sort().at(-1)!
  return { balances: next, amount: next[latest] }
}

export interface NetWorth {
  privateAssets: number; sharedAssets: number
  privateLiabilities: number; sharedLiabilities: number
  privateNet: number; sharedNet: number
  totalAssets: number; totalLiabilities: number; totalNet: number
}
type H = Pick<Holding, 'balances' | 'visibility'>

export function netWorthAt(assets: H[], liabilities: H[], month: string): NetWorth {
  const total = (list: H[], v: Visibility) => sum(list.filter((h) => h.visibility === v).map((h) => balanceAt(h, month)))
  const privateAssets = total(assets, 'private')
  const sharedAssets = total(assets, 'shared')
  const privateLiabilities = total(liabilities, 'private')
  const sharedLiabilities = total(liabilities, 'shared')
  const privateNet = privateAssets - privateLiabilities
  const sharedNet = sharedAssets - sharedLiabilities
  return {
    privateAssets, sharedAssets, privateLiabilities, sharedLiabilities, privateNet, sharedNet,
    totalAssets: privateAssets + sharedAssets,
    totalLiabilities: privateLiabilities + sharedLiabilities,
    totalNet: privateNet + sharedNet,
  }
}
export const netOf = (n: NetWorth, s: Scope) => (s === 'private' ? n.privateNet : s === 'shared' ? n.sharedNet : n.totalNet)
export const assetsOf = (n: NetWorth, s: Scope) => (s === 'private' ? n.privateAssets : s === 'shared' ? n.sharedAssets : n.totalAssets)
export const liabilitiesOf = (n: NetWorth, s: Scope) =>
  s === 'private' ? n.privateLiabilities : s === 'shared' ? n.sharedLiabilities : n.totalLiabilities
export const inScope = <T extends { visibility: Visibility }>(list: T[], s: Scope) =>
  s === 'total' ? list : list.filter((x) => x.visibility === s)

/** 最初に残高が記録された月。無ければ null */
export function firstRecordedMonth(list: Pick<Holding, 'balances'>[]): string | null {
  return list.flatMap((h) => Object.keys(h.balances)).sort()[0] ?? null
}

export interface Change { diff: number; pct: number | null }
/** 前月以前の記録が無いときは比較できないので null */
export function netChange(assets: H[], liabilities: H[], month: string, scope: Scope): Change | null {
  const items = [...inScope(assets, scope), ...inScope(liabilities, scope)]
  const prev = addMonths(month, -1)
  const first = firstRecordedMonth(items)
  if (!first || first > prev) return null
  return change(netOf(netWorthAt(assets, liabilities, month), scope), netOf(netWorthAt(assets, liabilities, prev), scope))
}
export function change(now: number, before: number): Change {
  return { diff: now - before, pct: before === 0 ? null : ((now - before) / Math.abs(before)) * 100 }
}

export const savingsOf = (f: Pick<MonthlyFinance, 'incomeTotal' | 'expenseTotal'>) => f.incomeTotal - f.expenseTotal
export const savingsRate = (f: Pick<MonthlyFinance, 'incomeTotal' | 'expenseTotal'>) =>
  f.incomeTotal > 0 ? (savingsOf(f) / f.incomeTotal) * 100 : null
export const findMonth = <T extends { month: string; visibility: Visibility }>(list: T[], month: string, v: Visibility) =>
  list.find((x) => x.month === month && x.visibility === v)

/** その年（1〜12月）の個人の貯蓄合計 */
export const annualSavings = (list: MonthlyFinance[], year: string) =>
  sum(list.filter((f) => f.visibility === 'private' && f.month.startsWith(`${year}-`)).map(savingsOf))

export interface Baseline { monthlyIncome: number; annualBonus: number; monthlyExpense: number; months: number }
/** 直近 12 か月の入力済みデータから、シミュレーションの基準値を作る */
export function baselineFromActuals(list: MonthlyFinance[], v: Visibility, currentMonth: string): Baseline {
  const range = new Set(lastMonths(currentMonth, 12))
  const rows = list.filter((f) => f.visibility === v && range.has(f.month))
  if (!rows.length) return { monthlyIncome: 0, annualBonus: 0, monthlyExpense: 0, months: 0 }
  const bonus = sum(rows.map((f) => f.incomes.bonus ?? 0))
  const extra = sum(rows.map((f) => f.incomes.extra ?? 0))
  return {
    monthlyIncome: Math.round((sum(rows.map((f) => f.incomeTotal)) - bonus - extra) / rows.length),
    annualBonus: bonus,
    monthlyExpense: Math.round(sum(rows.map((f) => f.expenseTotal)) / rows.length),
    months: rows.length,
  }
}

export function giftSummary(gifts: Gift[]) {
  const done = gifts.filter((g) => g.returnStatus === 'done')
  const total = sum(gifts.map((g) => g.amount))
  const doneAmount = sum(done.map((g) => g.amount))
  return { total, doneAmount, pendingAmount: total - doneAmount, doneCount: done.length, pendingCount: gifts.length - done.length }
}
export function giftsBySender(gifts: Gift[], senders: GiftSender[]) {
  return senders
    .map((sender) => {
      const list = gifts.filter((g) => g.senderId === sender.id)
      return { sender, count: list.length, ...giftSummary(list) }
    })
    .sort((a, b) => b.total - a.total)
}
export function giftsByEvent(gifts: Gift[]) {
  return [...new Set(gifts.map((g) => g.eventName))]
    .map((event) => {
      const list = gifts.filter((g) => g.eventName === event)
      return { event, count: list.length, ...giftSummary(list) }
    })
    .sort((a, b) => b.total - a.total)
}
