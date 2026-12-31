// 添付デザインに写っている金額を再現する、エミュレーター専用の表示確認データ
const M = '2024-05'
const P = '2024-04'
const holding = (visibility, name, type, amount, prev = amount) => ({ visibility, name, type, amount, balances: { [P]: prev, [M]: amount }, institution: '', valuationDate: '2024-05-20', memo: '' })
const finance = (month, incomes, expenses) => {
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
  return { [`${month}_private`]: { visibility: 'private', month, incomes, expenses, incomeTotal: sum(incomes), expenseTotal: sum(expenses), memo: '' } }
}
const gift = (senderId, receivedDate, eventName, amount, done) => ({
  visibility: 'shared', senderId, receivedDate, eventName, amount, item: '', memo: '', returnStatus: done ? 'done' : 'pending', returnItem: '', returnAmount: 0, returnDate: done ? '2024-05-01' : '',
})
const sender = (name) => ({ visibility: 'shared', name, kind: 'individual', memo: '' })
const event = (month, name, amount) => ({ visibility: 'shared', month, name, amount, direction: 'expense', memo: '' })
const side = (p) => ({ auto: false, monthlyIncome: 0, annualBonus: 0, monthlyExpense: 0, raiseRate: 0, bonusChange: 0, livingChange: 0, fixedChange: 0, jobChangeMonth: '', jobChangeIncome: 0, monthlyPrincipal: 0, ...p })
const scenario = (name, monthlyIncome) => ({ visibility: 'private', name, private: side({ monthlyIncome, monthlyExpense: 300000 }), shared: side({}), returnRate: 0, inflationRate: 0, excludedEventIds: [] })

export const designData = () => ({
  profile: { displayName: '山田 太郎', annualSavingsGoal: 2000000, savingsRateGoal: 20 },
  collections: {
    monthlyFinances: {
      ...finance('2023-12', { salary: 700000 }, { other: 580000 }), ...finance('2024-01', { salary: 670000 }, { other: 340000 }), ...finance('2024-02', { salary: 830000 }, { other: 500000 }),
      ...finance('2024-03', { salary: 700000 }, { other: 372500 }), ...finance(P, { salary: 660600 }, { other: 340300 }),
      ...finance(M, { salary: 400000, bonus: 100000, side: 20000 }, { housing: 95000, food: 60300, utilities: 18600, telecom: 11000, transport: 13800, other: 129100 }),
    },
    budgets: { [`${M}_private`]: { visibility: 'private', month: M, incomeTarget: 500000, expenseBudget: 330000, savingsTarget: 170000 } },
    assets: {
      a1: holding('private', '○○銀行 普通預金', 'deposit', 2250000), a2: holding('private', 'つみたて投資枠', 'nisa', 4000000, 3680000),
      a3: holding('shared', '夫婦の共有口座', 'deposit', 2070000), a4: holding('shared', '共有の証券口座', 'securities', 1280000), a5: holding('shared', '自宅', 'house', 4800000), a6: holding('shared', '自家用車', 'car', 950000),
    },
    liabilities: { l1: holding('private', '○○銀行', 'mortgage', 1250000), l2: holding('shared', '住宅ローン', 'mortgage', 750000), l3: holding('shared', 'リフォームローン', 'otherLoan', 490000) },
    lifeEvents: { e1: event('2025-12', '車の買い替え', 2000000), e2: event('2026-06', '海外旅行', 800000), e3: event('2028-04', '家電買い替え', 300000) },
    simulationScenarios: { base: scenario('基本シナリオ', 450000), opt: scenario('楽観シナリオ', 495000) },
    giftSenders: { s1: sender('田中 太郎'), s2: sender('佐藤 花子'), s3: sender('山田 一郎'), s4: sender('鈴木 健'), s5: sender('高橋 優') },
    gifts: { g1: gift('s1', '2024-04-20', '結婚式', 50000), g2: gift('s2', '2024-03-15', '結婚祝い', 30000, true), g3: gift('s3', '2024-02-10', '新築祝い', 100000, true), g4: gift('s4', '2024-01-05', '出産祝い', 10000), g5: gift('s5', '2023-12-25', '結婚祝い', 30000, true) },
  },
})
