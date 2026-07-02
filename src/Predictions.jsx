import { useState, useEffect } from "react"
import { apiGetMyPredictions, apiGeneratePredictions, apiDownloadPredictionsPDF } from "./services/api"

const DISEASE_META = {
  diabetes:         { label: "Diabetes",              icon: "🍬", desc: "Blood sugar & insulin resistance risk"       },
  heart_disease:    { label: "Heart Disease",         icon: "❤️", desc: "Cardiovascular & coronary artery risk"       },
  kidney_disease:   { label: "Kidney Disease",        icon: "🫘", desc: "Renal function & filtration risk"            },
  liver_disease:    { label: "Liver Disease",         icon: "🫀", desc: "Hepatic function & damage risk"              },
  stroke:           { label: "Stroke",                icon: "🧠", desc: "Cerebrovascular event risk"                  },
  thyroid_disorder: { label: "Thyroid Disorder",      icon: "🦋", desc: "TSH / T3 / T4 imbalance risk"               },
  lipid_disorder:   { label: "Lipid / Cardio Risk",   icon: "🩸", desc: "Cholesterol, LDL & triglyceride risk"        },
  urine_abnormality:{ label: "Urine Abnormality",     icon: "🧪", desc: "Kidney / UTI risk from urine analysis"       },
}

const PRIORITY_ORDER = [
  "diabetes", "heart_disease", "kidney_disease", "liver_disease", "stroke",
  "thyroid_disorder", "lipid_disorder", "urine_abnormality",
]

function riskStyle(level) {
  if (level === "High")   return { bar: "bg-rose-500",   text: "text-rose-600",   badge: "bg-rose-50 text-rose-700 border-rose-200",   ring: "border-rose-200"   }
  if (level === "Medium") return { bar: "bg-amber-400",  text: "text-amber-600",  badge: "bg-amber-50 text-amber-700 border-amber-200", ring: "border-amber-200"  }
  return                         { bar: "bg-emerald-500",text: "text-emerald-600",badge: "bg-emerald-50 text-emerald-700 border-emerald-200", ring: "border-emerald-200" }
}

function RiskCard({ disease, prediction }) {
  const meta  = DISEASE_META[disease] || { label: disease, icon: "🔬", desc: "" }
  const pct   = prediction ? Math.round(prediction.risk_score * 100) : null
  const level = prediction?.risk_level ?? null
  const s     = level ? riskStyle(level) : null
  const date  = prediction?.created_at
    ? new Date(prediction.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : null

  return (
    <div className={`bg-white rounded-2xl border shadow-sm p-5 flex flex-col gap-3 transition-all hover:-translate-y-0.5 hover:shadow-md ${s ? s.ring : "border-slate-200"}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-slate-50 flex items-center justify-center text-2xl">{meta.icon}</div>
          <div>
            <p className="font-bold text-slate-800 text-sm">{meta.label}</p>
            <p className="text-xs text-slate-400 mt-0.5">{meta.desc}</p>
          </div>
        </div>
        {level && (
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${s.badge}`}>{level}</span>
        )}
      </div>

      {pct !== null ? (
        <>
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs text-slate-400">Risk Score</span>
              <span className={`text-lg font-black ${s.text}`}>{pct}%</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-700 ${s.bar}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
          {date && <p className="text-[11px] text-slate-400 text-right">Last checked: {date}</p>}
        </>
      ) : (
        <div className="flex items-center justify-center h-14 bg-slate-50 rounded-xl">
          <p className="text-xs text-slate-400">No prediction yet — click Run below</p>
        </div>
      )}
    </div>
  )
}

export default function Predictions({ user }) {
  const [predictions, setPredictions] = useState([])
  const [loading, setLoading]         = useState(true)
  const [running, setRunning]         = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError]             = useState(null)

  useEffect(() => { fetchPredictions() }, [])

  async function fetchPredictions() {
    try {
      const data = await apiGetMyPredictions()
      setPredictions(data || [])
    } catch {
      setPredictions([])
    } finally {
      setLoading(false)
    }
  }

  async function handleDownload() {
    setDownloading(true)
    setError(null)
    try {
      await apiDownloadPredictionsPDF()
    } catch (err) {
      setError(err?.response?.data?.detail || "PDF download failed. Run predictions first.")
    } finally {
      setDownloading(false)
    }
  }

  async function handleRun() {
    setRunning(true)
    setError(null)
    try {
      await apiGeneratePredictions()
      await fetchPredictions()
    } catch (err) {
      setError(err?.response?.data?.detail || "Prediction failed. Make sure you have uploaded a report first.")
    } finally {
      setRunning(false)
    }
  }

  // Keep only the most recent prediction per disease
  const latest = {}
  for (const p of predictions) {
    if (!latest[p.disease_name] || new Date(p.created_at) > new Date(latest[p.disease_name].created_at)) {
      latest[p.disease_name] = p
    }
  }

  const diseases = PRIORITY_ORDER.filter(d => d in DISEASE_META)
  const hasPredictions = diseases.some(d => latest[d])

  const overallRisk = (() => {
    const scores = diseases.map(d => latest[d]?.risk_score ?? 0)
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length
    return avg
  })()

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center">
        <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-3" />
        <p className="text-slate-500 text-sm">Loading predictions…</p>
      </div>
    </div>
  )

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Disease Risk Predictions</h1>
          <p className="text-slate-500 text-sm mt-1">ML models trained on medical datasets — updated each time you run</p>
        </div>
        <div className="flex items-center gap-2">
          {hasPredictions && (
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-2 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-sm"
            >
              {downloading ? (
                <>
                  <span className="w-4 h-4 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
                  Generating…
                </>
              ) : (
                <>📄 Download PDF</>
              )}
            </button>
          )}
          <button
            onClick={handleRun}
            disabled={running}
            className="flex items-center gap-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-sm"
          >
            {running ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Running…
              </>
            ) : (
              <>🔬 Run Predictions</>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Overall risk summary bar */}
      {hasPredictions && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-4 mb-5 flex items-center gap-6">
          <div className="flex-1">
            <p className="text-xs text-slate-400 mb-1">Overall Risk Score</p>
            <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  overallRisk >= 0.7 ? "bg-rose-500" : overallRisk >= 0.4 ? "bg-amber-400" : "bg-emerald-500"
                }`}
                style={{ width: `${Math.round(overallRisk * 100)}%` }}
              />
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <p className={`text-3xl font-black ${
              overallRisk >= 0.7 ? "text-rose-600" : overallRisk >= 0.4 ? "text-amber-600" : "text-emerald-600"
            }`}>{Math.round(overallRisk * 100)}%</p>
            <p className="text-xs text-slate-400">avg across {diseases.length} models</p>
          </div>
        </div>
      )}

      {/* Risk cards grid */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        {diseases.map(d => (
          <RiskCard key={d} disease={d} prediction={latest[d] || null} />
        ))}
      </div>

      {/* Info footer */}
      <div className="bg-blue-50 border border-blue-100 rounded-2xl px-5 py-4">
        <p className="text-xs font-semibold text-blue-700 mb-1">How predictions work</p>
        <p className="text-xs text-blue-600 leading-relaxed">
          Predictions are generated from your profile (age, gender) and the latest lab values extracted from your uploaded reports.
          Upload a CBC, liver function, or metabolic panel report for more accurate results.
          These scores are <strong>screening indicators only</strong> — not a diagnosis. Always consult your doctor.
        </p>
      </div>
    </div>
  )
}
