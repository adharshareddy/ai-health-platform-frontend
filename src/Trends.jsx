// How each lab value has moved across reports. Uses only values already in the reports.

function parseRange(text) {
  const m = String(text || "").match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/)
  return m ? [Number(m[1]), Number(m[2])] : null
}

// reports are newest-first; returns one series per test, oldest point first
export function buildSeries(reports) {
  const series = {}
  for (const r of [...reports].reverse()) {
    for (const m of r.metrics || []) {
      const key = m.rawName || m.test_name
      const value = Number(m.rawValue ?? m.value)
      if (!key || !Number.isFinite(value)) continue
      series[key] ??= { key, points: [] }
      series[key].name = m.name || key
      series[key].range = parseRange(m.normal || m.normal_range) || series[key].range
      series[key].points.push({ value, date: r.date })
    }
  }
  return Object.values(series).filter(s => s.points.length > 1)
}

// Judged by distance from the normal range, not by whether the number went up or down
export function judge({ points, range }) {
  const [prev, last] = points.slice(-2).map(p => p.value)
  if (prev === last) return { label: "No change", tone: "text-slate-500 bg-slate-100" }
  if (!range) return { label: last > prev ? "Up" : "Down", tone: "text-slate-600 bg-slate-100" }
  const away = v => Math.max(range[0] - v, v - range[1], 0)
  if (away(last) < away(prev)) return { label: "Improved", tone: "text-green-700 bg-green-50" }
  if (away(last) > away(prev)) return { label: "Worse", tone: "text-red-700 bg-red-50" }
  return away(last) === 0 ? { label: "Still normal", tone: "text-green-700 bg-green-50" } : { label: "No change", tone: "text-slate-500 bg-slate-100" }
}

function Chart({ points, range, name }) {
  const values = points.map(p => p.value)
  const all = range ? [...values, ...range] : values
  const min = Math.min(...all), max = Math.max(...all), pad = (max - min) * 0.1 || 1
  const x = i => 8 + (i * 444) / (points.length - 1)
  const y = v => 74 - ((v - (min - pad)) / (max - min + 2 * pad)) * 68
  return (
    <svg viewBox="0 0 460 80" className="w-full h-auto my-1" role="img"
      aria-label={`${name}: ${points.map(p => `${p.value} on ${p.date}`).join(", ")}`}>
      {range && <rect x="0" width="460" y={y(range[1])} height={Math.max(y(range[0]) - y(range[1]), 1)} fill="#dbeafe" />}
      <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke="#1d4ed8" strokeWidth="2" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.value)} r="3.5"
          fill={range && (p.value < range[0] || p.value > range[1]) ? "#dc2626" : "#1d4ed8"}>
          <title>{`${p.value} · ${p.date}`}</title>
        </circle>
      ))}
    </svg>
  )
}

export default function Trends({ reports }) {
  const series = buildSeries(reports)
  if (series.length === 0) return null
  return (
    <section className="mb-6">
      <h2 className="text-base font-semibold text-blue-900">What changed</h2>
      <p className="text-xs text-slate-500 mt-1 mb-3">Tests that appear in two or more reports. The shaded band is the normal range.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {series.map(s => {
          const [prev, last] = s.points.slice(-2)
          const verdict = judge(s)
          return (
            <div key={s.key} className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-700">{s.name}</p>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${verdict.tone}`}>{verdict.label}</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {prev.value} → <span className="font-semibold text-slate-800">{last.value}</span>
                {s.range && <span> · normal {s.range[0]}–{s.range[1]}</span>}
              </p>
              <Chart points={s.points} range={s.range} name={s.name} />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>{s.points[0].date}</span><span>{last.date}</span>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
