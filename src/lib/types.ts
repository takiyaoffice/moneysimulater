export type Visibility = 'private' | 'shared'
export type Scope = Visibility | 'total'

export interface Entity {
  id: string
  ownerUid: string
  visibility: Visibility
  createdAt: Date | null
  updatedAt: Date | null
}

export interface Category { id: string; name: string; archived?: boolean }

export interface Profile extends Entity {
  displayName: string
  annualSavingsGoal: number
  savingsRateGoal: number
  incomeCategories: Category[]
  expenseCategories: Category[]
  notifications: { monthlyInput: boolean; giftReturn: boolean; backup: boolean }
}

export type AmountMap = Record<string, number>

export interface MonthlyFinance extends Entity {
  month: string
  incomes: AmountMap
  expenses: AmountMap
  incomeTotal: number
  expenseTotal: number
  memo: string
}

export interface Budget extends Entity {
  month: string
  incomeTarget: number
  expenseBudget: number
  savingsTarget: number
}

export type AssetType = 'deposit' | 'cash' | 'securities' | 'nisa' | 'otherInvestment' | 'house' | 'car' | 'other'
export type LiabilityType = 'mortgage' | 'carLoan' | 'cardLoan' | 'otherLoan'

export interface Holding<T extends string = string> extends Entity {
  name: string
  type: T
  /** 最新残高。balances の最後の月と一致する */
  amount: number
  /** 年月 → 月末残高。値の無い月は直前の月を引き継ぐ */
  balances: AmountMap
  institution: string
  valuationDate: string
  memo: string
}
export type Asset = Holding<AssetType>
export type Liability = Holding<LiabilityType>

export interface LifeEvent extends Entity {
  name: string
  month: string
  amount: number
  direction: 'income' | 'expense'
  memo: string
}

export interface ScenarioSide {
  /** true のとき基準値（月収・年間ボーナス・月支出）を実績から自動計算する */
  auto: boolean
  monthlyIncome: number
  annualBonus: number
  monthlyExpense: number
  /** 昇給率（%/年） */
  raiseRate: number
  bonusChange: number
  livingChange: number
  fixedChange: number
  jobChangeMonth: string
  jobChangeIncome: number
  /** 毎月の元金返済額（支出に含まれている分） */
  monthlyPrincipal: number
}

export interface Scenario extends Entity {
  name: string
  private: ScenarioSide
  shared: ScenarioSide
  returnRate: number
  inflationRate: number
  excludedEventIds: string[]
}

export type SenderKind = 'individual' | 'couple' | 'family' | 'other'
export interface GiftSender extends Entity { name: string; kind: SenderKind; memo: string }

export interface Gift extends Entity {
  senderId: string
  eventName: string
  receivedDate: string
  amount: number
  item: string
  memo: string
  returnStatus: 'pending' | 'done'
  returnItem: string
  returnAmount: number
  returnDate: string
}

export interface Backup {
  id: string
  status: 'running' | 'success' | 'failed'
  kind: 'auto' | 'manual' | 'pre-restore'
  startedAt: Date | null
  finishedAt: Date | null
  docCount: number
  sizeBytes: number
  error: string
}

export interface AppData {
  monthlyFinances: MonthlyFinance[]
  budgets: Budget[]
  assets: Asset[]
  liabilities: Liability[]
  lifeEvents: LifeEvent[]
  simulationScenarios: Scenario[]
  giftSenders: GiftSender[]
  gifts: Gift[]
  backups: Backup[]
}
/** 画面から書き込めるコレクション（backups はサーバー専用） */
export type WritableCollection = Exclude<keyof AppData, 'backups'>
/** 保存時に画面側が用意する項目 */
export type Input<T extends Entity> = Omit<T, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>
