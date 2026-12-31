import type { AssetType, Category, LiabilityType, SenderKind, Visibility } from './types'

export const VISIBILITY_LABEL: Record<Visibility, string> = { private: '個人', shared: '共有' }

export const DEFAULT_INCOME: Category[] = [
  { id: 'salary', name: '給与' },
  { id: 'bonus', name: 'ボーナス' },
  { id: 'side', name: '副収入' },
  { id: 'extra', name: '臨時収入' },
  { id: 'other', name: 'その他' },
]
export const DEFAULT_EXPENSE: Category[] = [
  { id: 'housing', name: '住居費' },
  { id: 'food', name: '食費' },
  { id: 'utilities', name: '水道光熱費' },
  { id: 'telecom', name: '通信費' },
  { id: 'transport', name: '交通費' },
  { id: 'daily', name: '日用品' },
  { id: 'leisure', name: '娯楽・交際費' },
  { id: 'insurance', name: '保険' },
  { id: 'other', name: 'その他' },
]
/** 計算で特別扱いするため、名称変更はできても非表示にはできない */
export const FIXED_CATEGORY_IDS = ['bonus', 'extra', 'other']

export const ASSET_TYPES: Record<AssetType, string> = {
  deposit: '銀行預金', cash: '現金', securities: '証券口座', nisa: 'NISA',
  otherInvestment: 'その他の投資資産', house: '住宅', car: '車', other: 'その他の資産',
}
export const LIABILITY_TYPES: Record<LiabilityType, string> = {
  mortgage: '住宅ローン', carLoan: '自動車ローン', cardLoan: 'カードローン', otherLoan: 'その他の借入金',
}
export const INVESTMENT_TYPES: string[] = ['securities', 'nisa', 'otherInvestment']

export const ASSET_GROUPS = [
  { name: '預金・現金', types: ['deposit', 'cash'], color: 'var(--c-deposit)' },
  { name: '投資（NISA・証券）', types: INVESTMENT_TYPES, color: 'var(--c-invest)' },
  { name: '不動産', types: ['house'], color: 'var(--c-estate)' },
  { name: 'その他資産', types: ['car', 'other'], color: 'var(--c-other)' },
]
export const LIABILITY_GROUPS = [
  { name: '住宅ローン', types: ['mortgage'], color: 'var(--c-deposit)' },
  { name: '自動車ローン', types: ['carLoan'], color: 'var(--c-invest)' },
  { name: 'カードローン', types: ['cardLoan'], color: 'var(--c-estate)' },
  { name: 'その他ローン', types: ['otherLoan'], color: 'var(--c-other)' },
]

export const SENDER_KINDS: Record<SenderKind, string> = { individual: '個人', couple: '夫婦', family: '家族', other: 'その他' }
export const GIFT_EVENTS = ['結婚式', '結婚祝い', '出産祝い', '新築祝い', '誕生日']
export const LIFE_EVENTS = ['結婚', '出産', '住宅購入', '車の購入', '旅行', '大型家電の購入']
