import { useEffect, useState } from "react"

// ── Display names for canonical lab keys ───────────────────────────────────
const DISPLAY_NAMES = {
  // CBC
  hemoglobin:  "Hemoglobin",
  wbc:         "WBC Count",
  rbc:         "RBC Count",
  platelets:   "Platelet Count",
  pcv:         "PCV (Haematocrit)",
  mcv:         "MCV",
  mch:         "MCH",
  mchc:        "MCHC",
  rdw:         "RDW",
  esr:         "ESR",
  neutrophils: "Neutrophils",
  lymphocytes: "Lymphocytes",
  monocytes:   "Monocytes",
  eosinophils: "Eosinophils",
  basophils:   "Basophils",
  // Blood sugar
  glucose:     "Blood Glucose",
  hba1c:       "HbA1c",
  // Lipids
  cholesterol: "Total Cholesterol",
  ldl:         "LDL Cholesterol",
  hdl:         "HDL Cholesterol",
  // Kidney
  creatinine:  "Creatinine",
  urea:        "Blood Urea",
  uric_acid:   "Uric Acid",
  // Liver
  bilirubin:   "Total Bilirubin",
  sgpt:        "SGPT (ALT)",
  sgot:        "SGOT (AST)",
  albumin:     "Albumin",
  protein:     "Total Protein",
  // Thyroid
  tsh:         "TSH",
  t3:          "T3",
  t4:          "T4",
  // Electrolytes
  sodium:      "Sodium",
  potassium:   "Potassium",
  calcium:     "Calcium",
  // Other
  bp_systolic: "Systolic BP",
  bmi:         "BMI",
}

// ── Status based on actual normal range string ──────────────────────────────
function parseRange(normalRange) {
  if (!normalRange) return null
  const m = normalRange.match(/^(\d+\.?\d*)-(\d+\.?\d*)$/)
  if (m) return { low: parseFloat(m[1]), high: parseFloat(m[2]) }
  const gt = normalRange.match(/^>(\d+\.?\d*)$/)
  if (gt) return { low: parseFloat(gt[1]), high: Infinity }
  return null
}

function getStatus(value, normalRange) {
  const range = parseRange(normalRange)
  if (!range) return "Normal"
  const { low, high } = range
  const span = high === Infinity ? low * 0.4 : (high - low)
  const margin = span * 0.1
  if (value < low) return value < low - margin ? "Low" : "Borderline"
  if (high !== Infinity && value > high) return value > high + margin ? "High" : "Borderline"
  return "Normal"
}

// ── Health score: weighted average of statuses ──────────────────────────────
function calculateHealthScore(metrics) {
  if (!metrics.length) return null
  const W = { Normal: 1.0, Borderline: 0.6, Low: 0.2, High: 0.2 }
  const weighted = metrics.reduce((s, m) => s + (W[m.status] ?? 1), 0)
  return Math.round((weighted / metrics.length) * 100)
}

// ── Report type detection ───────────────────────────────────────────────────
function detectReportType(labs) {
  const names = new Set(labs.map(l => l.test_name))
  const has = (...keys) => keys.some(n => names.has(n))
  if (has("hemoglobin", "wbc", "rbc", "platelets", "pcv", "mcv", "mch", "mchc", "rdw", "esr"))
    return "Complete Blood Count"
  if (has("sgpt", "sgot", "bilirubin", "albumin", "protein"))
    return "Liver Function Test"
  if (has("glucose", "hba1c"))
    return "Blood Sugar Report"
  if (has("cholesterol", "ldl", "hdl"))
    return "Lipid Profile Report"
  if (has("creatinine", "urea", "uric_acid"))
    return "Kidney Function Report"
  if (has("tsh", "t3", "t4"))
    return "Thyroid Function Report"
  if (has("sodium", "potassium", "calcium"))
    return "Electrolytes Report"
  if (names.has("bp_systolic"))
    return "Blood Pressure Report"
  return "Medical Report"
}

