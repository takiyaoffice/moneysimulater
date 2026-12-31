import { describe, expect, it } from 'vitest'
import { allScenarios, baseScenario, emptySide, runScenario, scenarioEvents, simulateSide } from '../../src/lib/simulation'
import type { AppData, Asset, Liability, LifeEvent, Scenario, ScenarioSide, Visibility } from '../../src/lib/types'

const NOW = '2026-05'
const start = { cash: 1_000_000, investment: 0, liability: 0 }
const base = { monthlyIncome: 300_000, annualBonus: 0, monthlyExpense: 200_000 }
const none = { returnRate: 0, inflationRate: 0 }
const side = (p: Partial<ScenarioSide> = {}) => ({ ...emptySide(), ...p })
const ev = (p: Partial<LifeEvent>) => ({ id: 'e', visibility: 'private', direction: 'expense', amount: 0, month: '2027-01', name: 'x', ...p }) as LifeEvent

describe('simulateSide', () => {
  it('利回りなしなら毎月の貯蓄をそのまま積み上げる', () => {
    expect(simulateSide(start, side(), base, [], none, NOW)).toEqual([1_000_000, 2_200_000, 3_400_000, 4_600_000, 5_800_000, 7_000_000])
  })
  it('昇給は2年目から1年ごとに反映', () => {
    const r = simulateSide({ ...start, cash: 0 }, side({ raiseRate: 10 }), { ...base, monthlyExpense: 0 }, [], none, NOW)
    expect(r[1]).toBe(3_600_000)
    expect(r[2] - r[1]).toBe(3_960_000)
  })
  it('ボーナスは年額どおり、増減も加味する', () => {
    const r = simulateSide(start, side({ bonusChange: -200_000 }), { ...base, annualBonus: 1_000_000 }, [], none, NOW)
    expect(r[1]).toBe(2_200_000 + 800_000)
  })
  it('生活費・固定費の増減とインフレ', () => {
    const r = simulateSide({ ...start, cash: 0 }, side({ livingChange: 10_000, fixedChange: -5_000 }), { ...base, monthlyIncome: 0 }, [], { returnRate: 0, inflationRate: 10 }, NOW)
    expect(r[1]).toBe(-205_000 * 12)
    expect(r[2] - r[1]).toBe(-225_500 * 12)
  })
  it('転職は指定月から月収を置き換える', () => {
    const r = simulateSide(start, side({ jobChangeMonth: '2026-11', jobChangeIncome: 400_000 }), base, [], none, NOW)
    expect(r[1]).toBe(1_000_000 + 5 * 100_000 + 7 * 200_000)
  })
  it('利回りは投資資産だけに複利で効く', () => {
    const r = simulateSide({ cash: 1_000_000, investment: 1_000_000, liability: 0 }, side(), { monthlyIncome: 0, annualBonus: 0, monthlyExpense: 0 }, [], { returnRate: 5, inflationRate: 0 }, NOW)
    expect(r[1]).toBe(2_050_000)
    expect(r[5]).toBe(1_000_000 + Math.round(1_000_000 * 1.05 ** 5))
  })
  it('元金返済で負債が減り、完済後は手元に残る', () => {
    const r = simulateSide({ cash: 0, investment: 0, liability: 600_000 }, side({ monthlyPrincipal: 100_000 }), { ...base, monthlyIncome: 200_000 }, [], none, NOW)
    expect(r.slice(0, 3)).toEqual([-600_000, 600_000, 1_800_000])
  })
})

describe('runScenario', () => {
  const holding = (visibility: Visibility, type: string, amount: number) => ({ visibility, type, balances: { [NOW]: amount } })
  const data = {
    assets: [holding('private', 'deposit', 500), holding('private', 'nisa', 100), holding('shared', 'house', 1000)] as unknown as Asset[],
    liabilities: [holding('shared', 'mortgage', 300)] as unknown as Liability[],
    monthlyFinances: [], lifeEvents: [ev({ id: 'p', amount: 50 }), ev({ id: 's', amount: 70, visibility: 'shared', direction: 'income' }), ev({ id: 'now', amount: 9999, month: NOW }), ev({ id: 'far', amount: 9999, month: '2031-06' })],
  } satisfies Pick<AppData, 'assets' | 'liabilities' | 'monthlyFinances' | 'lifeEvents'>
  it('個人と共有を別々に計算し、合計は単純な和になる', () => {
    const r = runScenario(baseScenario(), data, NOW)
    expect([r.private[0], r.shared[0], r.total[0]]).toEqual([600, 700, 1300])
    expect([r.private[5], r.shared[5], r.total[5]]).toEqual([550, 770, 1320])
  })
  it('除外したイベントと期間外のイベントは反映しない', () => {
    const sc: Scenario = { ...baseScenario(), excludedEventIds: ['p'] }
    expect(scenarioEvents(sc, data.lifeEvents, NOW).map((e) => e.id)).toEqual(['s'])
    expect(runScenario(sc, data, NOW).private[5]).toBe(600)
  })
  it('基本シナリオは未保存でも先頭にあり、利回りは 0', () => {
    const other = { ...baseScenario(), id: 'x' }
    expect(allScenarios([other]).map((s) => s.id)).toEqual(['base', 'x'])
    expect(allScenarios([])[0].returnRate).toBe(0)
  })
})
