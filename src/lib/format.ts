const pad = (n: number) => String(n).padStart(2, '0')

export const yen = (n: number) => `${n < 0 ? '-' : ''}¥${Math.abs(Math.round(n)).toLocaleString('ja-JP')}`
export const signedYen = (n: number) => `${n < 0 ? '-' : n > 0 ? '+' : '±'}¥${Math.abs(Math.round(n)).toLocaleString('ja-JP')}`
export const signedPct = (n: number, digits = 1) => `${n < 0 ? '-' : n > 0 ? '+' : '±'}${Math.abs(n).toFixed(digits)}%`

export const toMonth = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
export const toDate = (d: Date) => `${toMonth(d)}-${pad(d.getDate())}`
export const thisMonth = () => toMonth(new Date())
export const today = () => toDate(new Date())

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`
}
/** to が from の何か月後か */
export function monthDiff(from: string, to: string): number {
  const [y1, m1] = from.split('-').map(Number)
  const [y2, m2] = to.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}
export const isMonth = (v: string | null): v is string => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
/** end を最後とする n か月分（古い順） */
export const lastMonths = (end: string, n: number) => Array.from({ length: n }, (_, i) => addMonths(end, i - n + 1))

export const monthLabel = (month: string) => `${month.slice(0, 4)}年${Number(month.slice(5, 7))}月`
export const shortMonth = (month: string) => `${Number(month.slice(5, 7))}月`
export const dateLabel = (d: string) => `${monthLabel(d)}${Number(d.slice(8, 10))}日`
export const slashDate = (d: string) => d.replaceAll('-', '/')
export const dateTimeLabel = (d: Date | null) =>
  d ? `${slashDate(toDate(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}` : '—'
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number)
  return `${m}月1日〜${m}月${new Date(y, m, 0).getDate()}日`
}