// ── Per-test recommendations ────────────────────────────────────────────────
const RECS = {
  // CBC
  hemoglobin:  { Low: "Include iron-rich foods: spinach, lentils, red meat, fortified cereals.", High: "Consult your doctor about elevated hemoglobin." },
  wbc:         { High: "Elevated WBC may indicate infection — medical evaluation recommended.", Low: "Low WBC affects immunity. See your doctor promptly." },
  rbc:         { Low: "Low RBC may indicate anemia. Include iron and B12 in your diet.", High: "Consult your doctor about elevated RBC." },
  platelets:   { Low: "Low platelets need evaluation. Avoid NSAIDs and contact your doctor.", High: "Consult your doctor about elevated platelet count." },
  pcv:         { Low: "Low PCV suggests anemia — increase iron and folate-rich foods.", High: "Elevated PCV needs medical review; stay well hydrated." },
  mcv:         { Low: "Low MCV may indicate iron-deficiency anemia. Consider an iron supplement.", High: "High MCV may suggest B12 or folate deficiency — consult your doctor." },
  mch:         { Low: "Low MCH is often linked to iron deficiency. Eat iron-rich foods.", High: "High MCH may indicate B12/folate deficiency. See your doctor." },
  mchc:        { Low: "Low MCHC may indicate hypochromic anemia. Medical evaluation needed.", High: "Elevated MCHC needs clinical review." },
  rdw:         { High: "High RDW indicates uneven red cell size — consult your doctor." },
  esr:         { High: "Elevated ESR may signal inflammation or infection. Medical review recommended." },
  neutrophils: { High: "High neutrophils often suggest bacterial infection — consult your doctor.", Low: "Low neutrophils reduce infection resistance. See your doctor promptly." },
  lymphocytes: { High: "Elevated lymphocytes may indicate a viral infection. Monitor and rest.", Low: "Low lymphocytes can affect immunity. Medical evaluation recommended." },
  monocytes:   { High: "Elevated monocytes may signal chronic inflammation. Consult your doctor." },
  eosinophils: { High: "High eosinophils may indicate allergy or parasitic infection. See a doctor." },
  basophils:   { High: "Elevated basophils need medical evaluation." },
  // Blood sugar
  glucose:     { High: "Reduce sugar and refined carbs. Consider seeing a diabetologist.", Borderline: "Monitor blood sugar monthly and reduce sweet foods.", Low: "Eat regular meals to prevent low blood sugar." },
  hba1c:       { High: "Your 3-month average blood sugar is high — consult an endocrinologist.", Borderline: "Reduce carbohydrate intake and increase physical activity." },
  // Lipids
  cholesterol: { High: "Limit saturated fats, increase fiber, and consider a cardiology consult.", Borderline: "Reduce fried foods and increase omega-3 rich fish." },
  ldl:         { High: "Limit red meat, fried food, and full-fat dairy. Eat more vegetables.", Borderline: "Eat more plant-based foods and reduce processed snacks." },
  hdl:         { Low: "Increase aerobic exercise and eat healthy fats (avocado, nuts, olive oil).", Borderline: "More aerobic exercise helps raise protective HDL." },
  // Kidney
  creatinine:  { High: "Stay well hydrated and reduce protein intake. See a nephrologist.", Borderline: "Increase daily water intake and avoid NSAIDs." },
  urea:        { High: "Increase water intake and reduce high-protein foods.", Borderline: "Drink more water and retest in 4 weeks." },
  uric_acid:   { High: "Avoid organ meats, shellfish, and alcohol. Stay hydrated. Consider a rheumatology consult." },
  // Liver
  bilirubin:   { High: "Elevated bilirubin may indicate liver stress. Avoid alcohol and consult a doctor." },
  sgpt:        { High: "High SGPT (ALT) suggests liver strain. Avoid alcohol and fatty foods. See a hepatologist.", Borderline: "Reduce alcohol and fatty foods; retest in 4 weeks." },
  sgot:        { High: "High SGOT (AST) may reflect liver or muscle stress. Medical review recommended." },
  albumin:     { Low: "Low albumin may indicate nutritional deficiency or liver issues. Consult your doctor." },
  protein:     { Low: "Low total protein — increase dietary protein (eggs, lentils, dairy).", High: "Elevated protein may need further investigation." },
  // Thyroid
  tsh:         { High: "Possible hypothyroidism — consult an endocrinologist.", Low: "Possible hyperthyroidism — consult an endocrinologist." },
  t3:          { High: "Elevated T3 may indicate hyperthyroidism. Endocrinologist review needed.", Low: "Low T3 can indicate hypothyroidism. Consult a specialist." },
  t4:          { High: "Elevated T4 — thyroid function needs evaluation.", Low: "Low T4 — possible hypothyroidism. See an endocrinologist." },
  // Electrolytes
  sodium:      { High: "High sodium — reduce salt intake and increase water consumption.", Low: "Low sodium needs medical attention. Consult your doctor." },
  potassium:   { High: "High potassium (hyperkalemia) — limit potassium-rich foods and see a doctor.", Low: "Low potassium — eat bananas, potatoes, beans. Medical review advised." },
  calcium:     { High: "Elevated calcium needs medical evaluation.", Low: "Low calcium — increase dairy, leafy greens, and vitamin D intake." },
  // Other
  bp_systolic: { High: "Reduce sodium, increase potassium-rich foods, and exercise regularly.", Borderline: "Monitor BP weekly and reduce salt intake." },
  bmi:         { High: "Aim for a calorie-controlled diet and 150 min of weekly exercise.", Low: "Consult a nutritionist to address underweight status." },
}

