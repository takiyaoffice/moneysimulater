import { baselineFromActuals, inScope, netWorthAt, sum, balanceAt, type Baseline } from './calc'
import { INVESTMENT_TYPES } from './constants'
import { addMonths, monthDiff } from './format'
import type { AppData, LifeEvent, Scenario, ScenarioSide, Visibility } from './types'

export const YEARS = 5
export const BASE_ID = 'base'

export const emptySide = (): ScenarioSide => ({
  auto: true, monthlyIncome: 0, annualBonus: 0, monthlyExpense: 0, raiseRate: 0, bonusChange: 0,
  livingChange: 0, fixedChange: 0, jobChangeMonth: '', jobChangeIncome: 0, monthlyPrincipal: 0,
})
export const baseScenario = (): Scenario => ({
  id: BASE_ID, ownerUid: '', visibility: 'private', createdAt: null, updatedAt: null,
  name: '基本シナリオ', private: emptySide(), shared: emptySide(), returnRate: 0, inflationRate: 0, excludedEventIds: [],
})
/** 基本シナリオは未保存でも必ず先頭に出す */
export function allScenarios(saved: Scenario[]): Scenario[] {
  const others = saved
    .filter((s) => s.id !== BASE_ID)
    .sort((a, b) => (a.createdAt?.getTime() ?? Infinity) - (b.createdAt?.getTime() ?? Infinity))
  return [saved.find((s) => s.id === BASE_ID) ?? baseScenario(), ...others]
}

export interface SideStart { cash: number; investment: number; liability: number }
export interface SideOptions { returnRate: number; inflationRate: number }

/** 0〜5 年後の純資産（個人・共有いずれか一方） */
export function simulateSide(
  start: SideStart, side: ScenarioSide, base: Omit<Baseline, 'months'>, events: LifeEvent[],
  { returnRate, inflationRate }: SideOptions, currentMonth: string,
): number[] {
  let { cash, investment, liability } = start
  const monthlyReturn = (1 + returnRate / 100) ** (1 / 12) - 1
  const raise = 1 + side.raiseRate / 100
  const inflation = 1 + inflationRate / 100
  const jobAt = side.jobChangeMonth ? monthDiff(currentMonth, side.jobChangeMonth) : Infinity
  const result = [Math.round(cash + investment - liability)]

  for (let i = 1; i <= YEARS * 12; i++) {
    const month = addMonths(currentMonth, i)
    const year = Math.floor((i - 1) / 12)
    // 転職後は、転職時点を起点に 1 年ごとの昇給を適用し直す
    const income = i >= jobAt
      ? side.jobChangeIncome * raise ** Math.floor((i - Math.max(jobAt, 1)) / 12)
      : base.monthlyIncome * raise ** year
    const bonus = i % 6 === 0 ? (Math.max(0, base.annualBonus + side.bonusChange) * raise ** year) / 2 : 0
    const expense = Math.max(0, base.monthlyExpense + side.livingChange + side.fixedChange) * inflation ** year
    const paid = Math.min(side.monthlyPrincipal, liability)
    liability -= paid
    investment *= 1 + monthlyReturn
    // 返済額は支出に含まれている。完済後に浮いた分は手元に残る
    cash += income + bonus - expense + (side.monthlyPrincipal - paid)
    for (const e of events) if (e.month === month) cash += e.direction === 'income' ? e.amount : -e.amount
    if (i % 12 === 0) result.push(Math.round(cash + investment - liability))
  }
  return result
}

export interface SimulationResult { private: number[]; shared: number[]; total: number[]; events: LifeEvent[] }

export const isUpcoming = (e: LifeEvent, currentMonth: string) => {
  const d = monthDiff(currentMonth, e.month)
  return d >= 1 && d <= YEARS * 12
}
export const scenarioEvents = (s: Scenario, events: LifeEvent[], currentMonth: string) =>
  events
    .filter((e) => !s.excludedEventIds.includes(e.id) && isUpcoming(e, currentMonth))
    .sort((a, b) => a.month.localeCompare(b.month))

type Source = Pick<AppData, 'assets' | 'liabilities' | 'monthlyFinances' | 'lifeEvents'>

export function resolveBaseline(side: ScenarioSide, data: Source, v: Visibility, currentMonth: string): Baseline {
  return side.auto ? baselineFromActuals(data.monthlyFinances, v, currentMonth) : { ...side, months: 0 }
}

export function runScenario(s: Scenario, data: Source, currentMonth: string): SimulationResult {
  const events = scenarioEvents(s, data.lifeEvents, currentMonth)
  const net = netWorthAt(data.assets, data.liabilities, currentMonth)
  const run = (v: Visibility) => {
    const investment = sum(
      inScope(data.assets, v).filter((a) => INVESTMENT_TYPES.includes(a.type)).map((a) => balanceAt(a, currentMonth)),
    )
    const assets = v === 'private' ? net.privateAssets : net.sharedAssets
    const liability = v === 'private' ? net.privateLiabilities : net.sharedLiabilities
    return simulateSide(
      { cash: assets - investment, investment, liability }, s[v], resolveBaseline(s[v], data, v, currentMonth),
      events.filter((e) => e.visibility === v), s, currentMonth,
    )
  }
  const p = run('private')
  const sh = run('shared')
  return { private: p, shared: sh, total: p.map((n, i) => n + sh[i]), events }
}
