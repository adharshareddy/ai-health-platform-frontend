import Trends from "./Trends"
export default function Timeline({ reports = [] }) {
  const scoreColor = s => s >= 80 ? "text-green-600" : s >= 60 ? "text-yellow-600" : "text-red-500"
  const scoreBg    = s => s >= 80 ? "bg-green-50"    : s >= 60 ? "bg-yellow-50"    : "bg-red-50"

  if (reports.length === 0) {
    return (
      <div>
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-blue-900">Health Timeline</h1>
          <p className="text-slate-400 mt-1 text-sm">Your health trend across reports</p>
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-16 text-center">
          <div className="text-6xl mb-4">📈</div>
          <h2 className="text-xl font-bold text-blue-900">No Reports Yet</h2>
          <p className="text-slate-400 text-sm mt-2">
            Upload medical reports to see your health timeline here.
          </p>
        </div>
      </div>
    )
  }

  // Reports arrive newest-first — index 0 is the latest report.
  const latest  = reports[0]
  const highest = reports.reduce((a,b) => a.healthScore > b.healthScore ? a : b)
  const lowest  = reports.reduce((a,b) => a.healthScore < b.healthScore ? a : b)
  const trend   = reports.length > 1
    ? latest.healthScore - reports[1].healthScore
    : null

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-blue-900">Health Timeline</h1>
        <p className="text-slate-400 mt-1 text-sm">Based on {reports.length} uploaded report{reports.length>1?"s":""}</p>
      </div>

      {/* Trend Banner */}
      {trend !== null && (
        <div className={`rounded-2xl px-6 py-4 mb-6 flex items-center gap-4 border
          ${trend < 0
            ? "bg-red-50 border-red-100"
            : trend > 0
            ? "bg-green-50 border-green-100"
            : "bg-blue-50 border-blue-100"}`}>
          <span className="text-2xl">{trend < 0 ? "📉" : trend > 0 ? "📈" : "➡️"}</span>
          <div>
            <p className={`font-semibold text-sm ${trend < 0 ? "text-red-700" : trend > 0 ? "text-green-700" : "text-blue-700"}`}>
              {trend < 0
                ? `Health score dropped ${Math.abs(trend)} pts since last report`
                : trend > 0
                ? `Health score improved ${trend} pts since last report`
                : "Health score unchanged since last report"}
            </p>
            <p className={`text-xs mt-0.5 ${trend < 0 ? "text-red-400" : trend > 0 ? "text-green-500" : "text-blue-400"}`}>
              {trend < 0 ? "Consider consulting a doctor soon." : trend > 0 ? "Great progress — keep it up!" : "Continue monitoring your health."}
            </p>
          </div>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <p className="text-slate-400 text-xs mb-1">Latest Score</p>
          <p className={`text-4xl font-bold ${scoreColor(latest.healthScore)}`}>{latest.healthScore}</p>
          <p className="text-slate-400 text-xs mt-1">{latest.date}</p>
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <p className="text-slate-400 text-xs mb-1">Best Score</p>
          <p className="text-4xl font-bold text-green-600">{highest.healthScore}</p>
          <p className="text-slate-400 text-xs mt-1">{highest.reportType}</p>
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <p className="text-slate-400 text-xs mb-1">Reports Uploaded</p>
          <p className="text-4xl font-bold text-blue-900">{reports.length}</p>
          <p className="text-slate-400 text-xs mt-1">Total records</p>
        </div>
      </div>

      <Trends reports={reports} />

      {/* Report Cards */}
      <div className="flex flex-col gap-4 mb-6">
        {reports.map((r, i) => (
          <div key={i} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 hover:-translate-y-0.5 hover:shadow-md transition-all">
            <div className="flex items-center gap-5">
              {/* Index */}
              <div className="w-12 h-12 rounded-2xl bg-blue-50 flex flex-col items-center justify-center flex-shrink-0">
                <span className="text-blue-700 font-bold text-xs">#{reports.length - i}</span>
              </div>

              {/* Report Info */}
              <div className="flex-1">
                <p className="font-semibold text-slate-700 text-sm">{r.fileName}</p>
                <p className="text-slate-400 text-xs mt-0.5">{r.reportType} · {r.date}</p>

                {/* Key Metrics */}
                <div className="flex gap-4 mt-3 flex-wrap">
                  {r.metrics.slice(0,4).map((m,j) => (
                    <div key={j} className="text-xs">
                      <span className="text-slate-400">{m.name}: </span>
                      <span className={`font-semibold
                        ${m.status==="High" ? "text-red-500"
                        : m.status==="Borderline" ? "text-yellow-600"
                        : "text-green-600"}`}>
                        {m.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Score */}
              <div className={`${scoreBg(r.healthScore)} rounded-2xl px-5 py-3 text-center flex-shrink-0`}>
                <p className="text-xs text-slate-400 mb-0.5">Score</p>
                <p className={`text-3xl font-bold ${scoreColor(r.healthScore)}`}>{r.healthScore}</p>
                <div className="flex gap-1 mt-1 justify-center flex-wrap">
                  {r.metrics.filter(m=>m.status==="High").length > 0 && (
                    <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-semibold">
                      {r.metrics.filter(m=>m.status==="High").length} High
                    </span>
                  )}
                  {r.metrics.filter(m=>m.status==="Borderline").length > 0 && (
                    <span className="text-xs bg-yellow-100 text-yellow-600 px-2 py-0.5 rounded-full font-semibold">
                      {r.metrics.filter(m=>m.status==="Borderline").length} Border
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* AI Summary from latest report */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <h2 className="text-base font-semibold text-blue-900 mb-3">🤖 AI Summary — Latest Report</h2>
        <p className="text-slate-600 text-sm leading-relaxed mb-4">{latest.summary}</p>
        <h3 className="text-sm font-semibold text-blue-900 mb-3">💡 Recommendations</h3>
        <div className="flex flex-col gap-2">
          {latest.recommendations.map((rec,i) => (
            <div key={i} className="bg-blue-50 rounded-xl px-4 py-3 flex items-start gap-3">
              <span className="bg-blue-700 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">{i+1}</span>
              <p className="text-blue-800 text-sm">{rec}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}