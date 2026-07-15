import { useState, useEffect } from "react"
import { parseDoctorNote } from "./App"
import {
  apiGetMyPatients, apiGetPatientNotes, apiAddDoctorNote,
  apiGetPatientReports, apiUpdatePatientInfo,
  apiGetMyPendingAppointments, apiGetMyUpcomingAppointments,
  apiDoctorApproveAppointment, apiDoctorRejectAppointment,
  apiDoctorCancelAppointment, apiDoctorRescheduleAppointment,
  apiGetMyAvailability, apiSetDoctorAvailability,
  apiDownloadDoctorSchedulePDF, apiDownloadPatientRecordPDF,
} from "./services/api"

// Map a backend ReportFullResponse to the shape this portal renders.
// Backend returns reports newest-first; we keep that order everywhere.
function mapDoctorReport(r) {
  const dt = r.analyzed_at || r.upload_date
  return {
    id: String(r.report_id),
    fileName: r.file_name,
    fileType: r.file_type,
    fileData: null, // original files live on the server only
    date: dt ? new Date(dt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "",
    rawDate: dt || null,
    reportType: r.report_type,
    healthScore: r.health_score,
    metrics: r.metrics || [],
    summary: r.summary,
    recommendations: r.recommendations || [],
  }
}
const metricStyle = {
  Normal:     { text:"text-green-600",  bg:"bg-green-50"  },
  Borderline: { text:"text-yellow-600", bg:"bg-yellow-50" },
  High:       { text:"text-red-500",    bg:"bg-red-50"    },
  Low:        { text:"text-blue-600",   bg:"bg-blue-50"   },
}

const statusStyle = {
  Critical: { text:"text-red-600",    bg:"bg-red-50"    },
  Moderate: { text:"text-yellow-600", bg:"bg-yellow-50" },
  Healthy:  { text:"text-green-600",  bg:"bg-green-50"  },
}

function getPatientStatus(reports) {
  if (!reports || reports.length === 0) return "Healthy"
  const latest = reports[0] // newest-first
  const highCount = latest.metrics.filter(m => m.status === "High").length
  if (highCount >= 2) return "Critical"
  if (highCount === 1) return "Moderate"
  if (latest.metrics.filter(m => m.status === "Borderline").length >= 2) return "Moderate"
  return "Healthy"
}

function SchedulePDFBar({ onDownload }) {
  const today = new Date().toISOString().split("T")[0]
  const [date, setDate] = useState(today)
  const [loading, setLoading] = useState(false)
  async function handleDownload() {
    setLoading(true)
    try { await onDownload(date) } catch {} finally { setLoading(false) }
  }
  return (
    <div className="flex items-center gap-2 flex-shrink-0">
      <input type="date" value={date} onChange={e => setDate(e.target.value)}
        className="border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
      <button onClick={handleDownload} disabled={loading}
        className="bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5">
        {loading ? <span className="animate-spin">⏳</span> : "📄"} Download Schedule
      </button>
    </div>
  )
}

function DownloadRecordButton({ patientId }) {
  const [loading, setLoading] = useState(false)
  async function handleDownload() {
    setLoading(true)
    try { await apiDownloadPatientRecordPDF(patientId) } catch {} finally { setLoading(false) }
  }
  return (
    <button onClick={handleDownload} disabled={loading}
      className="border border-blue-200 hover:bg-blue-50 disabled:opacity-60 text-blue-700 px-3 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-1 flex-shrink-0">
      {loading ? <span className="animate-spin text-xs">⏳</span> : "📄"} Record
    </button>
  )
}

export default function DoctorPortal({ doctorName, doctorEmail }) {
  const [patients, setPatients]               = useState([])
  const [selected, setSelected]               = useState(null)
  const [activeTab, setActiveTab]             = useState("overview")
  const [search, setSearch]                   = useState("")
  const [filterStatus, setFilterStatus]       = useState("all")
  const [patientReports, setPatientReports]   = useState([])
  const [patientDiagnoses, setPatientDiagnoses] = useState([])
  const [selectedReport, setSelectedReport]   = useState(null)
  const [viewingPdf, setViewingPdf]           = useState(null)

  const [diagText, setDiagText]   = useState("")
  const [prescText, setPrescText] = useState("")
  const [notes, setNotes]         = useState("")
  const [followUp, setFollowUp]   = useState("")
  const [savedMsg, setSavedMsg]   = useState(false)

  const [editingPatient, setEditingPatient] = useState(false)
  const [editAge, setEditAge]               = useState("")
  const [editGender, setEditGender]         = useState("")
  const [editPhone, setEditPhone]           = useState("")
  const [editBlood, setEditBlood]           = useState("")
  const [patientSaved, setPatientSaved]     = useState(false)

  const [approvedRecs, setApprovedRecs]     = useState({})
  const [approveMsg, setApproveMsg]         = useState(false)

  // ── Section nav
  const [section, setSection]               = useState("patients")

  // ── Appointments section
  const [apptSubTab, setApptSubTab]         = useState("pending")
  const [pendingAppts, setPendingAppts]     = useState([])
  const [upcomingAppts, setUpcomingAppts]   = useState([])
  const [apptLoading, setApptLoading]       = useState(false)
  const [rejectingId, setRejectingId]       = useState(null)
  const [rejectReason, setRejectReason]     = useState("")
  const [apptToast, setApptToast]           = useState("")

  // ── Cancel / Reschedule inline form state
  const [cancellingId, setCancellingId]         = useState(null)
  const [cancelReason, setCancelReason]         = useState("")
  const [reschedulingId, setReschedulingId]     = useState(null)
  const [rescheduleDate, setRescheduleDate]     = useState("")
  const [rescheduleTime, setRescheduleTime]     = useState("")
  const [rescheduleReason, setRescheduleReason] = useState("")
  const [rescheduleActionBusy, setRescheduleActionBusy] = useState(false)

  // ── Availability section
  const [avail, setAvail]                   = useState({ working_days: "", working_hours_start: "", working_hours_end: "", slot_duration_minutes: 30 })
  const [availLoading, setAvailLoading]     = useState(false)
  const [availSaving, setAvailSaving]       = useState(false)
  const [availSaved, setAvailSaved]         = useState(false)
  const [availError, setAvailError]         = useState("")

  useEffect(() => { loadPatients() }, [])

  useEffect(() => {
    if (section === "appointments") { loadPendingAppts(); loadUpcomingAppts() }
    if (section === "availability") loadMyAvailability()
  }, [section])

  async function loadPatients() {
    try {
      const backendPatients = await apiGetMyPatients()
      const now = Date.now()
      const enriched = await Promise.all((backendPatients || []).map(async p => {
        let reports = []
        try {
          reports = ((await apiGetPatientReports(p.patient_id)) || []).map(mapDoctorReport)
        } catch { reports = [] }
        const latest = reports[0] || null // newest-first
        const newReports = reports.filter(r =>
          r.rawDate && (now - new Date(r.rawDate).getTime()) < 86400000
        ).length
        return {
          ...p,
          blood: p.blood_group || "",
          reportsCount: reports.length,
          newReports,
          latestReport: latest,
          score: latest ? latest.healthScore : null,
          status: getPatientStatus(reports),
          condition: latest ? latest.reportType : "New Patient",
          lastVisit: latest ? latest.date : "No visits yet",
        }
      }))
      setPatients(enriched)
    } catch (err) {
      console.error("Failed to load patients:", err)
      setPatients([])
    }
  }

  async function loadPatientData(patient) {
    const [notes, reports] = await Promise.all([
      apiGetPatientNotes(patient.patient_id).catch(() => []),
      apiGetPatientReports(patient.patient_id).catch(() => []),
    ])
    setPatientDiagnoses((notes || []).map(parseDoctorNote))
    setPatientReports((reports || []).map(mapDoctorReport))
  }

  async function handleSelectPatient(p) {
  setSelected(p)
  setActiveTab("overview")
  setSelectedReport(null)
  setViewingPdf(null)
  setDiagText(""); setPrescText(""); setNotes(""); setFollowUp("")
  setEditingPatient(false)
  setEditAge(p.age || ""); setEditGender(p.gender || "")
  setEditPhone(p.phone || ""); setEditBlood(p.blood || "")
  setApprovedRecs({})
  await loadPatientData(p)
}

  async function handleSaveDiagnosis() {
    if (!diagText.trim()) return
    const date = new Date().toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" })
    try {
      const saved = await apiAddDoctorNote({
        patient_id: selected.patient_id,
        note_type: "diagnosis",
        note: JSON.stringify({
          text: diagText,
          prescription: prescText,
          notes,
          followUp,
          reportId: selectedReport?.id || null,
          reportName: selectedReport?.fileName || null,
          doctor: doctorName || "Doctor",
          date,
        }),
      })
      setPatientDiagnoses(prev => [...prev, parseDoctorNote(saved)])
      setDiagText(""); setPrescText(""); setNotes(""); setFollowUp("")
      setSavedMsg(true)
      setTimeout(() => setSavedMsg(false), 3000)
    } catch (err) {
      console.error("Failed to save diagnosis:", err)
    }
  }

  async function handleSavePatientInfo() {
    try {
      await apiUpdatePatientInfo(selected.patient_id, {
        age: editAge ? parseInt(editAge, 10) : null,
        gender: editGender || null,
        phone: editPhone || null,
        blood_group: editBlood || null,
      })
      const updated = { ...selected, age: editAge, gender: editGender, phone: editPhone, blood: editBlood }
      setSelected(updated)
      setEditingPatient(false)
      setPatientSaved(true)
      setTimeout(() => setPatientSaved(false), 2000)
      loadPatients()
    } catch (err) {
      console.error("Failed to update patient info:", err)
    }
  }

  async function handleApproveRecommendations(reportId, recs) {
    const key = reportId || "general"
    const date = new Date().toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" })
    try {
      const saved = await apiAddDoctorNote({
        patient_id: selected.patient_id,
        note_type: "approved_recommendations",
        note: JSON.stringify({
          text: "AI Recommendations Approved by Doctor.",
          prescription: recs.join(" | "),
          notes: "Doctor has reviewed and approved the AI-generated recommendations for this report.",
          followUp: "",
          reportId: reportId || null,
          reportName: selectedReport?.fileName || null,
          doctor: doctorName || "Doctor",
          date,
        }),
      })
      setApprovedRecs(prev => ({ ...prev, [key]: recs }))
      setPatientDiagnoses(prev => [...prev, parseDoctorNote(saved)])
      setApproveMsg(true)
      setTimeout(() => setApproveMsg(false), 3000)
    } catch (err) {
      console.error("Failed to approve recommendations:", err)
    }
  }

  // ── Appointments handlers
  async function loadPendingAppts() {
    setApptLoading(true)
    try { setPendingAppts((await apiGetMyPendingAppointments()) || []) }
    catch { setPendingAppts([]) }
    setApptLoading(false)
  }

  async function loadUpcomingAppts() {
    try { setUpcomingAppts((await apiGetMyUpcomingAppointments()) || []) }
    catch { setUpcomingAppts([]) }
  }

  function showApptToast(msg) {
    setApptToast(msg)
    setTimeout(() => setApptToast(""), 3500)
  }

  async function handleApproveAppt(id) {
    try {
      const approved = await apiDoctorApproveAppointment(id)
      setPendingAppts(prev => prev.filter(a => a.id !== id))
      setUpcomingAppts(prev => [...prev, approved].sort((a, b) =>
        a.preferred_date < b.preferred_date ? -1 : a.preferred_date > b.preferred_date ? 1 :
        a.preferred_time < b.preferred_time ? -1 : 1
      ))
      showApptToast("✅ Appointment approved — patient notified.")
    } catch { showApptToast("⚠️ Failed to approve. Please try again.") }
  }

  async function handleRejectAppt(id) {
    try {
      await apiDoctorRejectAppointment(id, rejectReason)
      setPendingAppts(prev => prev.filter(a => a.id !== id))
      setRejectingId(null); setRejectReason("")
      showApptToast("✅ Appointment rejected — patient notified.")
    } catch { showApptToast("⚠️ Failed to reject. Please try again.") }
  }

  async function handleCancelAppt(id) {
    if (!cancelReason.trim()) return
    setRescheduleActionBusy(true)
    try {
      await apiDoctorCancelAppointment(id, cancelReason)
      setUpcomingAppts(prev => prev.filter(a => a.id !== id))
      setCancellingId(null); setCancelReason("")
      showApptToast("✅ Appointment cancelled — patient notified.")
    } catch { showApptToast("⚠️ Failed to cancel. Please try again.") }
    setRescheduleActionBusy(false)
  }

  async function handleRescheduleAppt(id) {
    if (!rescheduleDate || !rescheduleTime) return
    setRescheduleActionBusy(true)
    try {
      await apiDoctorRescheduleAppointment(id, rescheduleDate, rescheduleTime, rescheduleReason)
      setUpcomingAppts(prev => prev.filter(a => a.id !== id))
      setReschedulingId(null); setRescheduleDate(""); setRescheduleTime(""); setRescheduleReason("")
      showApptToast("✅ Reschedule proposed — patient notified.")
    } catch { showApptToast("⚠️ Failed to propose reschedule. Please try again.") }
    setRescheduleActionBusy(false)
  }

  // ── Availability handlers
  const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
  const selectedDays = avail.working_days ? avail.working_days.split(",").map(d => d.trim()).filter(Boolean) : []

  function toggleDay(day) {
    const s = new Set(selectedDays)
    s.has(day) ? s.delete(day) : s.add(day)
    setAvail(a => ({ ...a, working_days: ALL_DAYS.filter(d => s.has(d)).join(",") }))
  }

  async function loadMyAvailability() {
    setAvailLoading(true)
    try {
      const d = await apiGetMyAvailability()
      setAvail({ working_days: d.working_days || "", working_hours_start: d.working_hours_start || "", working_hours_end: d.working_hours_end || "", slot_duration_minutes: d.slot_duration_minutes || 30 })
    } catch {}
    setAvailLoading(false)
  }

  async function handleSaveAvailability() {
    setAvailSaving(true); setAvailSaved(false); setAvailError("")
    try {
      await apiSetDoctorAvailability(avail)
      setAvailSaved(true)
      setTimeout(() => setAvailSaved(false), 3500)
    } catch { setAvailError("Failed to save. Please try again.") }
    setAvailSaving(false)
  }

  const filtered = patients.filter(p => {
    const matchSearch = p.name?.toLowerCase().includes(search.toLowerCase())
      || p.condition?.toLowerCase().includes(search.toLowerCase())
      || p.email?.toLowerCase().includes(search.toLowerCase())
    const matchStatus = filterStatus === "all" ? true : p.status === filterStatus
    return matchSearch && matchStatus
  })

  // ── PATIENT DETAIL VIEW ──
  if (selected) {

    // Scan ALL reports for the most recent value of each vital type
    function getBestMetricValue(names) {
      // patientReports is already newest-first
      for (const report of patientReports) {
        for (const name of names) {
          const m = report.metrics.find(x => x.name.toLowerCase().includes(name.toLowerCase()))
          if (m && m.value !== "—") return { value: m.value, status: m.status }
        }
      }
      return { value: "—", status: "Normal" }
    }

    const vitals = [
      { l:"Blood Pressure", ...getBestMetricValue(["blood pressure","systolic","bp"]),  unit:"mmHg"  },
      { l:"Blood Glucose",  ...getBestMetricValue(["glucose","sugar","fasting"]),        unit:"mg/dL" },
      { l:"Cholesterol",    ...getBestMetricValue(["cholesterol","total chol"]),         unit:"mg/dL" },
      { l:"Pulse Rate",     ...getBestMetricValue(["pulse","heart rate"]),               unit:"bpm"   },
    ]

    const latestReport  = patientReports.length > 0 ? patientReports[0] : null
    const latestMetrics = latestReport ? latestReport.metrics : []

    // PDF viewer overlay
    if (viewingPdf) {
      const pdfSrc = viewingPdf.fileData || null
      return (
        <div>
          <button onClick={() => setViewingPdf(null)}
            className="mb-6 bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl font-medium text-sm transition-all">
            ← Back to Reports
          </button>
          <div className="mb-4">
            <h1 className="text-2xl font-bold text-blue-900">{viewingPdf.fileName}</h1>
            <p className="text-slate-400 text-sm mt-0.5">{viewingPdf.reportType} · Uploaded {viewingPdf.date} · Patient: {selected.name}</p>
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            {pdfSrc ? (
              <>
                {viewingPdf.fileType === "application/pdf" ? (
                  <iframe src={pdfSrc} title="Report PDF"
                    className="w-full rounded-xl border border-slate-100"
                    style={{ height:"80vh" }} />
                ) : (
                  <img src={pdfSrc} alt="Report"
                    className="w-full rounded-xl border border-slate-100 object-contain max-h-[80vh]" />
                )}
                <div className="mt-4 flex items-center gap-3">
                  <a href={pdfSrc} download={viewingPdf.fileName}
                    className="inline-flex items-center gap-2 bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                    ⬇️ Download {viewingPdf.fileName}
                  </a>
                  <button onClick={() => { setSelectedReport(viewingPdf); setViewingPdf(null); setActiveTab("diagnosis") }}
                    className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                    🩺 Add Diagnosis for this Report
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center py-16">
                <div className="text-5xl mb-3">📄</div>
                <p className="text-slate-400 text-sm">Original file not available — patient may have uploaded before file storage was enabled.</p>
              </div>
            )}
          </div>
        </div>
      )
    }

    return (
      <div>
        <button onClick={() => { setSelected(null); loadPatients() }}
          className="mb-6 bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl font-medium text-sm transition-all">
          ← Back to Patients
        </button>

        {/* Patient Header */}
        <div className="bg-blue-50 border border-blue-100 rounded-2xl px-6 py-5 mb-5 flex items-center gap-5 flex-wrap">
          <div className="w-14 h-14 rounded-full bg-blue-200 flex items-center justify-center text-2xl font-bold text-blue-800 flex-shrink-0">
            {selected.name?.charAt(0) || "P"}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-blue-900">{selected.name}</h1>
              <span className={`text-xs font-bold px-3 py-1 rounded-full ${statusStyle[selected.status]?.text} ${statusStyle[selected.status]?.bg}`}>
                {selected.status}
              </span>
              {patientReports.length === 0 && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-500">No reports yet</span>
              )}
            </div>
            <p className="text-slate-500 text-sm mt-1">
              {selected.age ? `${selected.age} yrs` : "Age N/A"} · {selected.gender || "Gender N/A"} · {selected.condition} · Blood: {selected.blood || "N/A"}
            </p>
            <p className="text-slate-400 text-xs mt-0.5">
              📧 {selected.email}{selected.phone ? ` · 📞 ${selected.phone}` : ""}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400 mb-1">Health Score</p>
            {selected.score ? (
              <p className={`text-5xl font-bold ${selected.score >= 80 ? "text-green-600" : selected.score >= 60 ? "text-yellow-600" : "text-red-500"}`}>
                {selected.score}
              </p>
            ) : (
              <p className="text-3xl font-bold text-slate-300">—</p>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 flex-wrap">
          {[
            { id:"overview",  label:"📊 Overview"   },
            { id:"reports",   label:`📄 Reports${patientReports.length > 0 ? ` (${patientReports.length})` : ""}` },
            { id:"metrics",   label:"🔬 Metrics"    },
            { id:"ai",        label:"🤖 AI Analysis" },
            { id:"diagnosis", label:"🩺 Diagnosis"  },
            { id:"history",   label:`📝 History${patientDiagnoses.length > 0 ? ` (${patientDiagnoses.length})` : ""}` },
            { id:"patient",   label:"👤 Patient Info" },
          ].map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all
                ${activeTab === t.id ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ── OVERVIEW ── */}
        {activeTab === "overview" && (
          <div>
            {patientReports.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <div className="text-5xl mb-3">📋</div>
                <p className="text-slate-400 text-sm">This patient has not uploaded any reports yet.</p>
              </div>
            ) : (
              <>
                {/* Vitals — sourced from ALL reports, best available value */}
                <div className="mb-2">
                  <p className="text-xs text-slate-400 mb-3">
                    📊 Vitals pulled from {patientReports.length} report{patientReports.length > 1 ? "s" : ""} — showing most recent value per metric
                  </p>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
                  {vitals.map(v => (
                    <div key={v.l} className={`bg-white rounded-2xl shadow-sm p-5 border-l-4 ${v.status === "High" ? "border-red-400" : v.status === "Borderline" ? "border-yellow-400" : "border-green-400"}`}>
                      <p className="text-slate-400 text-xs mb-1">{v.l}</p>
                      <p className={`text-2xl font-bold ${v.status === "High" ? "text-red-500" : v.status === "Borderline" ? "text-yellow-600" : v.value === "—" ? "text-slate-300" : "text-green-600"}`}>{v.value}</p>
                      <p className="text-slate-300 text-xs mt-0.5">{v.unit}</p>
                    </div>
                  ))}
                </div>

                {/* AI Risk Summary */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-5">
                  <h2 className="text-base font-semibold text-blue-900 mb-4">🤖 AI Risk Summary — {latestReport?.reportType}</h2>
                  <div className="flex flex-col gap-3">
                    {selected.status === "Critical" && (
                      <>
                        <div className="bg-red-50 rounded-xl p-3 text-sm text-red-700 flex items-start gap-2">
                          <span>⚠️</span><span>High risk detected — immediate medical attention recommended</span>
                        </div>
                        <div className="bg-yellow-50 rounded-xl p-3 text-sm text-yellow-700 flex items-start gap-2">
                          <span>🔶</span><span>Multiple parameters outside normal range — review all reports</span>
                        </div>
                      </>
                    )}
                    {selected.status === "Moderate" && (
                      <div className="bg-yellow-50 rounded-xl p-3 text-sm text-yellow-700 flex items-start gap-2">
                        <span>🔶</span><span>Borderline values detected — close monitoring required</span>
                      </div>
                    )}
                    {selected.status === "Healthy" && (
                      <div className="bg-green-50 rounded-xl p-3 text-sm text-green-700 flex items-start gap-2">
                        <span>✅</span><span>All parameters within normal limits — continue routine checkups</span>
                      </div>
                    )}
                    <div className="bg-blue-50 rounded-xl p-3 text-sm text-blue-700 flex items-start gap-2">
                      <span>📊</span><span>{latestReport?.summary || "No AI summary available."}</span>
                    </div>
                    {latestMetrics.filter(m => m.status === "High").map((m, i) => (
                      <div key={i} className="bg-red-50 rounded-xl p-3 text-sm text-red-700 flex items-start gap-2">
                        <span>🔴</span><span>{m.name} is elevated at {m.value} (Normal: {m.normal})</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 flex-wrap">
                  <button onClick={() => setActiveTab("diagnosis")}
                    className="bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                    🩺 Add Diagnosis
                  </button>
                  <button onClick={() => setActiveTab("ai")}
                    className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                    🤖 Full AI Analysis
                  </button>
                  <button onClick={() => setActiveTab("reports")}
                    className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                    📄 View Reports
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── REPORTS ── */}
        {activeTab === "reports" && (
          <div>
            <h2 className="text-base font-semibold text-blue-900 mb-4">📄 Patient Reports ({patientReports.length})</h2>
            {patientReports.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <p className="text-slate-400 text-sm">No reports uploaded yet by this patient.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {patientReports.map((r, i) => (
                  <div key={i} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                    {/* Report header — always visible */}
                    <div
                      className={`flex items-center justify-between p-4 cursor-pointer transition-all hover:bg-slate-50
                        ${selectedReport?.id === r.id ? "bg-blue-50 border-b border-blue-100" : ""}`}
                      onClick={() => setSelectedReport(selectedReport?.id === r.id ? null : r)}>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-xl">📄</div>
                        <div>
                          <p className="font-semibold text-sm text-slate-700">{r.fileName}</p>
                          <p className="text-xs text-slate-400">{r.reportType} · Uploaded {r.date}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold px-2 py-1 rounded-full
                          ${r.healthScore >= 80 ? "text-green-600 bg-green-50" : r.healthScore >= 60 ? "text-yellow-600 bg-yellow-50" : "text-red-500 bg-red-50"}`}>
                          Score: {r.healthScore}
                        </span>
                        {/* View original file button */}
                        <button
                          onClick={e => { e.stopPropagation(); setViewingPdf(r) }}
                          className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all">
                          👁️ View File
                        </button>
                        <span className="text-slate-400 text-xs">{selectedReport?.id === r.id ? "▲ Hide" : "▼ Details"}</span>
                      </div>
                    </div>

                    {/* Expanded report details */}
                    {selectedReport?.id === r.id && (
                      <div className="p-5 bg-slate-50">
                        {/* Metrics */}
                        <p className="text-xs font-semibold text-slate-500 mb-3">Report Values:</p>
                        <div className="grid grid-cols-2 gap-2 mb-4">
                          {r.metrics.map((m, j) => (
                            <div key={j} className="bg-white rounded-xl p-3 flex items-center justify-between">
                              <div>
                                <p className="text-xs font-semibold text-slate-700">{m.name}</p>
                                <p className="text-xs text-slate-400">Normal: {m.normal}</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-bold text-slate-700">{m.value}</p>
                                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${metricStyle[m.status]?.text} ${metricStyle[m.status]?.bg}`}>
                                  {m.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* AI Summary */}
                        <div className="bg-blue-50 rounded-xl p-3 mb-4">
                          <p className="text-xs font-semibold text-blue-700 mb-1">🤖 AI Summary</p>
                          <p className="text-xs text-slate-600 leading-relaxed">{r.summary}</p>
                        </div>

                        {/* Action buttons */}
                        <div className="flex gap-2 flex-wrap">
                          <button
                            onClick={() => setViewingPdf(r)}
                            className="bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-xl hover:bg-blue-800 transition-all flex items-center gap-1">
                            👁️ View Original PDF / Image
                          </button>
                          <button
                            onClick={() => { setSelectedReport(r); setActiveTab("diagnosis") }}
                            className="bg-green-600 text-white text-xs font-semibold px-4 py-2 rounded-xl hover:bg-green-700 transition-all flex items-center gap-1">
                            🩺 Add Diagnosis
                          </button>
                          <button
                            onClick={() => { setSelectedReport(r); setActiveTab("ai") }}
                            className="bg-white border border-slate-200 text-slate-600 text-xs font-semibold px-4 py-2 rounded-xl hover:bg-slate-50 transition-all">
                            🤖 Full AI Analysis
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── METRICS ── */}
        {activeTab === "metrics" && (
          <div>
            {patientReports.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <div className="text-5xl mb-3">🔬</div>
                <p className="text-slate-400 text-sm">No reports uploaded yet.</p>
              </div>
            ) : (
              <>
                <div className="flex gap-2 mb-4 flex-wrap">
                  {patientReports.map((r, i) => (
                    <button key={i} onClick={() => setSelectedReport(r)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all
                        ${selectedReport?.id === r.id || (!selectedReport && i === 0)
                          ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                      {r.reportType} — {r.date}
                    </button>
                  ))}
                </div>
                {(() => {
                  const rep = selectedReport || patientReports[0]
                  return (
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-base font-semibold text-blue-900">🔬 {rep.reportType}</h2>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-slate-400">{rep.date}</span>
                          <button onClick={() => setViewingPdf(rep)}
                            className="bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-blue-800 transition-all">
                            👁️ View Original File
                          </button>
                        </div>
                      </div>
                      {rep.metrics.map((m, i) => (
                        <div key={i} className={`flex items-center justify-between py-3 ${i < rep.metrics.length - 1 ? "border-b border-slate-50" : ""}`}>
                          <div>
                            <p className="font-semibold text-sm text-slate-700">{m.name}</p>
                            <p className="text-xs text-slate-400">Normal: {m.normal}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <p className="font-bold text-slate-700">{m.value}</p>
                            <span className={`text-xs font-bold px-3 py-1 rounded-full ${metricStyle[m.status]?.text} ${metricStyle[m.status]?.bg}`}>
                              {m.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </>
            )}
          </div>
        )}

        {/* ── AI ANALYSIS ── */}
        {activeTab === "ai" && (
          <div>
            {patientReports.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <div className="text-5xl mb-3">🤖</div>
                <p className="text-slate-400 text-sm">No reports uploaded yet.</p>
              </div>
            ) : (
              <>
                <div className="flex gap-2 mb-4 flex-wrap">
                  {patientReports.map((r, i) => (
                    <button key={i} onClick={() => setSelectedReport(r)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all
                        ${selectedReport?.id === r.id || (!selectedReport && i === 0)
                          ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                      {r.reportType} — {r.date}
                    </button>
                  ))}
                </div>
                {(() => {
                  const rep = selectedReport || patientReports[0]
                  const alreadyApproved = approvedRecs[rep.id]
                  return (
                    <div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                        {[
                          { l:"Total Tests", v:rep.metrics.length,                                                    c:"text-blue-900"   },
                          { l:"Risk Alerts", v:rep.metrics.filter(m=>m.status==="High"||m.status==="Low").length,     c:"text-red-500"    },
                          { l:"Borderline",  v:rep.metrics.filter(m=>m.status==="Borderline").length,                 c:"text-yellow-600" },
                        ].map(s => (
                          <div key={s.l} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
                            <p className="text-slate-400 text-xs mb-1">{s.l}</p>
                            <p className={`text-4xl font-bold ${s.c}`}>{s.v}</p>
                          </div>
                        ))}
                      </div>
                      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-5">
                        <div className="flex items-center justify-between mb-3">
                          <h2 className="text-base font-semibold text-blue-900">🤖 AI Summary — {rep.reportType}</h2>
                          <button onClick={() => setViewingPdf(rep)}
                            className="bg-blue-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-blue-800 transition-all">
                            👁️ View Original File
                          </button>
                        </div>
                        <p className="text-slate-600 text-sm leading-relaxed">{rep.summary}</p>
                      </div>
                      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-5">
                        <div className="flex items-center justify-between mb-4">
                          <h2 className="text-base font-semibold text-blue-900">💡 AI Recommendations</h2>
                          {!alreadyApproved ? (
                            <button onClick={() => handleApproveRecommendations(rep.id, rep.recommendations)}
                              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                              ✅ Approve All Recommendations
                            </button>
                          ) : (
                            <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-green-50 text-green-600">
                              ✓ Approved by {doctorName}
                            </span>
                          )}
                        </div>
                        {approveMsg && (
                          <div className="bg-green-50 border border-green-100 rounded-xl p-3 mb-4 text-green-700 text-xs font-semibold">
                            ✅ Recommendations approved and saved to patient history.
                          </div>
                        )}
                        <div className="flex flex-col gap-2">
                          {rep.recommendations.map((r, i) => (
                            <div key={i} className={`rounded-xl px-4 py-3 flex items-start gap-3 ${alreadyApproved ? "bg-green-50" : "bg-blue-50"}`}>
                              <span className={`text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${alreadyApproved ? "bg-green-600" : "bg-blue-700"}`}>
                                {i + 1}
                              </span>
                              <p className={`text-sm leading-relaxed ${alreadyApproved ? "text-green-800" : "text-blue-800"}`}>{r}</p>
                              {alreadyApproved && <span className="ml-auto text-green-500 text-xs flex-shrink-0">✓</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                      <button onClick={() => { setSelectedReport(rep); setActiveTab("diagnosis") }}
                        className="bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                        🩺 Add Diagnosis Based on This Report
                      </button>
                    </div>
                  )
                })()}
              </>
            )}
          </div>
        )}

        {/* ── DIAGNOSIS ── */}
        {activeTab === "diagnosis" && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <h2 className="text-base font-semibold text-blue-900 mb-5">🩺 Add Diagnosis & Prescription</h2>
            {patientReports.length > 0 && (
              <div className="mb-4">
                <label className="text-xs font-semibold text-slate-500 mb-2 block">Link to Report (optional)</label>
                <select value={selectedReport?.id || ""}
                  onChange={e => setSelectedReport(patientReports.find(r => r.id === e.target.value) || null)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white">
                  <option value="">— General diagnosis (not linked to a specific report) —</option>
                  {patientReports.map(r => (
                    <option key={r.id} value={r.id}>{r.reportType} — {r.date} — Score: {r.healthScore}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-2 block">Diagnosis <span className="text-red-400">*</span></label>
                <textarea value={diagText} onChange={e => setDiagText(e.target.value)} rows={4}
                  placeholder="e.g. Stage 1 Hypertension with pre-diabetic tendencies..."
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-2 block">Prescription</label>
                <textarea value={prescText} onChange={e => setPrescText(e.target.value)} rows={3}
                  placeholder="e.g. Tab. Amlodipine 5mg OD for 30 days..."
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-2 block">Additional Notes</label>
                  <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
                    placeholder="Lifestyle advice, diet recommendations..."
                    className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-2 block">Follow-up Date</label>
                  <input type="date" value={followUp} onChange={e => setFollowUp(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                </div>
              </div>
              <div className="flex items-center gap-4 pt-2">
                <button onClick={handleSaveDiagnosis} disabled={!diagText.trim()}
                  className={`px-6 py-3 rounded-xl font-semibold text-sm transition-all
                    ${diagText.trim() ? "bg-blue-700 hover:bg-blue-800 text-white" : "bg-slate-100 text-slate-400 cursor-not-allowed"}`}>
                  💾 Save Diagnosis
                </button>
                <button onClick={() => { setDiagText(""); setPrescText(""); setNotes(""); setFollowUp("") }}
                  className="px-6 py-3 rounded-xl font-semibold text-sm bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all">
                  ✕ Clear
                </button>
                {savedMsg && <span className="text-green-600 font-semibold text-sm">✅ Diagnosis saved successfully!</span>}
              </div>
            </div>
          </div>
        )}

        {/* ── HISTORY ── */}
        {activeTab === "history" && (
          <div>
            {patientDiagnoses.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center">
                <div className="text-5xl mb-3">📝</div>
                <p className="text-slate-400 text-sm">No diagnosis history yet.</p>
                <button onClick={() => setActiveTab("diagnosis")}
                  className="mt-4 bg-blue-700 text-white px-5 py-2 rounded-xl text-sm font-semibold">
                  Add First Diagnosis →
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {[...patientDiagnoses].reverse().map((d, i) => (
                  <div key={i} className={`bg-white rounded-2xl shadow-sm border p-6 ${d.type === "approved_recommendations" ? "border-green-200" : "border-slate-100"}`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg">{d.type === "approved_recommendations" ? "✅" : "🩺"}</span>
                        <p className="font-semibold text-slate-700">
                          {d.type === "approved_recommendations" ? "AI Recommendations Approved" : "Diagnosis"}
                        </p>
                        {d.reportName && (
                          <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full font-medium">
                            📄 {d.reportName}
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-slate-400">{d.date}</p>
                        <p className="text-xs text-blue-600 font-medium">{d.doctor}</p>
                      </div>
                    </div>
                    <p className="text-slate-600 text-sm mb-3 leading-relaxed">{d.text}</p>
                    {d.prescription && (
                      <div className={`rounded-xl p-3 mb-2 ${d.type === "approved_recommendations" ? "bg-green-50" : "bg-blue-50"}`}>
                        <p className={`text-xs font-semibold mb-1 ${d.type === "approved_recommendations" ? "text-green-700" : "text-blue-700"}`}>
                          {d.type === "approved_recommendations" ? "✅ Approved Recommendations" : "💊 Prescription"}
                        </p>
                        <p className={`text-xs ${d.type === "approved_recommendations" ? "text-green-600" : "text-blue-600"}`}>{d.prescription}</p>
                      </div>
                    )}
                    {d.notes && (
                      <div className="bg-slate-50 rounded-xl p-3 mb-2">
                        <p className="text-xs font-semibold text-slate-600 mb-1">📝 Notes</p>
                        <p className="text-xs text-slate-500">{d.notes}</p>
                      </div>
                    )}
                    {d.followUp && (
                      <div className="bg-green-50 rounded-xl p-3">
                        <p className="text-xs font-semibold text-green-700 mb-1">📅 Follow-up</p>
                        <p className="text-xs text-green-600">{d.followUp}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── PATIENT INFO ── */}
        {activeTab === "patient" && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-semibold text-blue-900">👤 Patient Information</h2>
              <button onClick={() => setEditingPatient(!editingPatient)}
                className="bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                {editingPatient ? "✕ Cancel" : "✏️ Edit Info"}
              </button>
            </div>
            {editingPatient ? (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Age</label>
                    <input value={editAge} onChange={e => setEditAge(e.target.value)} placeholder="e.g. 25" type="number"
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Gender</label>
                    <select value={editGender} onChange={e => setEditGender(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white">
                      <option value="">Select</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Phone</label>
                    <input value={editPhone} onChange={e => setEditPhone(e.target.value)} placeholder="+91 9999999999"
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-2 block">Blood Group</label>
                    <input value={editBlood} onChange={e => setEditBlood(e.target.value)} placeholder="e.g. O+"
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={handleSavePatientInfo}
                    className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl font-semibold text-sm transition-all">
                    💾 Save Changes
                  </button>
                  {patientSaved && <span className="text-green-600 font-semibold text-sm">✅ Patient info updated!</span>}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                {[
                  { l:"Full Name",       v: selected.name },
                  { l:"Email",           v: selected.email },
                  { l:"Age",             v: selected.age ? `${selected.age} years` : "Not set" },
                  { l:"Gender",          v: selected.gender || "Not set" },
                  { l:"Phone",           v: selected.phone || "Not set" },
                  { l:"Blood Group",     v: selected.blood || "Not set" },
                  { l:"Primary Condition", v: selected.condition || "Not set" },
                  { l:"Last Visit",      v: selected.lastVisit || "No visits" },
                  { l:"Total Reports",   v: `${patientReports.length} report${patientReports.length !== 1 ? "s" : ""}` },
                  { l:"Health Score",    v: selected.score ? `${selected.score}/100` : "No score yet" },
                ].map(f => (
                  <div key={f.l} className="bg-slate-50 rounded-xl p-4">
                    <p className="text-slate-400 text-xs mb-1">{f.l}</p>
                    <p className="font-semibold text-slate-700 text-sm">{f.v}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  // ── SECTION VIEW ──
  return (
    <div>
      {/* Section navigation */}
      <div className="flex gap-2 mb-8">
        {[
          { id: "patients",      icon: "👥", label: "My Patients"  },
          { id: "appointments",  icon: "📅", label: "Appointments" },
          { id: "availability",  icon: "⚙️", label: "Availability" },
        ].map(s => (
          <button key={s.id} onClick={() => setSection(s.id)}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all
              ${section === s.id ? "bg-blue-700 text-white shadow-sm" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            {s.icon} {s.label}
          </button>
        ))}
      </div>

      {section === "patients" && (<div>
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-blue-900">My Patients</h1>
        <p className="text-slate-400 mt-1 text-sm">
          {patients.length === 0
            ? "No patients registered yet."
            : `${patients.length} registered patient${patients.length > 1 ? "s" : ""} — real data from reports`}
        </p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { l:"Total Patients", v:patients.length,                                  c:"text-blue-900",   bg:"bg-blue-50",   icon:"👥" },
          { l:"Critical",       v:patients.filter(p=>p.status==="Critical").length, c:"text-red-500",    bg:"bg-red-50",    icon:"🚨" },
          { l:"Moderate",       v:patients.filter(p=>p.status==="Moderate").length, c:"text-yellow-600", bg:"bg-yellow-50", icon:"⚠️" },
          { l:"Healthy",        v:patients.filter(p=>p.status==="Healthy").length,  c:"text-green-600",  bg:"bg-green-50",  icon:"✅" },
        ].map(s => (
          <div key={s.l} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
            <div className={`w-10 h-10 rounded-xl ${s.bg} flex items-center justify-center text-lg mb-3`}>{s.icon}</div>
            <p className="text-slate-400 text-xs mb-1">{s.l}</p>
            <p className={`text-3xl font-bold ${s.c}`}>{s.v}</p>
          </div>
        ))}
      </div>
      <div className="flex gap-3 mb-3 flex-wrap">
        <input type="text" placeholder="Search patients by name, email or condition..."
          value={search} onChange={e => setSearch(e.target.value)}
          className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 min-w-[200px]" />
        <div className="flex gap-2">
          {["all","Critical","Moderate","Healthy"].map(s => (
            <button key={s} onClick={() => setFilterStatus(s)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all capitalize
                ${filterStatus === s ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              {s === "all" ? "All" : s}
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-end mb-3">
        <button onClick={loadPatients}
          className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-all">
          🔄 Refresh Patient List
        </button>
      </div>
      {patients.length === 0 ? (
        <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
          <div className="text-6xl mb-4">👥</div>
          <h2 className="text-xl font-bold text-blue-900">No Patients Yet</h2>
          <p className="text-slate-400 text-sm mt-2">Patients will appear here once they register through the Patient Portal.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center text-slate-400 text-sm">No patients match your search.</div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map(p => (
            <div key={p.email} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold text-white flex-shrink-0
                  ${p.status==="Critical" ? "bg-red-400" : p.status==="Moderate" ? "bg-yellow-400" : "bg-green-400"}`}>
                  {p.name?.charAt(0) || "P"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-slate-800">{p.name}</p>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${statusStyle[p.status]?.text} ${statusStyle[p.status]?.bg}`}>
                      {p.status}
                    </span>
                    {p.reportsCount > 0 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-600">
                        {p.reportsCount} report{p.reportsCount > 1 ? "s" : ""}
                      </span>
                    )}
                    {p.newReports > 0 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 animate-pulse">
                        🆕 {p.newReports} new
                      </span>
                    )}
                    {p.reportsCount === 0 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">No reports</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {p.age ? `${p.age} yrs` : "Age N/A"} · {p.gender || "Gender N/A"} · {p.condition}
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">📧 {p.email} · Last visit: {p.lastVisit}</p>
                </div>
                <div className="text-center flex-shrink-0">
                  <p className="text-xs text-slate-400 mb-1">Score</p>
                  {p.score ? (
                    <p className={`text-2xl font-bold ${p.score>=80 ? "text-green-600" : p.score>=60 ? "text-yellow-600" : "text-red-500"}`}>{p.score}</p>
                  ) : (
                    <p className="text-2xl font-bold text-slate-300">—</p>
                  )}
                </div>
                <DownloadRecordButton patientId={p.patient_id} />
                <button onClick={() => handleSelectPatient(p)}
                  className="bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-xl font-semibold text-sm flex-shrink-0 transition-all">
                  View →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>)}

      {/* ── APPOINTMENTS SECTION ── */}
      {section === "appointments" && (
        <div>
          <div className="mb-6 flex items-start justify-between gap-4 flex-wrap">
            <h1 className="text-4xl font-bold text-blue-900">Appointments</h1>
            <SchedulePDFBar onDownload={apiDownloadDoctorSchedulePDF} />
          </div>

          {/* Sub-tabs */}
          <div className="flex gap-2 mb-6">
            <button onClick={() => setApptSubTab("pending")}
              className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2
                ${apptSubTab === "pending" ? "bg-yellow-500 text-white shadow-sm" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              ⏳ Pending Requests
              {pendingAppts.length > 0 && (
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${apptSubTab === "pending" ? "bg-yellow-400 text-white" : "bg-yellow-100 text-yellow-700"}`}>
                  {pendingAppts.length}
                </span>
              )}
            </button>
            <button onClick={() => setApptSubTab("upcoming")}
              className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2
                ${apptSubTab === "upcoming" ? "bg-green-600 text-white shadow-sm" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              ✅ Upcoming
              {upcomingAppts.length > 0 && (
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${apptSubTab === "upcoming" ? "bg-green-500 text-white" : "bg-green-100 text-green-700"}`}>
                  {upcomingAppts.length}
                </span>
              )}
            </button>
          </div>

          {apptToast && (
            <div className="bg-green-50 border border-green-100 rounded-xl px-4 py-3 mb-5 text-sm font-medium text-green-700">
              {apptToast}
            </div>
          )}

          {/* Pending sub-tab */}
          {apptSubTab === "pending" && (
            apptLoading ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <p className="text-slate-400 text-sm">Loading appointments...</p>
              </div>
            ) : pendingAppts.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <div className="text-5xl mb-3">📅</div>
                <h2 className="text-lg font-bold text-blue-900">No Pending Requests</h2>
                <p className="text-slate-400 text-sm mt-2">You have no pending appointment requests right now.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {pendingAppts.map(appt => (
                  <div key={appt.id} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold text-sm flex-shrink-0">
                          {(appt.patient_name || "P").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800">{appt.patient_name || "Patient"}</p>
                          <p className="text-xs text-slate-400">
                            📅 {appt.preferred_date} at {appt.preferred_time}
                            {appt.patient_age ? ` · ${appt.patient_age} yrs` : ""}
                            {appt.patient_gender ? ` · ${appt.patient_gender}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold px-3 py-1 rounded-full bg-yellow-50 text-yellow-700 border border-yellow-200 flex-shrink-0">
                        ⏳ Pending
                      </span>
                    </div>

                    <div className="bg-slate-50 rounded-xl px-4 py-3 mb-4">
                      <p className="text-xs font-semibold text-slate-400 mb-0.5">Reason</p>
                      <p className="text-sm text-slate-700">{appt.reason}</p>
                    </div>

                    {rejectingId === appt.id ? (
                      <div>
                        <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={2}
                          placeholder="Reason for rejection (optional)..."
                          className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 resize-none mb-2" />
                        <div className="flex gap-2">
                          <button onClick={() => handleRejectAppt(appt.id)}
                            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                            Confirm Reject
                          </button>
                          <button onClick={() => { setRejectingId(null); setRejectReason("") }}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button onClick={() => handleApproveAppt(appt.id)}
                          className="bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition-all">
                          ✅ Approve
                        </button>
                        <button onClick={() => { setRejectingId(appt.id); setRejectReason("") }}
                          className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all">
                          ❌ Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          )}

          {/* Upcoming sub-tab */}
          {apptSubTab === "upcoming" && (
            upcomingAppts.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <div className="text-5xl mb-3">✅</div>
                <h2 className="text-lg font-bold text-blue-900">No Upcoming Appointments</h2>
                <p className="text-slate-400 text-sm mt-2">Approved appointments will appear here once you confirm them.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {upcomingAppts.map(appt => (
                  <div key={appt.id} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-green-700 font-bold text-sm flex-shrink-0">
                          {(appt.patient_name || "P").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800">{appt.patient_name || "Patient"}</p>
                          <p className="text-xs text-slate-400">
                            {appt.patient_email || ""}
                            {appt.patient_age ? ` · ${appt.patient_age} yrs` : ""}
                            {appt.patient_gender ? ` · ${appt.patient_gender}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold px-3 py-1 rounded-full bg-green-50 text-green-700 border border-green-200 flex-shrink-0">
                        ✅ Confirmed
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div className="bg-green-50 rounded-xl px-4 py-3">
                        <p className="text-xs font-semibold text-green-600 mb-0.5">Date</p>
                        <p className="text-sm font-semibold text-slate-800">{appt.confirmed_date || appt.preferred_date}</p>
                      </div>
                      <div className="bg-green-50 rounded-xl px-4 py-3">
                        <p className="text-xs font-semibold text-green-600 mb-0.5">Time</p>
                        <p className="text-sm font-semibold text-slate-800">{appt.confirmed_time || appt.preferred_time}</p>
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-xl px-4 py-3 mt-3">
                      <p className="text-xs font-semibold text-slate-400 mb-0.5">Reason</p>
                      <p className="text-sm text-slate-700">{appt.reason}</p>
                    </div>

                    {/* Cancel inline form */}
                    {cancellingId === appt.id && (
                      <div className="mt-3 border border-red-100 bg-red-50 rounded-xl p-4">
                        <p className="text-xs font-semibold text-red-700 mb-2">Cancellation Reason <span className="text-red-400">*</span></p>
                        <textarea value={cancelReason} onChange={e => setCancelReason(e.target.value)} rows={2}
                          placeholder="Reason for cancellation..."
                          className="w-full border border-red-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-300 resize-none bg-white mb-2" />
                        <div className="flex gap-2">
                          <button onClick={() => handleCancelAppt(appt.id)} disabled={!cancelReason.trim() || rescheduleActionBusy}
                            className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                            {rescheduleActionBusy ? "Cancelling..." : "Confirm Cancel"}
                          </button>
                          <button onClick={() => { setCancellingId(null); setCancelReason("") }}
                            className="bg-white border border-red-200 text-red-500 px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:bg-red-50">
                            Back
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Reschedule inline form */}
                    {reschedulingId === appt.id && (
                      <div className="mt-3 border border-blue-100 bg-blue-50 rounded-xl p-4">
                        <p className="text-xs font-semibold text-blue-700 mb-3">Propose New Date & Time</p>
                        <div className="grid grid-cols-2 gap-3 mb-2">
                          <div>
                            <label className="text-xs text-blue-600 font-semibold mb-1 block">New Date <span className="text-red-400">*</span></label>
                            <input type="date" value={rescheduleDate} onChange={e => setRescheduleDate(e.target.value)}
                              className="w-full border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white" />
                          </div>
                          <div>
                            <label className="text-xs text-blue-600 font-semibold mb-1 block">New Time <span className="text-red-400">*</span></label>
                            <input type="time" value={rescheduleTime} onChange={e => setRescheduleTime(e.target.value)}
                              className="w-full border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white" />
                          </div>
                        </div>
                        <textarea value={rescheduleReason} onChange={e => setRescheduleReason(e.target.value)} rows={2}
                          placeholder="Reason for reschedule (optional)..."
                          className="w-full border border-blue-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none bg-white mb-2" />
                        <div className="flex gap-2">
                          <button onClick={() => handleRescheduleAppt(appt.id)} disabled={!rescheduleDate || !rescheduleTime || rescheduleActionBusy}
                            className="bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                            {rescheduleActionBusy ? "Proposing..." : "Propose Reschedule"}
                          </button>
                          <button onClick={() => { setReschedulingId(null); setRescheduleDate(""); setRescheduleTime(""); setRescheduleReason("") }}
                            className="bg-white border border-blue-200 text-blue-600 px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:bg-blue-100">
                            Back
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Action buttons — only when no inline form is open for this card */}
                    {cancellingId !== appt.id && reschedulingId !== appt.id && (
                      <div className="flex gap-2 mt-3">
                        <button onClick={() => { setReschedulingId(appt.id); setCancellingId(null) }}
                          className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                          🔄 Reschedule
                        </button>
                        <button onClick={() => { setCancellingId(appt.id); setReschedulingId(null); setCancelReason("") }}
                          className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-4 py-2 rounded-xl text-xs font-semibold transition-all">
                          ✕ Cancel Appointment
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* ── AVAILABILITY SECTION ── */}
      {section === "availability" && (
        <div>
          <div className="mb-8">
            <h1 className="text-4xl font-bold text-blue-900">Availability</h1>
            <p className="text-slate-400 mt-1 text-sm">Set your working hours and appointment slot duration</p>
          </div>

          {availLoading ? (
            <div className="bg-white rounded-2xl p-10 text-center border border-slate-100">
              <p className="text-slate-400 text-sm">Loading your availability...</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 max-w-xl">
              <div className="mb-6">
                <p className="text-xs font-semibold text-slate-500 mb-3">Working Days</p>
                <div className="flex gap-2 flex-wrap">
                  {ALL_DAYS.map(day => {
                    const active = selectedDays.includes(day)
                    return (
                      <button key={day} type="button" onClick={() => toggleDay(day)}
                        className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all
                          ${active ? "bg-blue-700 text-white" : "bg-slate-50 border border-slate-200 text-slate-600 hover:border-blue-300"}`}>
                        {day}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-2 block">Start Time</label>
                  <input type="time" value={avail.working_hours_start}
                    onChange={e => setAvail(a => ({ ...a, working_hours_start: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-2 block">End Time</label>
                  <input type="time" value={avail.working_hours_end}
                    onChange={e => setAvail(a => ({ ...a, working_hours_end: e.target.value }))}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                </div>
              </div>

              <div className="mb-6">
                <label className="text-xs font-semibold text-slate-500 mb-2 block">Slot Duration (minutes)</label>
                <select value={avail.slot_duration_minutes}
                  onChange={e => setAvail(a => ({ ...a, slot_duration_minutes: Number(e.target.value) }))}
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white">
                  {[15, 20, 30, 45, 60].map(d => (
                    <option key={d} value={d}>{d} minutes</option>
                  ))}
                </select>
              </div>

              {availError && (
                <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-red-600 text-sm mb-4">
                  ⚠️ {availError}
                </div>
              )}
              {availSaved && (
                <div className="bg-green-50 border border-green-100 rounded-xl px-4 py-3 text-green-700 text-sm font-medium mb-4">
                  ✅ Availability saved successfully!
                </div>
              )}

              <button onClick={handleSaveAvailability} disabled={availSaving}
                className="bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold px-6 py-3 rounded-xl text-sm transition-all">
                {availSaving ? "Saving..." : "💾 Save Availability"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}