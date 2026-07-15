import { useState, useEffect } from "react"
import { apiGetMyReportsFull, apiGenerateExplanation } from "./services/api"

function scoreColor(score) {
  if (!score && score !== 0) return "text-slate-400"
  if (score >= 75) return "text-emerald-600"
  if (score >= 50) return "text-amber-600"
  return "text-rose-600"
}

function scoreBg(score) {
  if (!score && score !== 0) return "bg-slate-100"
  if (score >= 75) return "bg-emerald-50 border-emerald-200"
  if (score >= 50) return "bg-amber-50 border-amber-200"
  return "bg-rose-50 border-rose-200"
}

function renderLine(line, i) {
  if (/^#{1,3}\s/.test(line)) {
    const text = line.replace(/^#+\s/, "")
    return (
      <h3 key={i} className="font-bold text-slate-800 text-[15px] mt-5 mb-1.5 flex items-center gap-2">
        <span className="w-1 h-4 bg-violet-500 rounded-full inline-block flex-shrink-0" />
        {text}
      </h3>
    )
  }
  if (/^[-•*]\s/.test(line)) {
    const raw = line.replace(/^[-•*]\s/, "")
    return (
      <div key={i} className="flex gap-2 items-start text-sm text-slate-600 my-1 ml-3">
        <span className="text-violet-400 mt-0.5 flex-shrink-0 text-xs">▸</span>
        <span dangerouslySetInnerHTML={{ __html: raw.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>") }} />
      </div>
    )
  }
  if (/^\d+\.\s/.test(line)) {
    const num = line.match(/^\d+/)[0]
    const raw = line.replace(/^\d+\.\s/, "")
    return (
      <div key={i} className="flex gap-2 items-start text-sm text-slate-600 my-1 ml-3">
        <span className="text-violet-500 font-semibold flex-shrink-0 w-4">{num}.</span>
        <span dangerouslySetInnerHTML={{ __html: raw.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>") }} />
      </div>
    )
  }
  if (line.trim() === "") return <div key={i} className="h-2" />
  return (
    <p key={i} className="text-sm text-slate-600 leading-relaxed"
      dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>") }}
    />
  )
}

function renderExplanation(text) {
  return text.split("\n").map((line, i) => renderLine(line, i))
}

export default function AIExplanation({ user }) {
  const [reports, setReports]       = useState([])
  const [loading, setLoading]       = useState(true)
  const [selected, setSelected]     = useState(null)
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError]     = useState(null)

  useEffect(() => {
    apiGetMyReportsFull()
      .then(data => {
        const mapped = (data || []).map(r => ({
          id: r.report_id,
          fileName: r.file_name,
          reportType: r.report_type,
          healthScore: r.health_score,
          date: r.analyzed_at
            ? new Date(r.analyzed_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
            : "",
          ai_explanation: r.ai_explanation || null,
          summary: r.summary || null,
        }))
        setReports(mapped)
        if (mapped.length > 0) setSelected(mapped[0].id)
      })
      .catch(() => setReports([]))
      .finally(() => setLoading(false))
  }, [])

  async function handleGenerate() {
    if (!selected || generating) return
    setGenerating(true)
    setGenError(null)
    try {
      const updated = await apiGenerateExplanation(selected)
      setReports(prev => prev.map(r =>
        r.id === selected
          ? { ...r, ai_explanation: updated.ai_explanation }
          : r
      ))
    } catch (err) {
      const detail = err?.response?.data?.detail || "The AI service is temporarily unavailable. Please try again."
      setGenError(detail)
    } finally {
      setGenerating(false)
    }
  }

  function handleSelect(id) {
    setSelected(id)
    setGenError(null)
  }

  const active = reports.find(r => r.id === selected)

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-violet-200 border-t-violet-600 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Loading your reports…</p>
        </div>
      </div>
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">AI Explanation</h1>
          <p className="text-slate-500 text-sm mt-1">Plain-English summaries of your lab results</p>
        </div>
        <div className="flex items-center gap-1.5 bg-violet-50 border border-violet-200 rounded-xl px-3 py-1.5">
          <span className="text-base">✨</span>
          <span className="text-xs font-semibold text-violet-700">Powered by AI</span>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-72 bg-white rounded-2xl border border-dashed border-slate-200">
          <div className="text-5xl mb-4">🤖</div>
          <h3 className="font-semibold text-slate-700 mb-1">No AI Explanations Yet</h3>
          <p className="text-slate-500 text-sm text-center max-w-xs">
            Upload a lab report and click "Save to Timeline" — a patient-friendly AI explanation is generated automatically.
          </p>
        </div>
      ) : (
        <div className="flex gap-5 items-start">
          {/* Left: report list */}
          <div className="w-64 flex-shrink-0 space-y-2">
            {reports.map(r => (
              <button
                key={r.id}
                onClick={() => handleSelect(r.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                  selected === r.id
                    ? "bg-violet-50 border-violet-300 shadow-sm"
                    : "bg-white border-slate-200 hover:border-violet-200 hover:bg-violet-50/40"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-700 truncate pr-2">
                    {r.reportType || r.fileName || "Report"}
                  </span>
                  {r.healthScore != null && (
                    <span className={`text-xs font-bold flex-shrink-0 ${scoreColor(r.healthScore)}`}>
                      {Math.round(r.healthScore)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400">{r.date}</p>
                {r.ai_explanation ? (
                  <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-medium text-violet-600 bg-violet-100 rounded-full px-2 py-0.5">
                    <span>✨</span> AI ready
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] text-slate-400 bg-slate-100 rounded-full px-2 py-0.5">
                    No explanation
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Right: explanation detail */}
          <div className="flex-1 min-w-0">
            {active ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {/* Report header */}
                <div className={`px-6 py-4 border-b flex items-center justify-between ${scoreBg(active.healthScore)}`}>
                  <div>
                    <h2 className="font-bold text-slate-800 text-lg">
                      {active.reportType || active.fileName || "Report"}
                    </h2>
                    <p className="text-slate-500 text-sm">{active.date}</p>
                  </div>
                  {active.healthScore != null && (
                    <div className="text-right">
                      <div className={`text-3xl font-black ${scoreColor(active.healthScore)}`}>
                        {Math.round(active.healthScore)}
                      </div>
                      <div className="text-xs text-slate-500">Health Score</div>
                    </div>
                  )}
                </div>

                {/* Explanation body */}
                <div className="px-6 py-5">
                  {active.ai_explanation ? (
                    <>
                      <div className="flex items-center gap-2 mb-4">
                        <span className="text-base">✨</span>
                        <span className="text-sm font-semibold text-violet-700">AI-Generated Explanation</span>
                      </div>
                      <div className="prose-sm max-w-none">
                        {renderExplanation(active.ai_explanation)}
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-10 text-center gap-4">
                      <div className="text-4xl">🤖</div>
                      <p className="font-medium text-slate-600">No AI explanation yet</p>
                      {genError && (
                        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-left max-w-sm w-full">
                          <p className="text-xs font-semibold text-red-700 mb-1">Could not generate explanation</p>
                          <p className="text-xs text-red-600 break-words">{genError}</p>
                        </div>
                      )}
                      <button
                        onClick={handleGenerate}
                        disabled={generating}
                        className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all"
                      >
                        {generating ? (
                          <>
                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Generating…
                          </>
                        ) : (
                          <>✨ Generate AI Explanation</>
                        )}
                      </button>
                      <p className="text-xs text-slate-400">Takes a few seconds</p>
                    </div>
                  )}
                </div>

                {/* Summary section if available */}
                {active.summary && (
                  <div className="px-6 pb-5">
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Analysis Summary</p>
                      <p className="text-sm text-slate-600">{active.summary}</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center h-48 bg-white rounded-2xl border border-slate-200 text-slate-400 text-sm">
                Select a report to view its explanation
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
