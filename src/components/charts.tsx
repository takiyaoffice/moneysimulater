import { useId, useState, type CSSProperties, type PointerEvent } from 'react'
import { yen } from '../lib/format'
import { sum } from '../lib/calc'

const css = (c: string) => ({ '--c': c }) as CSSProperties

export function Donut({ slices, size, thickness, label }: { slices: { name: string; value: number; color: string }[]; size: number; thickness: number; label: string }) {
  const list = slices.filter((s) => s.value > 0)
  const total = sum(list.map((s) => s.value))
  const r = (size - thickness) / 2
  const len = 2 * Math.PI * r
  const gap = list.length > 1 ? 1.5 : 0
  let at = 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} style={{ flex: 'none', maxWidth: '100%', height: 'auto' }}>
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`} fill="none" strokeWidth={thickness}>
        {!total && <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--track)" />}
        {list.map((s) => {
          const arc = (s.value / total) * len
          const el = <circle key={s.name} cx={size / 2} cy={size / 2} r={r} stroke={s.color} strokeDasharray={`${Math.max(arc - gap, 0.5)} ${len}`} strokeDashoffset={-at} />
          at += arc
          return el
        })}
      </g>
    </svg>
  )
}

export interface Series { name: string; color: string; values: (number | null)[]; area?: boolean; hollow?: boolean }

function ticksFor(min: number, max: number) {
  const span = max - min || 1
  const raw = span / 3
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw)!
  const from = Math.floor(min / step)
  const to = Math.ceil(max / step)
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(10)))
}

const W = 340

/** 棒・折れ線の共用グラフ。縦軸は 1 本だけ */
export function Chart({ labels, bars = [], lines = [], unit, goal, height = 240, legend = true, title }: {
  labels: string[]; bars?: Series[]; lines?: Series[]; unit: 'man' | 'pct'; goal?: number; height?: number; legend?: boolean; title: string
}) {
  const gid = useId()
  const [active, setActive] = useState<number | null>(null)
  const series = [...bars, ...lines]
  const scale = unit === 'man' ? 10000 : 1
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null).map((v) => v / scale)
  if (goal !== undefined) all.push(goal)
  const ticks = ticksFor(Math.min(0, ...all), Math.max(0, ...all, unit === 'pct' ? 30 : 0.0003))
  const lo = ticks[0]
  const hi = ticks.at(-1)!
  const tickText = ticks.map((t) => t.toLocaleString('ja-JP', { maximumFractionDigits: 4 }))
  const left = Math.max(30, Math.max(...tickText.map((t) => t.length)) * 7.6 + 8)
  const right = bars.length ? W : W - 14
  const top = 34
  const bottom = height - 30
  const n = labels.length
  const x = (i: number) => bars.length ? left + ((i + 0.5) * (right - left)) / n : left + 6 + (n === 1 ? 0 : (i * (right - left - 6)) / (n - 1))
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top)
  const barW = bars.length ? Math.min(12, (right - left) / n / (bars.length + 1.4)) : 0
  const every = Math.ceil(n / 6)
  const fmt = (v: number | null) => (v === null ? '—' : unit === 'man' ? yen(v) : `${v.toFixed(1)}%`)

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
    setActive(best)
  }
  return (
    <div className="chart">
      {legend && series.length > 1 && (
        <div className="legend">
          {bars.map((s) => <span key={s.name}><i style={css(s.color)} />{s.name}</span>)}
          {lines.map((s) => <span key={s.name}><i className="line" style={css(s.color)} />{s.name}</span>)}
        </div>
      )}
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={title} onPointerDown={onMove} onPointerMove={onMove} onPointerLeave={() => setActive(null)}>
          <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f62cf" stopOpacity=".16" /><stop offset="1" stopColor="#2f62cf" stopOpacity=".03" /></linearGradient></defs>
          <text x="0" y="13">{unit === 'man' ? '(万円)' : '(%)'}</text>
          {ticks.map((t, i) => (
            <g key={t}><line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#dfe2ea' : '#f1f2f6'} strokeWidth="1.3" />
              <text x={left - 8} y={y(t) + 4.500} textAnchor="end">{tickText[i]}</text></g>
          ))}
          <line x1={left} x2={left} y1={top - 6} y2={bottom} stroke="#e9ebf1" strokeWidth="1.300" />
          {labels.map((l, i) => (n - 1 - i) % every === 0 && <text key={i} x={x(i)} y={height - 8} textAnchor="middle">{l}</text>)}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={top} y2={bottom} stroke="#b9c4da" strokeDasharray="3 3" />}
          {bars.map((s, k) => s.values.map((v, i) => {
            if (!v) return null
            const a = y(v / scale)
            const b = y(0)
            return <rect key={`${k}-${i}`} x={x(i) - (barW + 0.800) * (bars.length / 2 - k)} width={barW} y={Math.min(a, b)} height={Math.max(1, Math.abs(a - b))} rx="2" fill={s.color} />
          }))}
          {goal !== undefined && <>
            <line x1={left} x2={right} y1={y(goal)} y2={y(goal)} stroke="#8ccbbd" strokeWidth="1.300" strokeDasharray="4 4" />
            <text x={right} y={16} textAnchor="end">目標 {goal}%</text>
          </>}
          {lines.map((s) => {
            // 欠測は線をつながない
            const runs: [number, number][][] = []
            let run: [number, number][] = []
            s.values.forEach((v, i) => {
              if (v === null) { if (run.length) runs.push(run); run = [] } else run.push([x(i), y(v / scale)])
            })
            if (run.length) runs.push(run)
            return (
              <g key={s.name}>
                {runs.map((pts, i) => {
                  const d = pts.map((p) => p.join(',')).join(' L')
                  return <g key={i}>
                    {s.area && <path d={`M${pts[0][0]},${y(0)} L${d} L${pts.at(-1)![0]},${y(0)}z`} fill={`url(#${gid})`} />}
                    <path d={`M${d}`} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
                    {pts.map((p, j) => <circle key={j} cx={p[0]} cy={p[1]} r={s.hollow ? 3 : 3.600} fill={s.hollow ? '#fff' : s.color} stroke={s.color} strokeWidth="1.800" />)}
                  </g>
                })}
              </g>
            )
          })}
        </svg>
        {active !== null && (
          <div className="tip" style={{ left: `clamp(80px, ${(x(active) / W) * 100}%, calc(100% - 80px))` }}>
            {labels[active]}
            {series.map((s) => <div key={s.name}><i style={css(s.color)} />{s.name}<b>{fmt(s.values[active])}</b></div>)}
          </div>
        )}
      </div>
    </div>
  )
}
