import { useState, useEffect } from "react"
import { getDiagnoses, saveDoctor } from "./App"
import { apiGetAdminStats, apiGetAdminPatients, apiGetAdminDoctors, apiGetDoctorPatients, apiAssignPatient, apiUnassignPatient, apiGetPendingDoctors, apiApproveDoctor, apiRejectDoctor, apiExportExcel, apiGetAllAppointments, apiDownloadAdminSchedulePDF, apiDownloadAdminPatientRecordPDF } from "./services/api"

const statusStyle = {
  Critical:   { text:"text-red-600",    bg:"bg-red-50"    },
  Moderate:   { text:"text-yellow-600", bg:"bg-yellow-50" },
  Healthy:    { text:"text-green-600",  bg:"bg-green-50"  },
  Active:     { text:"text-green-600",  bg:"bg-green-50"  },
  Inactive:   { text:"text-slate-500",  bg:"bg-slate-100" },
  "On Leave": { text:"text-yellow-600", bg:"bg-yellow-50" },
  Confirmed:  { text:"text-green-600",  bg:"bg-green-50"  },
  Pending:    { text:"text-yellow-600", bg:"bg-yellow-50" },
  Cancelled:  { text:"text-red-600",    bg:"bg-red-50"    },
}

const metricStyle = {
  Normal:     { text:"text-green-600",  bg:"bg-green-50"  },
  Borderline: { text:"text-yellow-600", bg:"bg-yellow-50" },
  High:       { text:"text-red-500",    bg:"bg-red-50"    },
  Low:        { text:"text-blue-600",   bg:"bg-blue-50"   },
}