const GENERIC_RECS = [
  "Drink at least 8 glasses of water daily.",
  "Aim for 150 minutes of moderate exercise per week.",
  "Maintain a balanced diet rich in fruits and vegetables.",
  "Get 7–9 hours of sleep each night.",
  "Schedule a follow-up with your doctor to discuss these results.",
]

// ── Main builder function (replaces the old random `generateResult`) ─────────
function buildAnalysisFromLabs(labs) {
  if (!labs || labs.length === 0) {
    return {
      reportType: "Medical Report",
      healthScore: null,
      metrics: [],
      summary:
        "No lab values could be extracted from this report. The image may be unclear, the text too small, or the format may not be supported by our OCR system.",
      recommendations: [
        "Make sure the report image is sharp and well-lit.",
        "Try uploading a higher-resolution scan or a clearer photo.",
        "Alternatively, add your lab values manually in the Labs section.",
      ],
      noData: true,
    }
  }

  const metrics = labs.map(lab => {
    const status = getStatus(lab.value, lab.normal_range)
    const displayUnit = lab.unit ? ` ${lab.unit}` : ""
    return {
      name:     DISPLAY_NAMES[lab.test_name] || lab.test_name,
      value:    `${lab.value}${displayUnit}`,
      normal:   lab.normal_range ? `${lab.normal_range}${displayUnit}` : "—",
      status,
      rawName:  lab.test_name,
      rawValue: lab.value,
    }
  })

  const reportType  = detectReportType(labs)
  const healthScore = calculateHealthScore(metrics)
  const abnormal    = metrics.filter(m => m.status !== "Normal")

  // Summary
  let summary
  if (abnormal.length === 0) {
    summary = `All ${metrics.length} parameters in your ${reportType} are within normal range. Your results look healthy — keep up your current lifestyle and schedule routine check-ups.`
  } else {
    const flags = abnormal.map(m => `${m.name} (${m.value}, ${m.status})`).join("; ")
    summary = `${abnormal.length} of ${metrics.length} parameter${abnormal.length > 1 ? "s" : ""} outside normal range: ${flags}. Please review these results with your doctor.`
  }

  // Recommendations (specific first, then generic padding)
  const recs = []
  for (const m of metrics) {
    if (m.status !== "Normal") {
      const r = RECS[m.rawName]?.[m.status]
      if (r && !recs.includes(r)) recs.push(r)
    }
  }
  for (const g of GENERIC_RECS) {
    if (recs.length >= 6) break
    if (!recs.includes(g)) recs.push(g)
  }

  return { reportType, healthScore, metrics, summary, recommendations: recs.slice(0, 6) }
}

