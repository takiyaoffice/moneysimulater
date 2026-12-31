import { describe, expect, it } from 'vitest'
import { annualSavings, balanceAt, baselineFromActuals, firstRecordedMonth, giftsBySender, giftSummary, netChange, netWorthAt, withBalance } from '../../src/lib/calc'
import { addMonths, lastMonths, monthDiff, monthRange, signedYen, yen } from '../../src/lib/format'
import type { Gift, GiftSender, MonthlyFinance, Visibility } from '../../src/lib/types'

const h = (visibility: Visibility, balances: Record<string, number>) => ({ visibility, balances })
const fin = (month: string, visibility: Visibility, incomes: Record<string, number>, expenseTotal: number) =>
  ({ month, visibility, incomes, expenses: {}, incomeTotal: Object.values(incomes).reduce((a, b) => a + b, 0), expenseTotal }) as unknown as MonthlyFinance

describe('日付と表示', () => {
  it('年をまたぐ月計算', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-05', -17)).toBe('2024-12')
    expect(monthDiff('2025-11', '2026-02')).toBe(3)
    expect(lastMonths('2026-01', 3)).toEqual(['2025-11', '2025-12', '2026-01'])
    expect(monthRange('2028-02')).toBe('2月1日〜2月29日')
  })
  it('金額表示', () => {
    expect(yen(-1234567)).toBe('-¥1,234,567')
    expect(signedYen(320000)).toBe('+¥320,000')
    expect(signedYen(0)).toBe('±¥0')
  })
})

describe('残高の履歴', () => {
  it('更新の無い月は直前を引き継ぎ、登録前は 0', () => {
    const a = { balances: { '2026-03': 300, '2026-01': 100 } }
    expect(['2025-12', '2026-01', '2026-02', '2026-03', '2027-01'].map((m) => balanceAt(a, m))).toEqual([0, 100, 100, 300, 300])
  })
  it('過去の月を修正しても最新残高は変わらない', () => {
    expect(withBalance({ '2026-01': 100, '2026-03': 300 }, '2026-02', 200)).toEqual({ balances: { '2026-01': 100, '2026-02': 200, '2026-03': 300 }, amount: 300 })
  })
})

describe('純資産', () => {
  // デザイン画像のホーム画面と同じ金額
  const assets = [h('private', { '2024-05': 6250000 }), h('shared', { '2024-05': 9100000 })]
  const debts = [h('private', { '2024-05': 1250000 }), h('shared', { '2024-05': 1240000 })]
  it('個人・共有・合計を別々に計算し、二重計上しない', () => {
    const n = netWorthAt(assets, debts, '2024-05')
    expect(n).toMatchObject({ privateAssets: 6250000, sharedAssets: 9100000, privateLiabilities: 1250000, sharedLiabilities: 1240000, privateNet: 5000000, sharedNet: 7860000, totalNet: 12860000 })
    expect(n.totalAssets - n.totalLiabilities).toBe(n.totalNet)
  })
  it('前月の記録が無ければ比較しない', () => {
    expect(netChange(assets, debts, '2024-05', 'total')).toBeNull()
    expect(netChange([h('private', { '2024-04': 100, '2024-05': 150 })], [], '2024-05', 'private')).toEqual({ diff: 50, pct: 50 })
    expect(netChange([h('private', { '2024-04': 100 }), h('shared', { '2024-05': 1 })], [], '2024-05', 'shared')).toBeNull()
    expect(firstRecordedMonth([])).toBeNull()
  })
})

describe('家計', () => {
  const list = [
    fin('2026-05', 'private', { salary: 400, bonus: 1000, extra: 50 }, 300), fin('2026-04', 'private', { salary: 300 }, 200),
    fin('2025-05', 'private', { salary: 9999 }, 0), fin('2026-05', 'shared', { other: 777 }, 7),
  ]
  it('年間貯蓄は個人・当年だけ', () => expect(annualSavings(list, '2026')).toBe(1150 + 100))
  it('基準値は直近12か月の平均で、ボーナスと臨時収入を月収から除く', () => {
    expect(baselineFromActuals(list, 'private', '2026-05')).toEqual({ monthlyIncome: 350, annualBonus: 1000, monthlyExpense: 250, months: 2 })
    expect(baselineFromActuals([], 'private', '2026-05').months).toBe(0)
  })
})

describe('ご祝儀', () => {
  const g = (senderId: string, amount: number, returnStatus: 'pending' | 'done') => ({ senderId, amount, returnStatus }) as Gift
  const gifts = [g('a', 50000, 'pending'), g('a', 30000, 'done'), g('b', 100000, 'done')]
  it('対応状況ごとの金額と、贈り主別の集計', () => {
    expect(giftSummary(gifts)).toEqual({ total: 180000, doneAmount: 130000, pendingAmount: 50000, doneCount: 2, pendingCount: 1 })
    expect(giftsBySender(gifts, [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as GiftSender[]).map((x) => [x.sender.id, x.count, x.total])).toEqual([['b', 1, 100000], ['a', 2, 80000], ['c', 0, 0]])
  })
})
