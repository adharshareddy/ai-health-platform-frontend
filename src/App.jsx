import { useState, useEffect, useRef } from "react"
import Login from "./Login"
import Reports from "./Reports"
import Timeline from "./Timeline"
import DoctorPortal from "./DoctorPortal"
import AdminPortal from "./AdminPortal"
import AIExplanation from "./AIExplanation"
import Predictions from "./Predictions"
import Appointments from "./Appointments"
import { apiGeneratePredictions, apiUploadReport, apiGetReportStatus, apiSaveAnalysis, apiGetMyReportsFull, apiSoftDeleteReport, apiRestoreReport, apiPermanentDeleteReport, apiGetBinReports, apiCorrectValues, apiResubmitProfile, apiGetMyProfile, apiUpdateMyProfile, apiGetMyDoctorNotes } from "./services/api"

// All patient/doctor data lives on the backend now.
// sessionStorage is used only for the auth token + logged-in user identity.

// Doctor notes are stored as JSON in the backend `note` column — parse with a
// plain-text fallback for any legacy rows.
export function parseDoctorNote(n) {
  let data = {}
  try { data = JSON.parse(n.note) } catch { data = { text: n.note } }
  const createdDate = n.created_at
    ? new Date(n.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : ""
  return {
    id: String(n.note_id),
    patientId: n.patient_id,
    type: n.note_type === "approved_recommendations" ? "approved_recommendations" : undefined,
    date: data.date || createdDate,
    doctor: data.doctor || "Doctor",
    text: data.text || "",
    prescription: data.prescription || "",
    notes: data.notes || "",
    followUp: data.followUp || "",
    reportId: data.reportId != null ? String(data.reportId) : null,
    reportName: data.reportName || null,
  }
}

// Newest first — the canonical order for every report list in the app.
export function sortReportsDesc(reports) {
  return [...reports].sort((a, b) => new Date(b.rawDate || 0) - new Date(a.rawDate || 0))
}

function NavBtn({ icon, label, active, onClick, badge }) {
  return (
    <button onClick={onClick}
      className={`w-full text-left px-4 py-3 rounded-xl flex items-center gap-3 text-sm font-medium mb-1 transition-all
        ${active
          ? "bg-white/20 text-white border border-white/20 font-semibold"
          : "text-white/60 hover:bg-white/10 hover:text-white border border-transparent"}`}>
      <span className="text-lg">{icon}</span>
      <span className="flex-1">{label}</span>
      {badge > 0 && (
        <span className="bg-blue-500 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
          {badge}
        </span>
      )}
    </button>
  )
}

function Sidebar({ name, role, onLogout, children }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      {/* Mobile top bar with hamburger (hidden on md+) */}
      <div className="md:hidden fixed top-0 inset-x-0 z-40 bg-blue-900 flex items-center gap-3 px-4 py-3 shadow-md">
        <button onClick={() => setOpen(true)} aria-label="Open menu"
          className="text-white text-2xl leading-none px-1">☰</button>
        <span className="text-white font-bold text-base">🩺 AI Health</span>
        <span className="text-white/40 text-xs ml-auto">{role}</span>
      </div>
      {/* Backdrop for the mobile drawer */}
      {open && (
        <div className="md:hidden fixed inset-0 bg-black/50 z-40" onClick={() => setOpen(false)} />
      )}
      <div className={`w-[260px] bg-gradient-to-b from-blue-900 to-blue-800 flex flex-col flex-shrink-0 p-5
        fixed inset-y-0 left-0 z-50 transform transition-transform duration-200 overflow-y-auto
        ${open ? "translate-x-0" : "-translate-x-full"}
        md:static md:translate-x-0 md:min-h-screen`}
        onClick={() => setOpen(false)}>
      <div className="flex items-center gap-3 mb-8">
        <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-lg">🩺</div>
        <div>
          <p className="text-white font-bold text-lg leading-none">AI Health</p>
          <p className="text-white/40 text-xs mt-0.5">{role}</p>
        </div>
        <button onClick={e => { e.stopPropagation(); setOpen(false) }} aria-label="Close menu"
          className="md:hidden ml-auto text-white/60 hover:text-white text-xl px-1">✕</button>
      </div>
      <div className="flex-1">{children}</div>
      <div className="border-t border-white/10 pt-4 mt-4">
        <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white/10 mb-2">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
            {name?.charAt(0)?.toUpperCase() || "U"}
          </div>
          <div className="overflow-hidden">
            <p className="text-white text-sm font-semibold truncate">{name || "User"}</p>
            <p className="text-white/40 text-xs truncate">{role}</p>
          </div>
        </div>
        <button onClick={onLogout}
          className="w-full text-left px-3 py-2 rounded-xl text-white/50 hover:bg-white/10 hover:text-white/80 text-sm flex items-center gap-2 transition-all">
          🚪 Logout
        </button>
      </div>
      </div>
    </>
  )
}

function StatCard({ icon, label, value, valueColor, iconBg }) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 hover:-translate-y-0.5 hover:shadow-md transition-all">
      <div className={`w-11 h-11 rounded-xl ${iconBg} flex items-center justify-center text-xl mb-4`}>{icon}</div>
      <p className="text-slate-400 text-xs mb-1">{label}</p>
      <p className={`text-4xl font-bold ${valueColor}`}>{value}</p>
    </div>
  )
}