function BackBtn({ onClick, label="← Back" }) {
  return (
    <button onClick={onClick}
      className="mb-6 bg-slate-100 hover:bg-slate-200 text-slate-600 px-5 py-2 rounded-xl font-medium text-sm transition-all">
      {label}
    </button>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h3 className="text-lg font-bold text-blue-900">{title}</h3>
          <button onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 font-bold transition-all">✕</button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

function ConfirmModal({ message, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-sm w-full">
        <div className="text-4xl text-center mb-3">⚠️</div>
        <h3 className="text-lg font-bold text-slate-800 text-center mb-2">Are you sure?</h3>
        <p className="text-slate-500 text-sm text-center mb-6">{message}</p>
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm hover:bg-slate-50 transition-all">Cancel</button>
          <button onClick={onConfirm} className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-all">Confirm</button>
        </div>
      </div>
    </div>
  )
}

function InputField({ label, value, onChange, type="text", placeholder="", required=false }) {
  return (
    <div>
      <label className="text-xs font-semibold text-slate-500 block mb-1">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <input type={type} value={value} onChange={onChange} placeholder={placeholder}
        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
    </div>
  )
}

function SelectField({ label, value, onChange, options }) {
  return (
    <div>
      <label className="text-xs font-semibold text-slate-500 block mb-1">{label}</label>
      <select value={value} onChange={onChange}
        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white">
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

function AdminSchedulePDFBar({ doctors, onDownload }) {
  const today = new Date().toISOString().split("T")[0]
  const [doctorId, setDoctorId] = useState("")
  const [date, setDate] = useState(today)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const approvedDoctors = (doctors || []).filter(d => d.status === "Active" || d.status === "approved" || d.doctor_id)
  async function handleDownload() {
    if (!doctorId) return
    setLoading(true)
    setError("")
    try {
      await onDownload(doctorId, date)
    } catch (err) {
      console.error('[AdminSchedulePDF] download failed:', err?.response?.status, err?.message, err)
      const status = err?.response?.status
      if (status === 401 || status === 403) setError("Session expired — please re-login as admin")
      else if (status === 404) setError("Doctor not found")
      else setError(`Download failed (${status || err?.message || "unknown error"})`)
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="flex flex-col gap-1 items-end">
      <div className="flex items-center gap-2 flex-wrap">
        <select value={doctorId} onChange={e => { setDoctorId(e.target.value); setError("") }}
          className="border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 min-w-[160px]">
          <option value="">Select Doctor</option>
          {approvedDoctors.map(d => (
            <option key={d.doctor_id || d.id} value={d.doctor_id || d.id}>{d.name || d.spec}</option>
          ))}
        </select>
        <input type="date" value={date} onChange={e => setDate(e.target.value)}
          className="border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
        <button onClick={handleDownload} disabled={loading || !doctorId}
          className="bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5">
          {loading ? <span className="animate-spin">⏳</span> : "📄"} Download Schedule
        </button>
      </div>
      {error && <span className="text-red-500 text-xs font-medium">{error}</span>}
    </div>
  )
}

function AdminRecordBtn({ patientId }) {
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState(false)
  async function handleDownload() {
    setLoading(true)
    setErr(false)
    try {
      await apiDownloadAdminPatientRecordPDF(patientId, null)
    } catch (e) {
      console.error('[AdminRecordBtn] download failed:', e?.response?.status, e?.message, 'patientId:', patientId, e)
      setErr(true)
    } finally {
      setLoading(false)
    }
  }
  return (
    <button onClick={handleDownload} disabled={loading} title={err ? "Download failed — check console" : "Download patient record PDF"}
      className={`text-xs border ${err ? "border-red-300 text-red-600 hover:bg-red-50" : "border-blue-200 text-blue-700 hover:bg-blue-50"} disabled:opacity-60 font-semibold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1`}>
      {loading ? <span className="animate-spin">⏳</span> : err ? "❌" : "📄"} Record
    </button>
  )
}

export default function AdminPortal() {
  const [tab, setTab]                     = useState("overview")
  const [patients, setPatients]           = useState([])
  const [doctors,  setDoctors]            = useState([])
  const [reports,  setReports]            = useState([])
  const [stats,    setStats]              = useState(null)
  const [allAppointments, setAllAppointments] = useState([])
  const [search, setSearch]               = useState("")
  const [selected, setSelected]           = useState(null)
  const [selectedTab, setSelectedTab]     = useState("overview")
  const [selectedReport, setSelectedReport] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [formError, setFormError]         = useState("")
  const [loading, setLoading]             = useState(false)

  const [showPatientForm, setShowPatientForm] = useState(false)
  const [editingPatient,  setEditingPatient]  = useState(null)
  const emptyPF = { name:"", age:"", gender:"Male", phone:"", email:"", condition:"", status:"Healthy" }
  const [patientForm, setPatientForm] = useState(emptyPF)

  const [showDoctorForm, setShowDoctorForm] = useState(false)
  const [editingDoctor,  setEditingDoctor]  = useState(null)
  const emptyDF = { name:"", spec:"", phone:"", email:"", status:"Active" }
  const [doctorForm, setDoctorForm] = useState(emptyDF)

  const [assigningDoctor, setAssigningDoctor] = useState(null)
  const [assignedIds,     setAssignedIds]     = useState(new Set())
  const [assignBusy,      setAssignBusy]      = useState(false)

  const [pendingDoctors,  setPendingDoctors]  = useState([])
  const [approvalBusy,    setApprovalBusy]    = useState(false)
  const [excelLoading,    setExcelLoading]    = useState(false)

  const [apptStatusFilter, setApptStatusFilter] = useState("all")

  useEffect(() => { loadData() }, [])

  async function loadData() {
    setLoading(true)
    try {
      const [statsData, patientsData, doctorsData, pendingData, allAppts] = await Promise.all([
        apiGetAdminStats().catch(() => null),
        apiGetAdminPatients().catch(() => []),
        apiGetAdminDoctors().catch(() => []),
        apiGetPendingDoctors().catch(() => []),
        apiGetAllAppointments().catch(() => []),
      ])
      setPendingDoctors(pendingData || [])
      setAllAppointments(allAppts || [])

      if (statsData) setStats(statsData)

      const enrichedPatients = (patientsData || []).map((p, i) => ({
        ...p,
        id: p.patient_id || p.email || `patient_${i}`,
        name: p.name || p.user?.name || "Unknown",
        email: p.email || p.user?.email || "",
        age: p.age || "N/A",
        gender: p.gender || "N/A",
        phone: p.phone || "—",
        condition: p.condition || "Patient",
        score: p.last_score || null,
        status: "Healthy",
        joined: p.created_at || "—",
        reportsCount: 0,
        patientReports: [],
      }))
      setPatients(enrichedPatients)

      const enrichedDoctors = (doctorsData || []).map((d, i) => ({
        ...d,
        id: d.doctor_id || d.email || `doctor_${i}`,
        name: d.name || d.user?.name || "Unknown",
        email: d.email || d.user?.email || "",
        spec: d.specialization || d.spec || "General Physician",
        status: "Active",
      }))
      setDoctors(enrichedDoctors)

    } catch (err) {
      console.error("Admin load error:", err)
    } finally {
      setLoading(false)
    }

  }

  function exportPatientsCSV() {
    const rows = [
      ["Name","Email","Age","Gender","Condition","Score","Status","Reports","Joined"],
      ...patients.map(p => [p.name, p.email, p.age, p.gender, p.condition, p.score ?? "—", p.status, p.reportsCount, p.joined])
    ]
    const csv = rows.map(r => r.map(c => `"${c}"`).join(",")).join("\n")
    const blob = new Blob([csv], { type:"text/csv" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = "patients_export.csv"
    a.click()
  }

  function exportReportsCSV() {
    const rows = [
      ["Patient","Email","File","Report Type","Score","Date"],
      ...reports.map(r => [r.patientName, r.patientEmail, r.fileName, r.reportType, r.healthScore, r.date])
    ]
    const csv = rows.map(r => r.map(c => `"${c ?? ""}"`).join(",")).join("\n")
    const blob = new Blob([csv], { type:"text/csv" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = "reports_export.csv"
    a.click()
  }

  const filteredPatients = patients.filter(p =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.condition?.toLowerCase().includes(search.toLowerCase()) ||
    p.email?.toLowerCase().includes(search.toLowerCase())
  )

  function openAddPatient() {
    setEditingPatient(null)
    setPatientForm(emptyPF)
    setFormError("")
    setShowPatientForm(true)
  }

  function openEditPatient(p) {
    setEditingPatient(p)
    setPatientForm({ name:p.name||"", age:p.age||"", gender:p.gender||"Male", phone:p.phone||"", email:p.email||"", condition:p.condition||"", status:p.status||"Healthy" })
    setFormError("")
    setShowPatientForm(true)
  }

  function doSavePatient() {
    if (!patientForm.name.trim()) { setFormError("Full name is required"); return }
    if (!patientForm.age) { setFormError("Age is required"); return }
    if (!patientForm.email.trim()) { setFormError("Email is required"); return }
    if (!patientForm.condition.trim()) { setFormError("Condition is required"); return }
    setFormError("")
    if (editingPatient) {
      setPatients(prev => prev.map(p => p.id === editingPatient.id ? { ...p, ...patientForm } : p))
      if (selected?.id === editingPatient.id) setSelected(prev => ({ ...prev, ...patientForm }))
    } else {
      const newRecord = { ...patientForm, id: patientForm.email, blood:"", role:"patient", reportsCount:0, score:null, joined:"—", patientReports:[] }
      setPatients(prev => [...prev, newRecord])
    }
    setShowPatientForm(false)
  }

  function removePatient(id) {
    setPatients(prev => prev.filter(x => x.id !== id))
    setConfirmDelete(null)
    setSelected(null)
  }

  function openAddDoctor() { setEditingDoctor(null); setDoctorForm(emptyDF); setFormError(""); setShowDoctorForm(true) }
  function openEditDoctor(d) { setEditingDoctor(d); setDoctorForm({ name:d.name||"", spec:d.spec||"", phone:d.phone||"", email:d.email||"", status:d.status||"Active" }); setFormError(""); setShowDoctorForm(true) }

  function doSaveDoctor() {
    if (!doctorForm.name.trim()) { setFormError("Name is required"); return }
    if (!doctorForm.spec.trim()) { setFormError("Specialization is required"); return }
    if (!doctorForm.email.trim()) { setFormError("Email is required"); return }
    setFormError("")
    if (editingDoctor) {
      setDoctors(prev => prev.map(d => d.id === editingDoctor.id ? { ...d, ...doctorForm } : d))
    } else {
      const newD = { ...doctorForm, id: doctorForm.email, role:"doctor", joinedDate: new Date().toLocaleDateString("en-IN", {day:"2-digit",month:"short",year:"numeric"}) }
      setDoctors(prev => [...prev, newD])
      saveDoctor(newD)
    }
    setShowDoctorForm(false)
  }

  function removeDoctor(id) {
    setDoctors(prev => prev.filter(x => x.id !== id))
    setConfirmDelete(null)
  }

  async function handleExportExcel() {
    setExcelLoading(true)
    try {
      await apiExportExcel()
    } catch (e) {
      console.error("Excel export failed", e)
    }
    setExcelLoading(false)
  }

  async function handleApproveDoctor(doctor) {
    setApprovalBusy(true)
    try {
      await apiApproveDoctor(doctor.doctor_id)
      setPendingDoctors(prev => prev.filter(d => d.doctor_id !== doctor.doctor_id))
      setDoctors(prev => [...prev, {
        ...doctor,
        id: doctor.doctor_id,
        name: doctor.name || "Unknown",
        email: doctor.email || "",
        spec: doctor.specialization || "General Physician",
        status: "Active",
      }])
    } catch (e) { console.error("Approve failed", e) }
    setApprovalBusy(false)
  }

  async function handleRejectDoctor(doctor) {
    setApprovalBusy(true)
    try {
      await apiRejectDoctor(doctor.doctor_id)
      setPendingDoctors(prev => prev.filter(d => d.doctor_id !== doctor.doctor_id))
    } catch (e) { console.error("Reject failed", e) }
    setApprovalBusy(false)
  }

  async function openAssignPanel(doctor) {
    setAssigningDoctor(doctor)
    setAssignBusy(true)
    try {
      const ids = await apiGetDoctorPatients(doctor.id)
      setAssignedIds(new Set(ids))
    } catch { setAssignedIds(new Set()) }
    setAssignBusy(false)
  }

  async function handleAssign(patient) {
    setAssignBusy(true)
    try {
      await apiAssignPatient(assigningDoctor.id, patient.id)
      setAssignedIds(prev => new Set([...prev, patient.id]))
    } catch (e) { console.error("Assign failed", e) }
    setAssignBusy(false)
  }

  async function handleUnassign(patient) {
    setAssignBusy(true)
    try {
      await apiUnassignPatient(assigningDoctor.id, patient.id)
      setAssignedIds(prev => { const s = new Set(prev); s.delete(patient.id); return s })
    } catch (e) { console.error("Unassign failed", e) }
    setAssignBusy(false)
  }

  const tabs = [
    { id:"overview",     icon:"📊", label:"Overview"     },
    { id:"patients",     icon:"👥", label:"Patients"     },
    { id:"doctors",      icon:"👨‍⚕️", label:"Doctors"     },
    { id:"approvals",    icon:"✅", label:"Approvals", badge: pendingDoctors.length },
    { id:"appointments", icon:"📅", label:"Appointments" },
    { id:"analytics",    icon:"📈", label:"Analytics"    },
  ]

  if (selected) {
    const patientDiagnoses = getDiagnoses().filter(d => d.patientEmail === selected.email)
    const patientReps = selected.patientReports || []

    function getBestMetric(names) {
      for (const rep of [...patientReps].reverse()) {
        for (const name of names) {
          const m = rep.metrics?.find(x => x.name.toLowerCase().includes(name.toLowerCase()))
          if (m && m.value !== "—") return { value:m.value, status:m.status }
        }
      }
      return { value:"—", status:"Normal" }
    }

    const vitals = [
      { l:"Blood Pressure", ...getBestMetric(["blood pressure","systolic","bp"]), unit:"mmHg"  },
      { l:"Blood Glucose",  ...getBestMetric(["glucose","sugar","fasting"]),       unit:"mg/dL" },
      { l:"Cholesterol",    ...getBestMetric(["cholesterol","total chol"]),        unit:"mg/dL" },
      { l:"Pulse Rate",     ...getBestMetric(["pulse","heart rate"]),              unit:"bpm"   },
    ]

    return (
      <div>
        <BackBtn onClick={() => { setSelected(null); setSelectedReport(null); setSelectedTab("overview") }} label="← Back to Patients" />
        <div className="bg-blue-50 border border-blue-100 rounded-2xl px-6 py-5 mb-5 flex items-center gap-5 flex-wrap">
          <div className="w-14 h-14 rounded-full bg-blue-200 flex items-center justify-center text-2xl font-bold text-blue-800 flex-shrink-0">
            {selected.name?.charAt(0)}
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-blue-900">{selected.name}</h1>
              <span className={`text-xs font-bold px-3 py-1 rounded-full ${statusStyle[selected.status]?.text} ${statusStyle[selected.status]?.bg}`}>
                {selected.status}
              </span>
            </div>
            <p className="text-slate-500 text-sm mt-1">
              {selected.age !== "N/A" ? `${selected.age} yrs` : "Age N/A"} · {selected.gender} · {selected.condition}
            </p>
            <p className="text-slate-400 text-xs mt-0.5">📧 {selected.email}{selected.phone !== "—" ? ` · 📞 ${selected.phone}` : ""}</p>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-xs text-slate-400 mb-1">Health Score</p>
            {selected.score
              ? <p className={`text-5xl font-bold ${selected.score >= 80 ? "text-green-600" : selected.score >= 60 ? "text-yellow-600" : "text-red-500"}`}>{selected.score}</p>
              : <p className="text-3xl font-bold text-slate-300">—</p>}
          </div>
        </div>

        <div className="flex gap-2 mb-5 flex-wrap">
          <button onClick={() => openEditPatient(selected)}
            className="bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-all">
            ✏️ Edit Patient
          </button>
          <button onClick={() => setConfirmDelete({ type:"patient", id:selected.id, name:selected.name })}
            className="bg-red-50 hover:bg-red-100 text-red-600 px-4 py-2 rounded-xl text-sm font-semibold transition-all">
            🗑 Remove Patient
          </button>
        </div>

        <div className="flex gap-2 mb-6 flex-wrap">
          {[
            { id:"overview", label:"📊 Overview" },
            { id:"info",     label:"👤 Info"     },
          ].map(t => (
            <button key={t.id} onClick={() => { setSelectedTab(t.id); setSelectedReport(null) }}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all
                ${selectedTab === t.id ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              {t.label}
            </button>
          ))}
        </div>

        {selectedTab === "overview" && (
          <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
            <div className="text-5xl mb-3">📋</div>
            <p className="text-slate-400 text-sm">Patient registered and stored in database.</p>
          </div>
        )}

        {selectedTab === "info" && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <h2 className="text-base font-semibold text-blue-900 mb-4">👤 Patient Information</h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                { l:"Full Name",   v: selected.name },
                { l:"Email",       v: selected.email },
                { l:"Age",         v: selected.age !== "N/A" ? `${selected.age} years` : "Not set" },
                { l:"Gender",      v: selected.gender !== "N/A" ? selected.gender : "Not set" },
                { l:"Phone",       v: selected.phone !== "—" ? selected.phone : "Not set" },
                { l:"Condition",   v: selected.condition },
                { l:"Status",      v: selected.status },
                { l:"Member Since",v: selected.joined || "—" },
              ].map(f => (
                <div key={f.l} className="bg-slate-50 rounded-xl p-3">
                  <p className="text-slate-400 text-xs mb-0.5">{f.l}</p>
                  <p className="font-semibold text-sm text-slate-700">{f.v}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {showPatientForm && (
          <Modal title="Edit Patient" onClose={() => setShowPatientForm(false)}>
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <InputField label="Full Name" required value={patientForm.name} onChange={e=>setPatientForm({...patientForm,name:e.target.value})} />
                <InputField label="Age" required type="number" value={patientForm.age} onChange={e=>setPatientForm({...patientForm,age:e.target.value})} />
                <SelectField label="Gender" value={patientForm.gender} onChange={e=>setPatientForm({...patientForm,gender:e.target.value})} options={["Male","Female","Other"]} />
                <SelectField label="Status" value={patientForm.status} onChange={e=>setPatientForm({...patientForm,status:e.target.value})} options={["Healthy","Moderate","Critical"]} />
              </div>
              <InputField label="Phone" value={patientForm.phone} onChange={e=>setPatientForm({...patientForm,phone:e.target.value})} placeholder="+91-XXXXXXXXXX" />
              <InputField label="Email" required type="email" value={patientForm.email} onChange={e=>setPatientForm({...patientForm,email:e.target.value})} />
              <InputField label="Condition" required value={patientForm.condition} onChange={e=>setPatientForm({...patientForm,condition:e.target.value})} placeholder="e.g. Hypertension" />
              {formError && <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-red-600 text-xs font-medium">⚠️ {formError}</div>}
              <div className="flex gap-3 mt-2">
                <button onClick={() => setShowPatientForm(false)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm">Cancel</button>
                <button onClick={doSavePatient} className="flex-1 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition-all">Save Changes</button>
              </div>
            </div>
          </Modal>
        )}

        {confirmDelete && (
          <ConfirmModal
            message={`Remove ${confirmDelete.name} permanently?`}
            onConfirm={() => removePatient(confirmDelete.id)}
            onCancel={() => setConfirmDelete(null)}
          />
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-4xl font-bold text-blue-900">Admin Portal</h1>
        <div className="flex items-center gap-2">
          <button onClick={handleExportExcel} disabled={excelLoading}
            className="text-xs text-emerald-600 hover:text-emerald-800 disabled:opacity-50 font-semibold px-3 py-1.5 rounded-lg hover:bg-emerald-50 transition-all border border-emerald-200">
            {excelLoading ? "Generating..." : "📊 Export to Excel"}
          </button>
          <button onClick={exportPatientsCSV}
            className="text-xs text-green-600 hover:text-green-800 font-semibold px-3 py-1.5 rounded-lg hover:bg-green-50 transition-all border border-green-200">
            ⬇️ Export Patients CSV
          </button>
          <button onClick={exportReportsCSV}
            className="text-xs text-blue-600 hover:text-blue-800 font-semibold px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-all border border-blue-200">
            ⬇️ Export Reports CSV
          </button>
          <button onClick={loadData}
            className="text-xs text-slate-600 hover:text-slate-800 font-semibold px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-all">
            🔄 Refresh
          </button>
        </div>
      </div>
      <p className="text-slate-400 text-sm mb-6">Manage the AI Health platform</p>

      {loading && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 mb-4 text-blue-600 text-sm">
          Loading data from server...
        </div>
      )}

      <div className="flex gap-2 bg-white rounded-2xl p-2 shadow-sm border border-slate-100 w-fit flex-wrap mb-6">
        {tabs.map(t => (
          <button key={t.id} onClick={() => { setTab(t.id); setSearch("") }}
            className={`relative px-4 py-2 rounded-xl text-sm font-semibold transition-all ${tab===t.id?"bg-blue-700 text-white":"text-slate-500 hover:bg-slate-100"}`}>
            {t.icon} {t.label}
            {t.badge > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-bold">
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab==="overview" && (
        <>
          <div className="grid grid-cols-4 gap-4 mb-5">
            {[
              { l:"Total Patients", v: stats?.total_patients ?? patients.length,                   c:"text-blue-900",  icon:"👥", goto:"patients"     },
              { l:"Total Doctors",  v: stats?.total_doctors  ?? doctors.length,                    c:"text-blue-900",  icon:"👨‍⚕️", goto:"doctors"     },
              { l:"Total Reports",  v: stats?.total_reports  ?? 0,                                 c:"text-green-600", icon:"📄", goto:"overview"     },
              { l:"Appointments",   v: allAppointments.length,                                     c:"text-blue-600",  icon:"📅", goto:"appointments" },
            ].map(s => (
              <div key={s.l} onClick={() => setTab(s.goto)}
                className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all">
                <div className="text-3xl mb-2">{s.icon}</div>
                <p className="text-slate-400 text-xs">{s.l}</p>
                <p className={`text-4xl font-bold mt-1 ${s.c}`}>{s.v}</p>
              </div>
            ))}
          </div>
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
            <h2 className="text-base font-semibold text-blue-900 mb-4">Platform Summary</h2>
            <div className="grid grid-cols-2 gap-4">
              {[
                { l:"Registered Patients", v: stats?.total_patients ?? patients.length },
                { l:"Registered Doctors",  v: stats?.total_doctors  ?? doctors.length  },
                { l:"Total Reports",       v: stats?.total_reports  ?? 0               },
                { l:"Pending Appointments", v: allAppointments.filter(a => a.status === "pending").length },
              ].map(s => (
                <div key={s.l} className="bg-slate-50 rounded-xl p-4 flex items-center justify-between">
                  <span className="text-sm text-slate-600">{s.l}</span>
                  <span className="text-xl font-bold text-blue-900">{s.v}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab==="patients" && (
        <>
          <BackBtn onClick={() => setTab("overview")} />
          <div className="flex items-center gap-3 mb-5 flex-wrap">
            <input type="text" placeholder="Search by name, email or condition..."
              value={search} onChange={e => setSearch(e.target.value)}
              className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 min-w-[200px]" />
            <button onClick={openAddPatient} className="bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">+ Add Patient</button>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-500">Total: <strong>{filteredPatients.length}</strong></div>
          </div>
          {patients.length === 0 ? (
            <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
              <div className="text-6xl mb-4">👥</div>
              <h2 className="text-xl font-bold text-blue-900">No Patients Yet</h2>
              <p className="text-slate-400 text-sm mt-2">Patients appear after registering on the platform.</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-blue-50 text-blue-900">
                    {["Patient","Age","Gender","Condition","Actions"].map(h => (
                      <th key={h} className={`p-4 font-semibold ${["Actions"].includes(h)?"text-center":"text-left"}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredPatients.map((p, i) => (
                    <tr key={p.id} className={`${i%2===0?"bg-white":"bg-slate-50"} hover:bg-blue-50/30 transition-colors`}>
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center font-bold text-blue-800 text-sm flex-shrink-0">{p.name?.charAt(0)}</div>
                          <div>
                            <button onClick={() => { setSelected(p); setSelectedTab("overview"); setSelectedReport(null) }} className="font-semibold text-blue-700 hover:underline text-left">{p.name}</button>
                            <p className="text-xs text-slate-400">{p.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-slate-600">{p.age}</td>
                      <td className="p-4 text-slate-600">{p.gender}</td>
                      <td className="p-4 text-slate-600">{p.condition}</td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => { setSelected(p); setSelectedTab("overview"); setSelectedReport(null) }}
                            className="text-xs bg-blue-700 hover:bg-blue-800 text-white font-semibold px-3 py-1.5 rounded-lg transition-all">
                            View →
                          </button>
                          <AdminRecordBtn patientId={p.patient_id} />
                          <button onClick={() => openEditPatient(p)} className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-600 font-semibold px-3 py-1.5 rounded-lg transition-all">✏️</button>
                          <button onClick={() => setConfirmDelete({type:"patient",id:p.id,name:p.name})} className="text-xs bg-red-50 hover:bg-red-100 text-red-500 font-semibold px-3 py-1.5 rounded-lg transition-all">🗑</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredPatients.length === 0 && search && <div className="text-center py-8 text-slate-400 text-sm">No patients match your search.</div>}
            </div>
          )}
          {showPatientForm && (
            <Modal title={editingPatient ? "Edit Patient" : "Add New Patient"} onClose={() => setShowPatientForm(false)}>
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <InputField label="Full Name" required value={patientForm.name} onChange={e=>setPatientForm({...patientForm,name:e.target.value})} placeholder="e.g. Ravi Kumar" />
                  <InputField label="Age" required type="number" value={patientForm.age} onChange={e=>setPatientForm({...patientForm,age:e.target.value})} placeholder="35" />
                  <SelectField label="Gender" value={patientForm.gender} onChange={e=>setPatientForm({...patientForm,gender:e.target.value})} options={["Male","Female","Other"]} />
                  <SelectField label="Status" value={patientForm.status} onChange={e=>setPatientForm({...patientForm,status:e.target.value})} options={["Healthy","Moderate","Critical"]} />
                </div>
                <InputField label="Phone" value={patientForm.phone} onChange={e=>setPatientForm({...patientForm,phone:e.target.value})} placeholder="+91-XXXXXXXXXX" />
                <InputField label="Email" required type="email" value={patientForm.email} onChange={e=>setPatientForm({...patientForm,email:e.target.value})} placeholder="patient@email.com" />
                <InputField label="Condition" required value={patientForm.condition} onChange={e=>setPatientForm({...patientForm,condition:e.target.value})} placeholder="e.g. Hypertension" />
                {formError && <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-red-600 text-xs font-medium">⚠️ {formError}</div>}
                <div className="flex gap-3 mt-2">
                  <button onClick={() => setShowPatientForm(false)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm">Cancel</button>
                  <button onClick={doSavePatient} className="flex-1 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm">{editingPatient ? "Save Changes" : "Add Patient"}</button>
                </div>
              </div>
            </Modal>
          )}
          {confirmDelete && (
            <ConfirmModal
              message={`Remove ${confirmDelete.name} permanently?`}
              onConfirm={() => removePatient(confirmDelete.id)}
              onCancel={() => setConfirmDelete(null)}
            />
          )}
        </>
      )}

      {tab==="doctors" && (
        <>
          <BackBtn onClick={() => setTab("overview")} />
          <div className="flex items-center gap-3 mb-5">
            <h2 className="text-lg font-semibold text-blue-900 flex-1">Doctor Management <span className="text-slate-400 text-sm font-normal">({doctors.length} registered)</span></h2>
            <button onClick={openAddDoctor} className="bg-blue-700 hover:bg-blue-800 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all">+ Add Doctor</button>
          </div>
          {doctors.length === 0 ? (
            <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
              <div className="text-6xl mb-4">👨‍⚕️</div>
              <h2 className="text-xl font-bold text-blue-900">No Doctors Yet</h2>
              <p className="text-slate-400 text-sm mt-2">Doctors appear after registering on the platform.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {doctors.map(d => (
                <div key={d.id} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 flex items-center gap-5 flex-wrap">
                  <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center text-2xl font-bold text-green-800 flex-shrink-0">
                    {d.name?.charAt(0) || "D"}
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-slate-800 text-base">{d.name}</p>
                    <p className="text-slate-500 text-sm">{d.spec}</p>
                    <p className="text-slate-400 text-xs mt-0.5">{d.email && `📧 ${d.email}`}{d.phone && ` · 📞 ${d.phone}`}</p>
                  </div>
                  <span className={`text-xs font-bold px-3 py-1.5 rounded-full ${statusStyle[d.status]?.text} ${statusStyle[d.status]?.bg}`}>{d.status}</span>
                  <div className="flex gap-2">
                    <button onClick={() => openAssignPanel(d)} className="text-xs bg-green-50 hover:bg-green-100 text-green-700 font-semibold px-3 py-1.5 rounded-lg transition-all">👥 Patients</button>
                    <button onClick={() => openEditDoctor(d)} className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-600 font-semibold px-3 py-1.5 rounded-lg transition-all">✏️ Edit</button>
                    <button onClick={() => setConfirmDelete({type:"doctor",id:d.id,name:d.name})} className="text-xs bg-red-50 hover:bg-red-100 text-red-500 font-semibold px-3 py-1.5 rounded-lg transition-all">🗑 Remove</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {showDoctorForm && (
            <Modal title={editingDoctor ? "Edit Doctor" : "Add New Doctor"} onClose={() => setShowDoctorForm(false)}>
              <div className="flex flex-col gap-3">
                <InputField label="Full Name (include Dr.)" required value={doctorForm.name} onChange={e=>setDoctorForm({...doctorForm,name:e.target.value})} placeholder="Dr. Firstname Lastname" />
                <InputField label="Specialization" required value={doctorForm.spec} onChange={e=>setDoctorForm({...doctorForm,spec:e.target.value})} placeholder="e.g. Cardiologist" />
                <InputField label="Phone" value={doctorForm.phone} onChange={e=>setDoctorForm({...doctorForm,phone:e.target.value})} placeholder="+91-XXXXXXXXXX" />
                <InputField label="Email" required type="email" value={doctorForm.email} onChange={e=>setDoctorForm({...doctorForm,email:e.target.value})} placeholder="doctor@hospital.com" />
                <SelectField label="Status" value={doctorForm.status} onChange={e=>setDoctorForm({...doctorForm,status:e.target.value})} options={["Active","Inactive","On Leave"]} />
                {formError && <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-red-600 text-xs font-medium">⚠️ {formError}</div>}
                <div className="flex gap-3 mt-2">
                  <button onClick={() => setShowDoctorForm(false)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-semibold text-sm">Cancel</button>
                  <button onClick={doSaveDoctor} className="flex-1 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm">{editingDoctor ? "Save Changes" : "Add Doctor"}</button>
                </div>
              </div>
            </Modal>
          )}
          {confirmDelete && (
            <ConfirmModal
              message={`Remove ${confirmDelete.name} permanently?`}
              onConfirm={() => removeDoctor(confirmDelete.id)}
              onCancel={() => setConfirmDelete(null)}
            />
          )}
          {assigningDoctor && (
            <Modal title={`Assign Patients — ${assigningDoctor.name}`} onClose={() => setAssigningDoctor(null)}>
              {assignBusy && patients.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-4">Loading...</p>
              ) : patients.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-4">No patients registered yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-slate-400 mb-2">
                    {assignedIds.size} patient{assignedIds.size !== 1 ? "s" : ""} currently assigned
                  </p>
                  <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto pr-1">
                    {patients.map(p => {
                      const isAssigned = assignedIds.has(p.id)
                      return (
                        <div key={p.id} className={`flex items-center justify-between px-4 py-3 rounded-xl transition-colors
                          ${isAssigned ? "bg-green-50 border border-green-100" : "bg-slate-50"}`}>
                          <div>
                            <p className="font-semibold text-sm text-slate-700">{p.name}</p>
                            <p className="text-xs text-slate-400">{p.email}</p>
                          </div>
                          <button
                            onClick={() => isAssigned ? handleUnassign(p) : handleAssign(p)}
                            disabled={assignBusy}
                            className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-all disabled:opacity-50
                              ${isAssigned
                                ? "bg-red-50 hover:bg-red-100 text-red-600"
                                : "bg-blue-700 hover:bg-blue-800 text-white"
                              }`}>
                            {isAssigned ? "✕ Unassign" : "+ Assign"}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </Modal>
          )}
        </>
      )}

      {tab==="approvals" && (
        <>
          <BackBtn onClick={() => setTab("overview")} />
          <div className="flex items-center gap-3 mb-5">
            <h2 className="text-lg font-semibold text-blue-900 flex-1">
              Doctor Approvals
              <span className="text-slate-400 text-sm font-normal ml-2">({pendingDoctors.length} pending)</span>
            </h2>
            <button onClick={loadData} className="text-xs text-slate-600 hover:text-slate-800 font-semibold px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-all">
              🔄 Refresh
            </button>
          </div>
          {pendingDoctors.length === 0 ? (
            <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
              <div className="text-6xl mb-4">✅</div>
              <h2 className="text-xl font-bold text-blue-900">No Pending Approvals</h2>
              <p className="text-slate-400 text-sm mt-2">All doctor registrations have been reviewed.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {pendingDoctors.map(d => (
                <div key={d.doctor_id} className="bg-white rounded-2xl shadow-sm border border-yellow-100 p-5 flex items-center gap-5 flex-wrap">
                  <div className="w-14 h-14 rounded-full bg-yellow-100 flex items-center justify-center text-2xl font-bold text-yellow-800 flex-shrink-0">
                    {d.name?.charAt(0) || "D"}
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-slate-800 text-base">{d.name || "Unknown"}</p>
                    <p className="text-slate-500 text-sm">{d.specialization || "No specialization listed"}</p>
                    <p className="text-slate-400 text-xs mt-0.5">{d.email && `📧 ${d.email}`}</p>
                  </div>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-full text-yellow-600 bg-yellow-50">Pending Review</span>
                  <div className="flex gap-2 flex-shrink-0">
                    <button
                      onClick={() => handleApproveDoctor(d)}
                      disabled={approvalBusy}
                      className="text-xs bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-semibold px-4 py-1.5 rounded-lg transition-all">
                      ✓ Approve
                    </button>
                    <button
                      onClick={() => handleRejectDoctor(d)}
                      disabled={approvalBusy}
                      className="text-xs bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-600 font-semibold px-4 py-1.5 rounded-lg transition-all">
                      ✕ Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab==="appointments" && (() => {
        const STATUS_FILTERS = ["all", "pending", "approved", "rejected"]
        const STATUS_BADGE = {
          pending:   { label: "⏳ Pending",  text: "text-yellow-700", bg: "bg-yellow-50",  border: "border-yellow-200" },
          approved:  { label: "✅ Approved", text: "text-green-700",  bg: "bg-green-50",   border: "border-green-200"  },
          rejected:  { label: "❌ Rejected", text: "text-red-700",    bg: "bg-red-50",     border: "border-red-200"    },
          cancelled: { label: "🚫 Cancelled",text: "text-slate-600",  bg: "bg-slate-50",   border: "border-slate-200"  },
        }
        const filtered = apptStatusFilter === "all"
          ? allAppointments
          : allAppointments.filter(a => a.status === apptStatusFilter)
        return (
          <>
            <BackBtn onClick={() => setTab("overview")} />
            <div className="flex items-center gap-3 mb-5 flex-wrap">
              <h2 className="text-lg font-semibold text-blue-900 flex-1">
                All Appointments
                <span className="text-slate-400 text-sm font-normal ml-2">({allAppointments.length} total)</span>
              </h2>
              <AdminSchedulePDFBar doctors={doctors} onDownload={apiDownloadAdminSchedulePDF} />
              <button onClick={loadData}
                className="text-xs text-slate-600 hover:text-slate-800 font-semibold px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-all">
                🔄 Refresh
              </button>
            </div>

            {/* Status filter */}
            <div className="flex gap-2 mb-5 flex-wrap">
              {STATUS_FILTERS.map(f => (
                <button key={f} onClick={() => setApptStatusFilter(f)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all capitalize
                    ${apptStatusFilter === f ? "bg-blue-700 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                  {f === "all" ? `All (${allAppointments.length})` : `${f.charAt(0).toUpperCase() + f.slice(1)} (${allAppointments.filter(a => a.status === f).length})`}
                </button>
              ))}
            </div>

            {allAppointments.length === 0 ? (
              <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                <div className="text-6xl mb-4">📅</div>
                <h2 className="text-xl font-bold text-blue-900">No Appointments Yet</h2>
                <p className="text-slate-400 text-sm mt-2">Appointments will appear here once patients start booking.</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-slate-100">
                <p className="text-slate-400 text-sm">No {apptStatusFilter} appointments.</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-blue-50 text-blue-900">
                      {["Patient", "Doctor", "Specialization", "Date", "Time", "Status", "Reason"].map(h => (
                        <th key={h} className="p-3 font-semibold text-left text-xs">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((appt, i) => {
                      const badge = STATUS_BADGE[appt.status] || STATUS_BADGE.cancelled
                      const displayDate = appt.confirmed_date || appt.preferred_date
                      const displayTime = appt.confirmed_time || appt.preferred_time
                      return (
                        <tr key={appt.id} className={`${i % 2 === 0 ? "bg-white" : "bg-slate-50"} hover:bg-blue-50/30 transition-colors`}>
                          <td className="p-3">
                            <p className="font-semibold text-slate-700">{appt.patient_name || `#${appt.patient_id}`}</p>
                          </td>
                          <td className="p-3 text-slate-600">{appt.doctor_name || <span className="text-slate-300 text-xs">Unassigned</span>}</td>
                          <td className="p-3 text-slate-500 text-xs">{appt.doctor_specialization || "—"}</td>
                          <td className="p-3 text-slate-600 text-xs whitespace-nowrap">{displayDate}</td>
                          <td className="p-3 text-slate-600 text-xs whitespace-nowrap">{displayTime}</td>
                          <td className="p-3">
                            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${badge.text} ${badge.bg} ${badge.border}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="p-3 text-slate-500 text-xs max-w-[200px]">
                            <span className="line-clamp-2">{appt.reason}</span>
                            {appt.rejection_reason && (
                              <span className="block text-red-400 mt-0.5">Reason: {appt.rejection_reason}</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )
      })()}

      {tab==="analytics" && (
        <>
          <BackBtn onClick={() => setTab("overview")} />
          <div className="grid grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h2 className="text-base font-semibold text-blue-900 mb-4">Patient Health Breakdown</h2>
              {patients.length === 0
                ? <p className="text-slate-400 text-sm text-center py-6">No patients yet.</p>
                : [{l:"Healthy",v:patients.filter(p=>p.status==="Healthy").length,c:"text-green-600",bg:"bg-green-50"},{l:"Moderate",v:patients.filter(p=>p.status==="Moderate").length,c:"text-yellow-600",bg:"bg-yellow-50"},{l:"Critical",v:patients.filter(p=>p.status==="Critical").length,c:"text-red-500",bg:"bg-red-50"}].map(s => (
                  <div key={s.l} className={`${s.bg} rounded-xl p-4 mb-3 flex items-center justify-between`}>
                    <div>
                      <p className={`font-semibold text-sm ${s.c}`}>{s.l}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{patients.length > 0 ? ((s.v/patients.length)*100).toFixed(0) : 0}% of patients</p>
                    </div>
                    <span className={`text-2xl font-bold ${s.c}`}>{s.v}</span>
                  </div>
                ))
              }
            </div>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h2 className="text-base font-semibold text-blue-900 mb-4">Appointment Overview</h2>
              {allAppointments.length === 0
                ? <p className="text-slate-400 text-sm text-center py-6">No appointments yet.</p>
                : [
                    {l:"Approved", v:allAppointments.filter(a=>a.status==="approved").length, c:"text-green-600",  bg:"bg-green-50" },
                    {l:"Pending",  v:allAppointments.filter(a=>a.status==="pending").length,  c:"text-yellow-600", bg:"bg-yellow-50"},
                    {l:"Rejected", v:allAppointments.filter(a=>a.status==="rejected").length, c:"text-red-500",    bg:"bg-red-50"   },
                  ].map(s => (
                    <div key={s.l} className={`${s.bg} rounded-xl p-4 mb-3 flex items-center justify-between`}>
                      <p className={`font-semibold text-sm ${s.c}`}>{s.l}</p>
                      <span className={`text-2xl font-bold ${s.c}`}>{s.v}</span>
                    </div>
                  ))
              }
            </div>
          </div>
        </>
      )}
    </div>
  )
}