// ── Analysis component ───────────────────────────────────────────────────────
export default function Analysis({ fileName, patientName, existingResult, labs, onBack, onSave, onNewReport, onAnalysisReady }) {
  const [result, setResult] = useState(existingResult || null)
  const [saved, setSaved]   = useState(false)

  useEffect(() => {
    if (existingResult) {
      setResult(existingResult)
      return
    }
    // labs is the array returned by the backend OCR pipeline
    const built = buildAnalysisFromLabs(labs)
    setResult(built)
    onAnalysisReady?.(built)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function handleSave() {
    if (!saved && result) {
      onSave?.({ ...result, patientName: patientName || "Patient" })
      setSaved(true)
    }
  }

  const statusStyle = {
    Normal:     { text: "text-green-600",  bg: "bg-green-50"  },
    Borderline: { text: "text-yellow-600", bg: "bg-yellow-50" },
    High:       { text: "text-red-500",    bg: "bg-red-50"    },
    Low:        { text: "text-blue-600",   bg: "bg-blue-50"   },
  }

  if (!result) return (
    <div className="flex flex-col items-center justify-center h-96 gap-4">
      <div className="text-6xl animate-bounce">🔬</div>
      <h2 className="text-2xl font-bold text-blue-900">Processing Report…</h2>
    </div>
  )

  return (
    <div>
      {/* Action bar */}
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <button onClick={onBack}
          className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl font-medium text-sm transition-all">
          ← Back
        </button>
        <button onClick={handleSave} disabled={saved}
          className={`px-4 py-2 rounded-xl font-medium text-sm transition-all
            ${saved ? "bg-green-50 text-green-600 border border-green-200 cursor-default" : "bg-blue-700 hover:bg-blue-800 text-white"}`}>
          {saved ? "✅ Saved to Timeline" : "💾 Save to Timeline"}
        </button>
        <button onClick={onNewReport}
          className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl font-medium text-sm transition-all ml-auto">
          📂 Upload New Report
        </button>
      </div>

      <div className="mb-6">
        <h1 className="text-4xl font-bold text-blue-900">Analysis Results</h1>
        <p className="text-slate-400 mt-1 text-sm">File: {fileName} · Values extracted automatically from your report</p>
      </div>

      {/* No-data banner */}
      {result.noData && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 mb-5 flex gap-3 items-start">
          <span className="text-amber-500 text-xl">⚠️</span>
          <div>
            <p className="font-semibold text-amber-800 text-sm">No lab values detected in this report</p>
            <p className="text-amber-600 text-xs mt-0.5">The OCR pipeline could not extract structured values. This may be due to image quality, handwriting, or an unsupported format.</p>
          </div>
        </div>
      )}

      {/* Patient + health score */}
      <div className="bg-blue-50 border border-blue-100 rounded-2xl px-6 py-5 mb-5 flex items-center gap-5">
        <div className="w-12 h-12 bg-blue-200 rounded-full flex items-center justify-center text-xl font-bold text-blue-800 flex-shrink-0">
          {(patientName || "P").charAt(0)}
        </div>
        <div>
          <p className="font-bold text-blue-900 text-lg">{patientName || "Patient"}</p>
          <p className="text-blue-500 text-sm">{result.reportType}</p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-xs text-slate-400 mb-1">Health Score</p>
          {result.healthScore != null ? (
            <p className={`text-5xl font-bold
              ${result.healthScore >= 80 ? "text-green-600" : result.healthScore >= 60 ? "text-yellow-600" : "text-red-500"}`}>
              {result.healthScore}
            </p>
          ) : (
            <p className="text-2xl font-bold text-slate-300">—</p>
          )}
        </div>
      </div>

      {/* Stats row */}
      {result.metrics.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mb-5">
          {[
            { l: "Total Tests", v: result.metrics.length,                                                                      c: "text-blue-900"   },
            { l: "Risk Alerts", v: result.metrics.filter(m => m.status === "High" || m.status === "Low").length,               c: "text-red-500"    },
            { l: "Borderline",  v: result.metrics.filter(m => m.status === "Borderline").length,                               c: "text-yellow-600" },
          ].map(s => (
            <div key={s.l} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
              <p className="text-slate-400 text-xs mb-1">{s.l}</p>
              <p className={`text-4xl font-bold ${s.c}`}>{s.v}</p>
            </div>
          ))}
        </div>
      )}

      {/* Lab values table */}
      {result.metrics.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-5">
          <h2 className="text-base font-semibold text-blue-900 mb-1">📋 Extracted Lab Values</h2>
          <p className="text-xs text-slate-400 mb-4">Values read directly from your uploaded report via OCR</p>
          {result.metrics.map((m, i) => (
            <div key={i} className={`flex items-center justify-between py-3 ${i < result.metrics.length - 1 ? "border-b border-slate-50" : ""}`}>
              <div>
                <p className="font-semibold text-sm text-slate-700">{m.name}</p>
                <p className="text-xs text-slate-400">Normal: {m.normal}</p>
              </div>
              <div className="flex items-center gap-3">
                <p className="font-bold text-slate-700">{m.value}</p>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${statusStyle[m.status]?.text} ${statusStyle[m.status]?.bg}`}>
                  {m.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-5">
        <h2 className="text-base font-semibold text-blue-900 mb-3">📝 Summary</h2>
        <p className="text-slate-600 text-sm leading-relaxed">{result.summary}</p>
      </div>

      {/* Recommendations */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-10">
        <h2 className="text-base font-semibold text-blue-900 mb-4">💡 Recommendations</h2>
        <div className="flex flex-col gap-2">
          {result.recommendations.map((r, i) => (
            <div key={i} className="bg-blue-50 rounded-xl px-4 py-3 flex items-start gap-3">
              <span className="bg-blue-700 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
              <p className="text-blue-800 text-sm leading-relaxed">{r}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