function Dashboard({ reports, onGoToReports, onDeleteReport }) {
  // Reports are kept newest-first, so index 0 is the latest report.
  const lastReport = reports.length > 0 ? reports[0] : null
  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl md:text-4xl font-bold text-blue-900">Dashboard</h1>
        <p className="text-slate-400 mt-1 text-sm">Welcome back! Here's your health summary.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard icon="📄" label="Total Reports" value={reports.length} valueColor="text-blue-900" iconBg="bg-blue-50" />
        <StatCard icon="💚" label="Health Score"
          value={lastReport ? lastReport.healthScore : "—"}
          valueColor={lastReport ? (lastReport.healthScore >= 80 ? "text-green-600" : lastReport.healthScore >= 60 ? "text-yellow-600" : "text-red-500") : "text-slate-300"}
          iconBg="bg-green-50" />
        <StatCard icon="⚠️" label="Risk Alerts"
          value={lastReport ? lastReport.metrics.filter(m => m.status === "High").length : 0}
          valueColor="text-red-500" iconBg="bg-red-50" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-base font-semibold text-blue-900 mb-4">Recent Reports</h2>
          {reports.length === 0 ? (
            <div className="text-center py-10">
              <div className="text-5xl mb-3">📂</div>
              <p className="text-slate-400 text-sm mb-4">No reports yet. Upload your first report!</p>
              <button onClick={onGoToReports} className="bg-blue-700 hover:bg-blue-800 text-white px-6 py-2 rounded-xl text-sm font-semibold">
                Upload Report →
              </button>
            </div>
          ) : (
            reports.slice(0, 5).map((r, i) => (
              <div key={i} className={`flex items-center justify-between py-3 ${i < 4 ? "border-b border-slate-50" : ""}`}>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center">📄</div>
                  <div>
                    <p className="font-semibold text-sm text-slate-700">{r.fileName}</p>
                    <p className="text-xs text-slate-400">{r.date} · {r.reportType}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-3 py-1 rounded-full
                    ${r.healthScore >= 80 ? "text-green-600 bg-green-50" : r.healthScore >= 60 ? "text-yellow-600 bg-yellow-50" : "text-red-500 bg-red-50"}`}>
                    Score: {r.healthScore}
                  </span>
                  <button onClick={() => onDeleteReport(r.id)}
                    className="text-slate-300 hover:text-red-400 text-lg leading-none px-1 transition-all"
                    title="Delete this report">✕</button>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-base font-semibold text-blue-900 mb-4">Risk Alerts</h2>
          {reports.length === 0 ? (
            <p className="text-slate-400 text-sm text-center py-6">Upload a report to see alerts</p>
          ) : (
            <div className="flex flex-col gap-2">
              {lastReport.metrics.filter(m => m.status === "High" || m.status === "Borderline").slice(0, 4).map((m, i) => (
                <div key={i} className={`rounded-xl p-3 ${m.status === "High" ? "bg-red-50" : "bg-yellow-50"}`}>
                  <p className={`font-semibold text-xs ${m.status === "High" ? "text-red-700" : "text-yellow-700"}`}>
                    {m.status === "High" ? "⚠️" : "🔶"} {m.name}
                  </p>
                  <p className="text-slate-400 text-xs mt-0.5">{m.value}</p>
                </div>
              ))}
              {lastReport.metrics.filter(m => m.status === "High" || m.status === "Borderline").length === 0 && (
                <div className="bg-green-50 rounded-xl p-3">
                  <p className="text-green-700 font-semibold text-xs">✅ All values normal</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Profile({ user, onUpdate }) {
  const [editing, setEditing]   = useState(false)
  const [name, setName]         = useState(user.name || "")
  const [phone, setPhone]       = useState(user.phone || "")
  const [age, setAge]           = useState(user.age || "")
  const [gender, setGender]     = useState(user.gender || "")
  const [blood, setBlood]       = useState(user.blood || "")
  const [saved, setSaved]       = useState(false)
  const [saving, setSaving]     = useState(false)
  const [saveError, setSaveError] = useState("")

  // Fix 1: load real data from backend on mount
  useEffect(() => {
    apiGetMyProfile().then(p => {
      if (p.age        != null) setAge(String(p.age))
      if (p.gender     != null) setGender(p.gender)
      if (p.phone      != null) setPhone(p.phone)
      if (p.blood_group != null) setBlood(p.blood_group)
    }).catch(() => {})
  }, [])

  // Fix 2: persist to backend, then update sessionStorage
  async function handleSave() {
    setSaving(true)
    setSaveError("")
    const payload = {
      age: age ? parseInt(age, 10) : null,
      gender: gender || null,
      blood_group: blood || null,
      phone: phone || null,
    }
    console.log("[Profile.handleSave] SENDING:", payload)
    try {
      const resp = await apiUpdateMyProfile(payload)
      console.log("[Profile.handleSave] RESPONSE:", resp)
      const updated = { ...user, name, phone, age, gender, blood }
      onUpdate(updated)
      const stored = JSON.parse(sessionStorage.getItem("user") || "{}")
      sessionStorage.setItem("user", JSON.stringify({ ...stored, age, gender, phone, blood }))
      setEditing(false)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      console.error("[Profile.handleSave] ERROR:", err?.response?.status, err?.response?.data || err?.message)
      setSaveError("Failed to save. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-blue-900">My Profile</h1>
        <p className="text-slate-400 mt-1 text-sm">View and edit your personal health details</p>
      </div>
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8 max-w-2xl">
        <div className="flex items-center gap-5 mb-8 pb-6 border-b border-slate-100">
          <div className="w-20 h-20 rounded-full bg-blue-100 flex items-center justify-center text-4xl font-bold text-blue-700">
            {name?.charAt(0)?.toUpperCase() || "U"}
          </div>
          <div>
            <p className="text-xl font-bold text-slate-800">{name || "Patient"}</p>
            <p className="text-slate-400 text-sm">{user.email}</p>
            <span className="text-xs font-semibold px-3 py-1 bg-blue-50 text-blue-600 rounded-full mt-1 inline-block">Patient</span>
          </div>
          <button onClick={() => { setEditing(!editing); setSaveError("") }}
            className="ml-auto bg-blue-700 hover:bg-blue-800 text-white px-5 py-2 rounded-xl text-sm font-semibold transition-all">
            {editing ? "✕ Cancel" : "✏️ Edit Profile"}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {[
            { label:"Full Name",   value:name,       setter:setName,   placeholder:"Your full name",  editable:true  },
            { label:"Email",       value:user.email, setter:null,      placeholder:"",                editable:false },
            { label:"Phone",       value:phone,      setter:setPhone,  placeholder:"+91 9999999999",  editable:true  },
            { label:"Age",         value:age,        setter:setAge,    placeholder:"e.g. 25",         editable:true  },
            { label:"Gender",      value:gender,     setter:setGender, placeholder:"Male / Female",   editable:true  },
            { label:"Blood Group", value:blood,      setter:setBlood,  placeholder:"e.g. O+",         editable:true  },
          ].map(f => (
            <div key={f.label}>
              <label className="text-xs font-semibold text-slate-400 mb-1 block">{f.label}</label>
              {editing && f.editable ? (
                <input value={f.value} onChange={e => f.setter(e.target.value)} placeholder={f.placeholder}
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              ) : (
                <p className="text-slate-700 font-medium text-sm px-1">{f.value || <span className="text-slate-300">Not set</span>}</p>
              )}
            </div>
          ))}
        </div>
        {editing && (
          <button onClick={handleSave} disabled={saving}
            className="mt-6 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white px-6 py-2.5 rounded-xl text-sm font-semibold transition-all">
            {saving ? "Saving..." : "💾 Save Changes"}
          </button>
        )}
        {saved      && <p className="mt-4 text-green-600 text-sm font-semibold">✅ Profile updated successfully!</p>}
        {saveError  && <p className="mt-4 text-red-600 text-sm font-semibold">⚠️ {saveError}</p>}
      </div>
    </div>
  )
}

// All known CBC field definitions for the manual-correction form
const ALL_CBC_FIELDS = [
  { rawName: "hemoglobin",  label: "Hemoglobin",         unit: "g/dL"    },
  { rawName: "rbc",         label: "RBC Count",           unit: "10⁶/µL" },
  { rawName: "pcv",         label: "PCV (Haematocrit)",   unit: "%"       },
  { rawName: "mcv",         label: "MCV",                 unit: "fL"      },
  { rawName: "mch",         label: "MCH",                 unit: "pg"      },
  { rawName: "mchc",        label: "MCHC",                unit: "g/dL"    },
  { rawName: "rdw",         label: "RDW",                 unit: "%"       },
  { rawName: "wbc",         label: "WBC Count",           unit: "10³/µL"  },
  { rawName: "neutrophils", label: "Neutrophils",         unit: "%"       },
  { rawName: "lymphocytes", label: "Lymphocytes",         unit: "%"       },
  { rawName: "eosinophils", label: "Eosinophils",         unit: "%"       },
  { rawName: "monocytes",   label: "Monocytes",           unit: "%"       },
  { rawName: "basophils",   label: "Basophils",           unit: "%"       },
  { rawName: "platelets",   label: "Platelet Count",      unit: "10³/µL"  },
]

function MyReports({ reports, userEmail, onDeleteReport, onClearAllReports, onUpdateReport }) {
  const [search, setSearch]             = useState("")
  const [filter, setFilter]             = useState("all")
  const [viewing, setViewing]           = useState(null)
  const [activeTab, setActiveTab]       = useState("file")
  const [doctorNotes, setDoctorNotes]   = useState([])
  const [confirmClear, setConfirmClear] = useState(false)
  const [mainTab, setMainTab]           = useState("active")
  const [binReports, setBinReports]     = useState([])
  const [binLoading, setBinLoading]     = useState(false)
  const [confirmPermanent, setConfirmPermanent] = useState(null)
  const [editMode, setEditMode]         = useState(false)
  const [editDraft, setEditDraft]       = useState({})
  const [savingEdits, setSavingEdits]   = useState(false)

  useEffect(() => {
    let cancelled = false
    apiGetMyDoctorNotes()
      .then(notes => { if (!cancelled) setDoctorNotes((notes || []).map(parseDoctorNote)) })
      .catch(() => { if (!cancelled) setDoctorNotes([]) })
    return () => { cancelled = true }
  }, [userEmail, reports])

  async function loadBinReports() {
    setBinLoading(true)
    try {
      const data = await apiGetBinReports()
      setBinReports(data.map(r => mapBackendReport(r, userEmail, "")))
    } catch {
      setBinReports([])
    } finally {
      setBinLoading(false)
    }
  }

  async function handleMoveToBin(id) {
    try {
      await apiSoftDeleteReport(Number(id))
      onDeleteReport(id)
    } catch {}
  }

  async function handleRestoreReport(id) {
    try {
      await apiRestoreReport(Number(id))
      setBinReports(prev => prev.filter(r => r.id !== id))
    } catch {}
  }

  async function handlePermanentDeleteReport(id) {
    try {
      await apiPermanentDeleteReport(Number(id))
      setBinReports(prev => prev.filter(r => r.id !== id))
      setConfirmPermanent(null)
    } catch {}
  }

  function startEditMode(rep) {
    // Pre-fill draft from existing metrics (rawName → rawValue)
    const draft = {}
    for (const m of (rep.metrics || [])) {
      if (m.rawName) draft[m.rawName] = String(m.rawValue ?? "")
    }
    setEditDraft(draft)
    setEditMode(true)
  }

  async function handleSaveCorrections(rep) {
    const corrections = {}
    for (const [rawName, val] of Object.entries(editDraft)) {
      const n = parseFloat(val)
      if (!isNaN(n) && val !== "") corrections[rawName] = n
    }
    if (Object.keys(corrections).length === 0) { setEditMode(false); return }
    setSavingEdits(true)
    try {
      const updated = await apiCorrectValues(Number(rep.id), corrections)
      onUpdateReport && onUpdateReport(updated)
    } catch {}
    setSavingEdits(false)
    setEditMode(false)
  }

  // Reports are already newest-first.
  const filtered = reports.filter(r => {
    const matchSearch = r.fileName?.toLowerCase().includes(search.toLowerCase())
      || r.reportType?.toLowerCase().includes(search.toLowerCase())
    const matchFilter =
      filter === "all"      ? true
      : filter === "high"   ? r.metrics.some(m => m.status === "High")
      : filter === "normal" ? r.metrics.every(m => m.status === "Normal")
      : true
    return matchSearch && matchFilter
  })

  const statusStyle = {
    Normal:     { text:"text-green-600",  bg:"bg-green-50"  },
    Borderline: { text:"text-yellow-600", bg:"bg-yellow-50" },
    High:       { text:"text-red-500",    bg:"bg-red-50"    },
    Low:        { text:"text-blue-600",   bg:"bg-blue-50"   },
  }

  // `viewing` holds the report id — stable across deletes and re-sorts.
  const viewingReport = viewing !== null ? reports.find(r => String(r.id) === String(viewing)) : null
  if (viewingReport) {
    const rep = viewingReport
    const pdfSrc = rep.fileData || null
    const repDiagnoses = doctorNotes.filter(d => String(d.reportId) === String(rep.id))

    return (
      <div>
        <button onClick={() => { setViewing(null); setActiveTab("file") }}
          className="mb-6 bg-slate-100 hover:bg-slate-200 text-slate-600 px-4 py-2 rounded-xl font-medium text-sm transition-all">
          ← Back to My Reports
        </button>
        <div className="mb-6">
          <h1 className="text-4xl font-bold text-blue-900">{rep.fileName}</h1>
          <p className="text-slate-400 mt-1 text-sm">{rep.reportType} · Saved on {rep.date}</p>
        </div>
        <div className="flex gap-2 mb-6">
          {[
            { id:"file",     label:"📎 Original Report" },
            { id:"analysis", label:"🤖 AI Analysis"     },
            { id:"doctor",   label:`🩺 Doctor Notes${repDiagnoses.length > 0 ? ` (${repDiagnoses.length})` : ""}` },
          ].map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)}
              className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all
                ${activeTab === t.id ? "bg-blue-700 text-white shadow-sm" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="bg-blue-50 border border-blue-100 rounded-2xl px-6 py-5 mb-5 flex items-center gap-5">
          <div className="w-12 h-12 bg-blue-200 rounded-full flex items-center justify-center text-xl font-bold text-blue-800 flex-shrink-0">
            {rep.patientName?.charAt(0) || "P"}
          </div>
          <div>
            <p className="font-bold text-blue-900 text-lg">{rep.patientName || "Patient"}</p>
            <p className="text-blue-500 text-sm">{rep.reportType}</p>
            <p className="text-slate-400 text-xs mt-0.5">Saved: {rep.date}</p>
          </div>
          <div className="ml-auto text-right">
            <p className="text-xs text-slate-400 mb-1">Health Score</p>
            <p className={`text-5xl font-bold ${rep.healthScore >= 80 ? "text-green-600" : rep.healthScore >= 60 ? "text-yellow-600" : "text-red-500"}`}>
              {rep.healthScore}
            </p>
          </div>
        </div>

        {activeTab === "file" && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            {pdfSrc ? (
              <>
                {rep.fileType === "application/pdf" ? (
                  <iframe src={pdfSrc} title="Report PDF" className="w-full rounded-xl border border-slate-100" style={{ height:"80vh" }} />
                ) : (
                  <img src={pdfSrc} alt="Report" className="w-full rounded-xl border border-slate-100 object-contain max-h-[80vh]" />
                )}
                <div className="mt-4 flex items-center gap-3">
                  <a href={pdfSrc} download={rep.fileName}
                    className="inline-flex items-center gap-2 bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                    ⬇️ Download {rep.fileName}
                  </a>
                  <button
                    onClick={() => { handleMoveToBin(rep.id); setViewing(null) }}
                    className="inline-flex items-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-500 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">
                    📦 Move to Bin
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center py-16">
                <div className="text-5xl mb-3">📄</div>
                <p className="text-slate-400 text-sm">Original file not available.</p>
              </div>
            )}
          </div>
        )}

        {activeTab === "analysis" && (
          <div>
            {rep.manually_corrected && (
              <div className="mb-4 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2 text-amber-700 text-sm font-medium">
                ✏️ Some values were manually entered or corrected by the patient/reviewer.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
              {[
                { l:"Total Tests", v:rep.metrics.length,                                                  c:"text-blue-900"   },
                { l:"Risk Alerts", v:rep.metrics.filter(m => m.status==="High"||m.status==="Low").length, c:"text-red-500"    },
                { l:"Borderline",  v:rep.metrics.filter(m => m.status==="Borderline").length,             c:"text-yellow-600" },
              ].map(s => (
                <div key={s.l} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
                  <p className="text-slate-400 text-xs mb-1">{s.l}</p>
                  <p className={`text-4xl font-bold ${s.c}`}>{s.v}</p>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-blue-900">📋 Report Values</h2>
                {!editMode ? (
                  <button onClick={() => startEditMode(rep)}
                    className="bg-slate-50 hover:bg-slate-100 text-slate-600 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all border border-slate-200">
                    ✏️ Edit Values
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={() => setEditMode(false)}
                      className="bg-slate-50 hover:bg-slate-100 text-slate-500 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border border-slate-200">
                      Cancel
                    </button>
                    <button onClick={() => handleSaveCorrections(rep)} disabled={savingEdits}
                      className="bg-green-600 hover:bg-green-700 text-white px-4 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-60">
                      {savingEdits ? "Saving…" : "💾 Save Corrections"}
                    </button>
                  </div>
                )}
              </div>

              {editMode ? (
                <div>
                  {/* Existing extracted fields */}
                  {rep.metrics.map((m, i) => (
                    <div key={i} className={`flex items-center justify-between py-3 ${i < rep.metrics.length - 1 ? "border-b border-slate-50" : ""}`}>
                      <div className="flex-1 mr-4">
                        <p className="font-semibold text-sm text-slate-700">{m.name}</p>
                        <p className="text-xs text-slate-400">Normal: {m.normal}</p>
                      </div>
                      <input
                        type="number" step="any"
                        value={editDraft[m.rawName] ?? ""}
                        onChange={e => setEditDraft(d => ({ ...d, [m.rawName]: e.target.value }))}
                        className="w-28 border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-300"
                      />
                    </div>
                  ))}
                  {/* Missing fields — show CBC fields not yet in metrics */}
                  {(() => {
                    const existingRawNames = new Set(rep.metrics.map(m => m.rawName))
                    const missing = ALL_CBC_FIELDS.filter(f => !existingRawNames.has(f.rawName))
                    if (missing.length === 0) return null
                    return (
                      <div className="mt-4 pt-4 border-t border-slate-100">
                        <p className="text-xs font-semibold text-slate-400 mb-3">NOT DETECTED BY OCR — enter manually if available:</p>
                        {missing.map(f => (
                          <div key={f.rawName} className="flex items-center justify-between py-2.5 border-b border-slate-50">
                            <div className="flex-1 mr-4">
                              <p className="font-semibold text-sm text-slate-500">{f.label}</p>
                              <p className="text-xs text-orange-400 font-medium">Not detected by OCR</p>
                            </div>
                            <input
                              type="number" step="any" placeholder={`${f.unit}`}
                              value={editDraft[f.rawName] ?? ""}
                              onChange={e => setEditDraft(d => ({ ...d, [f.rawName]: e.target.value }))}
                              className="w-28 border border-orange-200 rounded-lg px-3 py-1.5 text-sm text-right focus:outline-none focus:ring-2 focus:ring-orange-300 placeholder:text-slate-300"
                            />
                          </div>
                        ))}
                      </div>
                    )
                  })()}
                </div>
              ) : (
                rep.metrics.map((m, i) => (
                  <div key={i} className={`flex items-center justify-between py-3 ${i < rep.metrics.length - 1 ? "border-b border-slate-50" : ""}`}>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-slate-700">{m.name}</p>
                        {m.corrected && (
                          <span className="text-xs text-green-600 font-semibold bg-green-50 px-2 py-0.5 rounded-full">✓ Manually verified</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">Normal: {m.normal}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <p className="font-bold text-slate-700">{m.value}</p>
                      <span className={`text-xs font-bold px-3 py-1 rounded-full ${statusStyle[m.status]?.text} ${statusStyle[m.status]?.bg}`}>{m.status}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-5">
              <h2 className="text-base font-semibold text-blue-900 mb-3">🤖 AI Summary</h2>
              <p className="text-slate-600 text-sm leading-relaxed">{rep.summary}</p>
            </div>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-10">
              <h2 className="text-base font-semibold text-blue-900 mb-4">💡 Recommendations</h2>
              <div className="flex flex-col gap-2">
                {rep.recommendations.map((rc, i) => (
                  <div key={i} className="bg-blue-50 rounded-xl px-4 py-3 flex items-start gap-3">
                    <span className="bg-blue-700 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                    <p className="text-blue-800 text-sm leading-relaxed">{rc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "doctor" && (
          <div>
            {repDiagnoses.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center">
                <div className="text-5xl mb-3">🩺</div>
                <p className="text-slate-400 text-sm">No doctor notes for this report yet.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {repDiagnoses.map((d, i) => (
                  <div key={i} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
                    <div className="flex items-center justify-between mb-3">
                      <p className="font-semibold text-slate-700">🩺 Diagnosis</p>
                      <div className="text-right">
                        <p className="text-xs text-slate-400">{d.date}</p>
                        <p className="text-xs text-blue-600 font-medium">{d.doctor}</p>
                      </div>
                    </div>
                    <p className="text-slate-600 text-sm mb-3 leading-relaxed">{d.text}</p>
                    {d.prescription && (
                      <div className="bg-blue-50 rounded-xl p-3 mb-2">
                        <p className="text-xs font-semibold text-blue-700 mb-1">💊 Prescription</p>
                        <p className="text-xs text-blue-600">{d.prescription}</p>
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
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-4xl font-bold text-blue-900">My Reports</h1>
          <p className="text-slate-400 mt-1 text-sm">All your saved medical reports — click any to view full details</p>
        </div>
        {mainTab === "active" && reports.length > 0 && (
          <button onClick={() => setConfirmClear(true)}
            className="bg-red-50 hover:bg-red-100 text-red-600 px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2">
            🗑️ Clear All Reports
          </button>
        )}
      </div>

      <div className="flex gap-2 mb-5">
        <button onClick={() => setMainTab("active")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${mainTab === "active" ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
          📋 My Reports
        </button>
        <button onClick={() => { setMainTab("bin"); loadBinReports() }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${mainTab === "bin" ? "bg-red-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
          🗑️ Bin
        </button>
      </div>

      {confirmClear && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl p-8 max-w-sm w-full mx-4">
            <div className="text-4xl mb-3 text-center">🗑️</div>
            <h3 className="text-lg font-bold text-slate-800 text-center mb-2">Clear All Reports?</h3>
            <p className="text-slate-500 text-sm text-center mb-6">
              This will permanently delete all <strong>{reports.length} reports</strong> and all linked doctor diagnoses. This cannot be undone.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmClear(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50 transition-all">
                Cancel
              </button>
              <button onClick={() => { onClearAllReports(); setConfirmClear(false) }}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-all">
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {mainTab === "active" ? (
        reports.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-16 text-center">
            <div className="text-6xl mb-4">📂</div>
            <h2 className="text-xl font-bold text-blue-900">No Reports Saved Yet</h2>
            <p className="text-slate-400 text-sm mt-2">Upload a report and click "Save to Timeline" — it will appear here.</p>
          </div>
        ) : (
          <>
            <div className="flex gap-3 mb-5 flex-wrap">
              <input type="text" placeholder="Search reports..." value={search} onChange={e => setSearch(e.target.value)}
                className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 min-w-[200px]" />
              <div className="flex gap-2">
                {[{ id:"all", label:"All" }, { id:"high", label:"⚠️ Has Alerts" }, { id:"normal", label:"✅ All Normal" }].map(f => (
                  <button key={f.id} onClick={() => setFilter(f.id)}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all
                      ${filter === f.id ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
              {[
                { l:"Total Saved", v:reports.length,                                                           c:"text-blue-900"   },
                { l:"High Risk",   v:reports.filter(r => r.metrics.some(m => m.status==="High")).length,       c:"text-red-500"    },
                { l:"Borderline",  v:reports.filter(r => r.metrics.some(m => m.status==="Borderline")).length, c:"text-yellow-600" },
                { l:"All Normal",  v:reports.filter(r => r.metrics.every(m => m.status==="Normal")).length,    c:"text-green-600"  },
              ].map(s => (
                <div key={s.l} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4 text-center">
                  <p className="text-slate-400 text-xs mb-1">{s.l}</p>
                  <p className={`text-3xl font-bold ${s.c}`}>{s.v}</p>
                </div>
              ))}
            </div>
            {filtered.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center text-slate-400 text-sm">No reports match your search.</div>
            ) : (
              <div className="flex flex-col gap-3">
                {filtered.map((r, i) => {
                  const hasAlerts = r.metrics.some(m => m.status === "High")
                  const hasBorder = r.metrics.some(m => m.status === "Borderline")
                  return (
                    <div key={i} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 hover:shadow-md hover:-translate-y-0.5 transition-all">
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 cursor-pointer
                          ${hasAlerts ? "bg-red-50" : hasBorder ? "bg-yellow-50" : "bg-green-50"}`}
                          onClick={() => { setViewing(r.id); setActiveTab("file") }}>📄</div>
                        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => { setViewing(r.id); setActiveTab("file") }}>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-slate-800">{r.fileName}</p>
                            {hasAlerts && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-600">⚠️ Alert</span>}
                            {!hasAlerts && hasBorder && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-yellow-50 text-yellow-600">🔶 Borderline</span>}
                            {!hasAlerts && !hasBorder && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-green-50 text-green-600">✅ Normal</span>}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">{r.reportType} · Saved {r.date}</p>
                          <div className="flex gap-3 mt-2 flex-wrap">
                            {r.metrics.slice(0, 3).map((m, j) => (
                              <span key={j} className="text-xs text-slate-500">
                                {m.name}: <span className={`font-semibold ${m.status==="High" ? "text-red-500" : m.status==="Borderline" ? "text-yellow-600" : "text-green-600"}`}>{m.value}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className={`rounded-2xl px-4 py-3 text-center flex-shrink-0 cursor-pointer
                          ${r.healthScore >= 80 ? "bg-green-50" : r.healthScore >= 60 ? "bg-yellow-50" : "bg-red-50"}`}
                          onClick={() => { setViewing(r.id); setActiveTab("file") }}>
                          <p className="text-xs text-slate-400 mb-0.5">Score</p>
                          <p className={`text-2xl font-bold ${r.healthScore >= 80 ? "text-green-600" : r.healthScore >= 60 ? "text-yellow-600" : "text-red-500"}`}>{r.healthScore}</p>
                        </div>
                        <button
                          onClick={() => handleMoveToBin(r.id)}
                          className="text-slate-300 hover:text-amber-400 text-xl font-bold flex-shrink-0 px-1 transition-all"
                          title="Move to Bin">✕</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )
      ) : (
        <div>
          {binLoading ? (
            <div className="flex items-center justify-center h-48">
              <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
            </div>
          ) : binReports.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-16 text-center">
              <div className="text-6xl mb-4">🗑️</div>
              <h2 className="text-xl font-bold text-blue-900">Bin is Empty</h2>
              <p className="text-slate-400 text-sm mt-2">Reports you move to bin will appear here. Restore or permanently delete them.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {binReports.map((r) => (
                <div key={r.id} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 opacity-75">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 bg-slate-50">📄</div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-600">{r.fileName}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{r.reportType} · Saved {r.date}</p>
                      <div className="flex gap-3 mt-2 flex-wrap">
                        {r.metrics.slice(0, 3).map((m, j) => (
                          <span key={j} className="text-xs text-slate-400">
                            {m.name}: <span className="font-semibold text-slate-500">{m.value}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                    {r.healthScore && (
                      <div className="rounded-2xl px-4 py-3 text-center flex-shrink-0 bg-slate-50">
                        <p className="text-xs text-slate-400 mb-0.5">Score</p>
                        <p className="text-2xl font-bold text-slate-400">{r.healthScore}</p>
                      </div>
                    )}
                    <div className="flex flex-col gap-2 flex-shrink-0">
                      <button
                        onClick={() => handleRestoreReport(r.id)}
                        className="bg-green-50 hover:bg-green-100 text-green-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all">
                        ↩️ Restore
                      </button>
                      <button
                        onClick={() => setConfirmPermanent(r)}
                        className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all">
                        🗑️ Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {confirmPermanent && (
            <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
              <div className="bg-white rounded-2xl shadow-xl p-8 max-w-sm w-full mx-4">
                <div className="text-4xl mb-3 text-center">⚠️</div>
                <h3 className="text-lg font-bold text-slate-800 text-center mb-2">Delete Permanently?</h3>
                <p className="text-slate-500 text-sm text-center mb-6">
                  "<strong>{confirmPermanent.fileName}</strong>" will be deleted forever. This cannot be undone.
                </p>
                <div className="flex gap-3">
                  <button onClick={() => setConfirmPermanent(null)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50 transition-all">
                    Cancel
                  </button>
                  <button onClick={() => handlePermanentDeleteReport(confirmPermanent.id)}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-all">
                    Delete Forever
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function mapBackendReport(r, userEmail, userName) {
  const dt = r.analyzed_at || r.upload_date
  const date = dt
    ? new Date(dt).toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" })
    : ""
  return {
    id: String(r.report_id),
    patientName: userName || "",
    patientEmail: userEmail || "",
    fileName: r.file_name,
    date,
    rawDate: dt || null,
    fileData: null,
    fileType: r.file_type,
    reportType: r.report_type,
    healthScore: r.health_score,
    metrics: r.metrics,
    summary: r.summary,
    recommendations: r.recommendations,
    ai_explanation: r.ai_explanation || null,
    manually_corrected: r.manually_corrected || false,
  }
}

function DoctorRejectedView({ user, onLogout, onResubmitted }) {
  const [spec, setSpec]       = useState(user.doctor_specialization || "")
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState("")

  async function handleResubmit() {
    if (!spec.trim()) { setError("Specialization is required"); return }
    setError("")
    setLoading(true)
    try {
      await apiResubmitProfile({ specialization: spec.trim() })
      onResubmitted()
    } catch (err) {
      const detail = err.response?.data?.detail
      setError(typeof detail === "string" ? detail : "Resubmission failed. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-3 shadow-lg">🩺</div>
          <h1 className="text-white text-3xl font-bold">AI Health</h1>
          <p className="text-white/50 text-sm mt-1">Intelligence Platform</p>
        </div>
        <div className="bg-white rounded-3xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center text-xl">⚠️</div>
            <div>
              <h2 className="text-lg font-bold text-red-700">Registration Not Approved</h2>
              <p className="text-slate-400 text-xs">Please review the feedback and resubmit</p>
            </div>
          </div>

          {user.rejection_reason && (
            <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 mb-6">
              <p className="text-xs font-semibold text-red-600 mb-1">Admin Feedback</p>
              <p className="text-sm text-red-700">{user.rejection_reason}</p>
            </div>
          )}

          <div className="mb-6">
            <p className="text-xs font-semibold text-slate-500 mb-1">Full Name</p>
            <p className="text-sm text-slate-700 px-1">{user.name}</p>
          </div>

          <div className="mb-6">
            <label className="text-xs font-semibold text-slate-500 mb-1 block">Specialization *</label>
            <input
              value={spec}
              onChange={e => setSpec(e.target.value)}
              placeholder="e.g. Cardiologist, General Physician"
              className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 mb-4 text-red-600 text-xs font-medium">⚠️ {error}</div>
          )}

          <button
            onClick={handleResubmit}
            disabled={loading}
            className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all"
          >
            {loading ? "Submitting..." : "Resubmit for Review →"}
          </button>

          <button onClick={onLogout} className="w-full mt-3 text-slate-400 text-xs hover:text-slate-600 transition-colors">
            Sign Out
          </button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(() => {
    // Pure initializer: reads storage, no side effects.
    // React StrictMode calls initializers twice in dev; side effects here would run twice.
    const rawUser  = sessionStorage.getItem("user")
    const rawToken = sessionStorage.getItem("token")
    if (!rawUser || !rawToken) return null
    try {
      const b64 = rawToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
      const payload = JSON.parse(atob(b64))
      // Expired tokens: return null; stale-key cleanup happens in the useEffect below.
      if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null
      const storedUser = JSON.parse(rawUser)
      return {
        ...storedUser,
        role:                 payload.role                  || storedUser.role,
        doctor_status:        payload.doctor_status         || storedUser.doctor_status        || null,
        rejection_reason:     payload.rejection_reason      || storedUser.rejection_reason      || null,
        doctor_specialization: payload.doctor_specialization || storedUser.doctor_specialization || null,
      }
    } catch {
      return null
    }
  })
  const [page, setPage]                     = useState("dashboard")
  const [doctorResubmitted, setDoctorResubmitted] = useState(false)
  const [reports, setReports]               = useState([])
  const [uploadFile, setUploadFile]         = useState(null)
  const [uploadStage, setUploadStage]       = useState("choose")
  const [analysisResult, setAnalysisResult] = useState(null)
  const [analysisSaved, setAnalysisSaved]   = useState(false)
  const [analysisLabs, setAnalysisLabs]     = useState(null)
  const [pollingReportId, setPollingReportId] = useState(null)
  const pollingIntervalRef = useRef(null)

  // Runs once on mount: removes stale expired-token keys from sessionStorage.
  // Kept separate from the useState initializer so that initializer stays a pure function.
  useEffect(() => {
    const rawToken = sessionStorage.getItem("token")
    if (!rawToken) return
    try {
      const b64 = rawToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
      const payload = JSON.parse(atob(b64))
      if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
        sessionStorage.removeItem("token")
        sessionStorage.removeItem("user")
      }
    } catch {
      sessionStorage.removeItem("token")
      sessionStorage.removeItem("user")
    }
  }, [])

  useEffect(() => {
    if (!pollingReportId) return
    pollingIntervalRef.current = setInterval(async () => {
      try {
        const data = await apiGetReportStatus(pollingReportId)
        if (data.status === "ready" || data.status === "failed") {
          clearInterval(pollingIntervalRef.current)
          pollingIntervalRef.current = null
          setPollingReportId(null)
          setAnalysisLabs(data.status === "ready" ? (data.extracted_labs || []) : [])
          setUploadStage("analysis")
        }
      } catch (e) {
        // network hiccup — keep polling
      }
    }, 5000)
    return () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current)
        pollingIntervalRef.current = null
      }
    }
  }, [pollingReportId])

  useEffect(() => {
    if (!user || user.role !== "patient") return
    let cancelled = false
    ;(async () => {
      try {
        const backendReports = await apiGetMyReportsFull()
        if (cancelled) return
        // Backend is the single source of truth; keep newest-first everywhere.
        setReports(sortReportsDesc(
          (backendReports || []).map(r => mapBackendReport(r, user.email, user.name))
        ))
      } catch {
        if (!cancelled) setReports([])
      }
    })()
    return () => { cancelled = true }
  }, [user]) // re-runs whenever user changes (login, logout)

  function handleLogin(userObj) {
    const rawName = userObj.name || userObj.email.split("@")[0]
    const cleanName = rawName.replace(/[._]/g, " ").replace(/\b\w/g, c => c.toUpperCase()).trim()
    const newUser = { ...userObj, name: cleanName }
    sessionStorage.setItem("user", JSON.stringify(newUser))
    setUser(newUser)
    setPage("dashboard")
  }

  function handleRegister(userObj) {
    // Registration is persisted by the backend (/auth/register) — nothing local to save.
    const rawName = userObj.name || userObj.email.split("@")[0]
    const cleanName = rawName.replace(/[._]/g, " ").replace(/\b\w/g, c => c.toUpperCase()).trim()
    setUser({ ...userObj, name: cleanName })
    setPage("dashboard")
  }

async function handleSaveToTimeline(result) {
  // Persist the analysis to the backend, then reload the authoritative list.
  // The uploaded file itself already lives on the server (from "Upload & Analyze");
  // nothing is stored in localStorage.
  try {
    await apiSaveAnalysis({
      report_type: result.reportType,
      health_score: result.healthScore,
      summary: result.summary,
      recommendations: result.recommendations,
      metrics: result.metrics,
      file_name: uploadFile?.name || "analysis",
      file_type: uploadFile?.type || "application/octet-stream",
    })
    const backendReports = await apiGetMyReportsFull()
    setReports(sortReportsDesc(
      (backendReports || []).map(r => mapBackendReport(r, user?.email, user?.name))
    ))
    setAnalysisSaved(true)
  } catch (err) {
    console.error("Backend save-analysis failed:", err)
  }

  apiGeneratePredictions().catch(() => {})
}

  async function handleDeleteReport(id) {
    try {
      await apiSoftDeleteReport(Number(id))
      setReports(prev => prev.filter(r => r.id !== id))
    } catch {}
  }

  async function handleClearAllReports() {
    // Soft-delete every report on the backend (moves them to the bin).
    const toDelete = [...reports]
    setReports([])
    await Promise.all(
      toDelete.map(r => apiSoftDeleteReport(Number(r.id)).catch(() => {}))
    )
  }

  async function handleUpload() {
    if (!uploadFile) return
    setUploadStage("uploading")
    try {
      const res = await apiUploadReport(uploadFile)
      // Backend now returns immediately: {report_id, status: "processing", message}
      setPollingReportId(res.report_id)
    } catch (err) {
      console.error("Upload failed:", err)
      setAnalysisLabs([])
      setUploadStage("analysis")
    }
  }

  function handleReset() {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current)
      pollingIntervalRef.current = null
    }
    setPollingReportId(null)
    setUploadFile(null)
    setUploadStage("choose"); setAnalysisResult(null); setAnalysisSaved(false)
    setAnalysisLabs(null)
  }

  function handleLogout() {
    sessionStorage.removeItem("token")
    sessionStorage.removeItem("user")
    setUser(null); setReports([]); setPage("dashboard"); handleReset()
  }

  if (!user) return <Login onLogin={handleLogin} onRegister={handleRegister} />

  if (user.role === "doctor") {
    // Rejected doctors get a limited resubmit view (or post-resubmit pending screen)
    if (user.doctor_status === "rejected" && !doctorResubmitted) {
      return (
        <DoctorRejectedView
          user={user}
          onLogout={handleLogout}
          onResubmitted={() => setDoctorResubmitted(true)}
        />
      )
    }
    // After resubmission within the same session — show pending confirmation
    if (doctorResubmitted) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex items-center justify-center p-4">
          <div className="w-full max-w-md">
            <div className="bg-white rounded-3xl p-10 shadow-2xl text-center">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center text-3xl mx-auto mb-4">🔄</div>
              <h2 className="text-xl font-bold text-blue-900 mb-2">Profile Under Review</h2>
              <p className="text-slate-500 text-sm mb-2">Your updated profile has been resubmitted.</p>
              <p className="text-slate-400 text-xs mb-6">
                An administrator will review your information and you will receive an email notification once a decision is made.
              </p>
              <button onClick={handleLogout}
                className="bg-blue-700 hover:bg-blue-800 text-white px-6 py-2.5 rounded-xl text-sm font-semibold transition-all">
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )
    }
    // Approved doctors — full portal
    return (
      <div className="flex min-h-screen bg-slate-50">
        <Sidebar name={user.name} role="Doctor Portal" onLogout={handleLogout} />
        <div className="flex-1 w-full min-w-0 p-4 pt-16 md:p-10 md:pt-10 overflow-y-auto"><DoctorPortal doctorName={user.name} doctorEmail={user.email} /></div>
      </div>
    )
  }

  if (user.role === "admin") return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar name={user.name} role="Admin Portal" onLogout={handleLogout} />
      <div className="flex-1 p-10 overflow-y-auto"><AdminPortal /></div>
    </div>
  )

  const nav = [
    { id:"dashboard",   icon:"🏠", label:"Dashboard"     },
    { id:"reports",     icon:"⬆️", label:"Upload"        },
    { id:"myreports",   icon:"🗂️", label:"My Reports", badge: reports.length },
    { id:"timeline",      icon:"📈", label:"Timeline"      },
    { id:"appointments",  icon:"📅", label:"Appointments"  },
    { id:"predictions",   icon:"🔬", label:"Predictions"   },
    { id:"aiexplain",     icon:"✨", label:"AI Explain"    },
    { id:"profile",     icon:"👤", label:"Profile"       },
  ]

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar name={user.name} role="Patient Portal" onLogout={handleLogout}>
        <nav>
          {nav.map(n => (
            <NavBtn key={n.id} icon={n.icon} label={n.label} active={page === n.id} badge={n.badge} onClick={() => setPage(n.id)} />
          ))}
        </nav>
        {uploadFile && (
          <div className="mt-4 bg-white/10 rounded-xl p-3">
            <p className="text-white/50 text-xs mb-1">Current Upload</p>
            <p className="text-white text-xs font-semibold truncate">{uploadFile.name}</p>
            <div className="flex items-center gap-1 mt-1">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${uploadStage==="analysis" ? "bg-green-400" : uploadStage==="uploaded" ? "bg-yellow-400" : "bg-blue-400"}`} />
              <p className="text-white/50 text-xs">
                {uploadStage==="choose" && "Selecting..."}
                {uploadStage==="uploaded" && "Ready to analyze"}
                {uploadStage==="analysis" && (analysisSaved ? "Saved ✓" : "Analyzed")}
              </p>
            </div>
          </div>
        )}
      </Sidebar>
      <div className="flex-1 p-10 overflow-y-auto">
        {page==="dashboard" && <Dashboard reports={reports} onGoToReports={() => setPage("reports")} onDeleteReport={handleDeleteReport} />}
        {page==="reports" && (
          <Reports
            file={uploadFile}
            stage={uploadStage} analysisResult={analysisResult} analysisSaved={analysisSaved}
            patientName={user?.name}
            labs={analysisLabs}
            onFileSelect={f => setUploadFile(f)}
            onUpload={handleUpload}
            onShowAnalysis={() => setUploadStage("analysis")}
            onBackToUpload={() => setUploadStage("choose")}
            onAnalysisReady={(res) => setAnalysisResult(res)}
            onSave={handleSaveToTimeline}
            onReset={handleReset}
          />
        )}
        {page==="myreports"   && <MyReports reports={reports} userEmail={user?.email} onDeleteReport={handleDeleteReport} onClearAllReports={handleClearAllReports}
          onUpdateReport={updated => setReports(prev => prev.map(r => r.id === String(updated.report_id) ? { ...mapBackendReport(updated, user.email, user.name), fileData: r.fileData } : r))} />}
        {page==="timeline"      && <Timeline reports={reports} />}
        {page==="appointments"  && <Appointments />}
        {page==="predictions"   && <Predictions user={user} />}
        {page==="aiexplain"   && <AIExplanation user={user} />}
        {page==="profile"     && <Profile user={user} onUpdate={setUser} />}
      </div>
    </div>
  )
}