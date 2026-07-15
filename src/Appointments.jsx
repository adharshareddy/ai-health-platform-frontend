import { useState, useEffect } from "react"
import {
  apiGetMyAppointments,
  apiGetAvailableDoctors,
  apiGetAvailableSlots,
  apiBookAppointment,
  apiAcceptReschedule,
  apiDeclineReschedule,
} from "./services/api"

// ── Helpers ──────────────────────────────────────────────────────────────────

const DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function getNext7Days() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    return d
  })
}

function toISODate(d) {
  // local YYYY-MM-DD without UTC shift
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function getInitials(name) {
  return (name || "")
    .split(" ")
    .map(n => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

// ── Existing sub-components (unchanged) ──────────────────────────────────────

function StatusBadge({ status }) {
  const styles = {
    pending:     "bg-yellow-50 text-yellow-700 border-yellow-200",
    approved:    "bg-green-50 text-green-700 border-green-200",
    rejected:    "bg-red-50 text-red-700 border-red-200",
    rescheduled: "bg-blue-50 text-blue-700 border-blue-200",
    cancelled:   "bg-slate-100 text-slate-500 border-slate-200",
  }
  const labels = {
    pending:     "⏳ Pending",
    approved:    "✅ Approved",
    rejected:    "❌ Rejected",
    rescheduled: "🔄 Reschedule Proposed",
    cancelled:   "✕ Cancelled",
  }
  return (
    <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${styles[status] || styles.pending}`}>
      {labels[status] || status}
    </span>
  )
}

function ApptCard({ appt, onAccept, onDecline, actionBusy }) {
  const requestedOn = appt.created_at
    ? new Date(appt.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : ""

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-center gap-3">
          <span className="text-xl">📅</span>
          <div>
            <p className="font-semibold text-slate-800 text-sm">
              Preferred: {appt.preferred_date} at {appt.preferred_time}
            </p>
            {requestedOn && (
              <p className="text-xs text-slate-400">Requested on {requestedOn}</p>
            )}
          </div>
        </div>
        <StatusBadge status={appt.status} />
      </div>

      <div className="bg-slate-50 rounded-xl px-4 py-3 mb-3">
        <p className="text-xs font-semibold text-slate-400 mb-0.5">Reason</p>
        <p className="text-sm text-slate-700">{appt.reason}</p>
      </div>

      {appt.status === "pending" && (
        <div className="bg-yellow-50 border border-yellow-100 rounded-xl px-4 py-3 text-sm text-yellow-700">
          ⏳ Awaiting doctor review. You will be notified once confirmed.
        </div>
      )}

      {appt.status === "approved" && (
        <div className="bg-green-50 border border-green-100 rounded-xl px-4 py-3">
          <p className="text-xs font-semibold text-green-600 mb-2">✅ Appointment Confirmed</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <div>
              <span className="text-xs text-green-500 block">Date</span>
              <span className="font-semibold text-green-800">{appt.confirmed_date}</span>
            </div>
            <div>
              <span className="text-xs text-green-500 block">Time</span>
              <span className="font-semibold text-green-800">{appt.confirmed_time}</span>
            </div>
            {appt.doctor_name && (
              <div className="col-span-2 mt-1">
                <span className="text-xs text-green-500 block">Doctor</span>
                <span className="font-semibold text-green-800">
                  {appt.doctor_name}
                  {appt.doctor_specialization && (
                    <span className="font-normal text-green-600 ml-1">— {appt.doctor_specialization}</span>
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {appt.status === "rejected" && (
        <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
          <p className="text-xs font-semibold text-red-600 mb-1">❌ Appointment Rejected</p>
          {appt.rejection_reason ? (
            <p className="text-sm text-red-700">{appt.rejection_reason}</p>
          ) : (
            <p className="text-sm text-red-400 italic">No reason provided.</p>
          )}
        </div>
      )}

      {appt.status === "rescheduled" && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-4">
          <p className="text-xs font-semibold text-blue-700 mb-3">🔄 Your Doctor Has Proposed a New Time</p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className="bg-white rounded-xl px-3 py-2.5">
              <span className="text-xs text-blue-500 block mb-0.5">Proposed Date</span>
              <span className="font-semibold text-blue-800 text-sm">{appt.proposed_date}</span>
            </div>
            <div className="bg-white rounded-xl px-3 py-2.5">
              <span className="text-xs text-blue-500 block mb-0.5">Proposed Time</span>
              <span className="font-semibold text-blue-800 text-sm">{appt.proposed_time}</span>
            </div>
          </div>
          {appt.reschedule_reason && (
            <div className="bg-white rounded-xl px-3 py-2.5 mb-3">
              <span className="text-xs text-blue-500 block mb-0.5">Reason from Doctor</span>
              <span className="text-sm text-slate-700">{appt.reschedule_reason}</span>
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={() => onAccept && onAccept(appt.id)}
              disabled={actionBusy}
              className="bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all">
              {actionBusy ? "..." : "✅ Accept"}
            </button>
            <button onClick={() => onDecline && onDecline(appt.id)}
              disabled={actionBusy}
              className="bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-600 border border-red-200 px-4 py-2 rounded-xl text-xs font-semibold transition-all">
              {actionBusy ? "..." : "✕ Decline"}
            </button>
          </div>
        </div>
      )}

      {appt.status === "cancelled" && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <p className="text-xs font-semibold text-slate-500 mb-1">✕ Appointment Cancelled</p>
          {appt.cancellation_reason ? (
            <p className="text-sm text-slate-600">{appt.cancellation_reason}</p>
          ) : (
            <p className="text-sm text-slate-400 italic">No reason provided.</p>
          )}
        </div>
      )}
    </div>
  )
}

// ── Doctor card ───────────────────────────────────────────────────────────────

function DoctorCard({ doc, onSelect }) {
  return (
    <button
      onClick={() => onSelect(doc)}
      className="bg-white rounded-2xl p-5 text-left shadow-sm border border-slate-100 hover:border-blue-300 hover:shadow-md transition-all w-full"
    >
      <div className="flex items-center gap-4 mb-4">
        <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
          <span className="text-blue-700 font-bold text-sm">{getInitials(doc.name)}</span>
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-slate-800 text-sm leading-tight">{doc.name}</p>
          <p className="text-xs text-slate-400 mt-0.5">{doc.specialization || "General Medicine"}</p>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 border border-green-100 px-2 py-0.5 rounded-full">
          ✓ Verified Doctor
        </span>
        <span className="text-xs font-semibold text-blue-600">Book →</span>
      </div>
    </button>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export default function Appointments() {
  // ── Tab state
  const [tab, setTab] = useState("book")

  // ── My Appointments state (unchanged)
  const [appointments, setAppointments] = useState([])
  const [loading, setLoading]           = useState(false)

  // ── Booking flow state
  const [bookStep, setBookStep]         = useState("doctors") // "doctors" | "slots"
  const [doctors, setDoctors]           = useState([])
  const [doctorsLoading, setDoctorsLoading] = useState(false)
  const [selectedDoctor, setSelectedDoctor] = useState(null)
  const [selectedDate, setSelectedDate]     = useState(null)
  const [slots, setSlots]               = useState([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [reason, setReason]             = useState("")
  const [booking, setBooking]           = useState(false)
  const [bookError, setBookError]       = useState("")
  const [bookSuccess, setBookSuccess]   = useState(false)

  const days = getNext7Days()

  // ── Effects

  useEffect(() => {
    if (tab === "my")   loadAppointments()
    if (tab === "book") loadDoctors()
  }, [tab])

  useEffect(() => {
    if (selectedDoctor && selectedDate) {
      loadSlots(selectedDoctor.doctor_id, toISODate(selectedDate))
    }
  }, [selectedDoctor, selectedDate])

  // ── Data loaders

  async function loadAppointments() {
    setLoading(true)
    try {
      const appts = await apiGetMyAppointments()
      setAppointments(appts || [])
    } catch {
      setAppointments([])
    }
    setLoading(false)
  }

  async function loadDoctors() {
    setDoctorsLoading(true)
    try {
      const data = await apiGetAvailableDoctors()
      setDoctors(data || [])
    } catch {
      setDoctors([])
    }
    setDoctorsLoading(false)
  }

  async function loadSlots(doctorId, dateStr) {
    setSlotsLoading(true)
    setSlots([])
    try {
      const data = await apiGetAvailableSlots(doctorId, dateStr)
      setSlots(data || [])
    } catch {
      setSlots([])
    }
    setSlotsLoading(false)
  }

  // ── Booking handlers

  function pickDoctor(doc) {
    setSelectedDoctor(doc)
    setSelectedDate(new Date())
    setSelectedSlot(null)
    setReason("")
    setBookError("")
    setBookSuccess(false)
    setBookStep("slots")
  }

  function goBack() {
    setBookStep("doctors")
    setSelectedDoctor(null)
    setSelectedDate(null)
    setSlots([])
    setSelectedSlot(null)
    setReason("")
    setBookError("")
    setBookSuccess(false)
  }

  async function handleBook() {
    if (!selectedSlot) return
    if (!reason.trim()) { setBookError("Please describe your reason for the visit."); return }
    setBooking(true)
    setBookError("")
    try {
      await apiBookAppointment(
        selectedDoctor.doctor_id,
        toISODate(selectedDate),
        selectedSlot,
        reason.trim()
      )
      setBookSuccess(true)
      setSelectedSlot(null)
      setReason("")
      setTimeout(goBack, 3500)
    } catch (err) {
      const msg = err.response?.data?.detail
      setBookError(typeof msg === "string" ? msg : "Booking failed. Please try again.")
    }
    setBooking(false)
  }

  // ── Reschedule action state
  const [rescheduleActionBusy, setRescheduleActionBusy] = useState(false)
  const [apptToast, setApptToast] = useState("")

  function showApptToast(msg) {
    setApptToast(msg)
    setTimeout(() => setApptToast(""), 3500)
  }

  async function handleAcceptReschedule(id) {
    setRescheduleActionBusy(true)
    try {
      const updated = await apiAcceptReschedule(id)
      setAppointments(prev => prev.map(a => a.id === id ? updated : a))
      showApptToast("✅ Reschedule accepted — appointment confirmed at the new time.")
    } catch { showApptToast("⚠️ Failed to accept. Please try again.") }
    setRescheduleActionBusy(false)
  }

  async function handleDeclineReschedule(id) {
    setRescheduleActionBusy(true)
    try {
      const updated = await apiDeclineReschedule(id)
      setAppointments(prev => prev.map(a => a.id === id ? updated : a))
      showApptToast("✅ Reschedule declined — appointment cancelled.")
    } catch { showApptToast("⚠️ Failed to decline. Please try again.") }
    setRescheduleActionBusy(false)
  }

  // ── My Appointments helpers
  const approved    = appointments.filter(a => a.status === "approved")
  const pending     = appointments.filter(a => a.status === "pending")
  const rejected    = appointments.filter(a => a.status === "rejected")
  const rescheduled = appointments.filter(a => a.status === "rescheduled")
  const cancelled   = appointments.filter(a => a.status === "cancelled")

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-blue-900">Appointments</h1>
        <p className="text-slate-400 mt-1 text-sm">Book appointments and track their status</p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-2 mb-6">
        {[
          { id: "book", label: "📅 Book Appointment" },
          { id: "my",   label: `🗂️ My Appointments${appointments.length ? ` (${appointments.length})` : ""}` },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all
              ${tab === t.id ? "bg-blue-700 text-white shadow-sm" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Book Appointment tab ── */}
      {tab === "book" && (
        <div>
          {/* Step A — Doctor selection */}
          {bookStep === "doctors" && (
            <div>
              <div className="mb-6">
                <h2 className="text-base font-semibold text-blue-900">Select a Doctor</h2>
                <p className="text-xs text-slate-400 mt-0.5">Choose a specialist to view available slots</p>
              </div>

              {doctorsLoading ? (
                <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                  <p className="text-slate-400 text-sm">Loading doctors...</p>
                </div>
              ) : doctors.length === 0 ? (
                <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
                  <div className="text-5xl mb-3">🩺</div>
                  <p className="text-slate-500 font-semibold">No approved doctors available right now.</p>
                  <p className="text-slate-400 text-sm mt-1">Check back soon.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
                  {doctors.map(doc => (
                    <DoctorCard key={doc.doctor_id} doc={doc} onSelect={pickDoctor} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Step B — Date + slot selection */}
          {bookStep === "slots" && selectedDoctor && (
            <div className="max-w-xl">
              {/* Back + doctor header */}
              <div className="flex items-center gap-4 mb-6">
                <button onClick={goBack}
                  className="text-blue-600 hover:text-blue-800 text-sm font-semibold flex items-center gap-1 transition-colors">
                  ← Back
                </button>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                    <span className="text-blue-700 font-bold text-xs">{getInitials(selectedDoctor.name)}</span>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 text-sm leading-tight">{selectedDoctor.name}</p>
                    <p className="text-xs text-slate-400">{selectedDoctor.specialization || "General Medicine"}</p>
                  </div>
                </div>
              </div>

              {bookSuccess && (
                <div className="bg-green-50 border border-green-100 rounded-2xl px-5 py-4 mb-6 text-green-700 text-sm font-medium">
                  ✅ Request sent to Dr. {selectedDoctor.name} — you'll be notified once approved.
                </div>
              )}

              <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 flex flex-col gap-6">
                {/* 7-day date picker */}
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-3">Select Date</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {days.map((d, i) => {
                      const isSelected = selectedDate && toISODate(d) === toISODate(selectedDate)
                      return (
                        <button key={i}
                          onClick={() => { setSelectedDate(d); setSelectedSlot(null) }}
                          className={`flex flex-col items-center px-3 py-2.5 rounded-xl min-w-[52px] transition-all
                            ${isSelected
                              ? "bg-blue-700 text-white shadow-sm"
                              : "bg-slate-50 border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50"
                            }`}>
                          <span className="text-xs font-medium">{DAY_ABBR[d.getDay()]}</span>
                          <span className="font-bold text-base leading-tight mt-0.5">{d.getDate()}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Time slots */}
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-3">Select Time</p>
                  {slotsLoading ? (
                    <p className="text-slate-400 text-sm py-4 text-center">Loading available slots...</p>
                  ) : slots.length === 0 ? (
                    <div className="bg-slate-50 rounded-xl py-6 text-center">
                      <p className="text-slate-400 text-sm">No slots available for this day.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2">
                      {slots.map(s => {
                        const isBooked   = s.status === "booked"
                        const isSelected = selectedSlot === s.time
                        return (
                          <button key={s.time}
                            disabled={isBooked}
                            onClick={() => setSelectedSlot(s.time)}
                            className={`py-2 px-1 rounded-xl text-xs font-semibold transition-all text-center
                              ${isBooked
                                ? "bg-slate-100 text-slate-300 cursor-not-allowed border border-slate-200"
                                : isSelected
                                  ? "bg-blue-700 text-white border-2 border-blue-700 shadow-sm"
                                  : "border-2 border-blue-200 text-blue-700 hover:bg-blue-50 hover:border-blue-400"
                              }`}>
                            {s.time}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Reason */}
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-2">
                    Reason for Visit <span className="text-red-400">*</span>
                  </p>
                  <textarea
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    rows={3}
                    placeholder="Describe your symptoms or reason for the appointment..."
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none"
                  />
                </div>

                {bookError && (
                  <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-red-600 text-sm">
                    ⚠️ {bookError}
                  </div>
                )}

                <button
                  onClick={handleBook}
                  disabled={!selectedSlot || booking || bookSuccess}
                  className="w-full bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white font-semibold py-3 rounded-xl text-sm transition-all">
                  {booking ? "Booking..." : "📅 Book Appointment"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── My Appointments tab ── */}
      {tab === "my" && (
        <div>
          <div className="flex items-center justify-between mb-5">
            <div className="flex gap-3 flex-wrap">
              {[
                { label: "✅ Approved",    count: approved.length,    color: "text-green-600 bg-green-50 border-green-100" },
                { label: "⏳ Pending",     count: pending.length,     color: "text-yellow-600 bg-yellow-50 border-yellow-100" },
                { label: "🔄 Rescheduled", count: rescheduled.length, color: "text-blue-600 bg-blue-50 border-blue-100" },
                { label: "❌ Rejected",    count: rejected.length,    color: "text-red-600 bg-red-50 border-red-100" },
                { label: "✕ Cancelled",   count: cancelled.length,   color: "text-slate-500 bg-slate-100 border-slate-200" },
              ].filter(s => s.count > 0).map(s => (
                <span key={s.label} className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${s.color}`}>
                  {s.label}: {s.count}
                </span>
              ))}
            </div>
            <button onClick={loadAppointments}
              className="text-xs text-slate-600 hover:text-slate-800 font-semibold px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-all">
              🔄 Refresh
            </button>
          </div>

          {apptToast && (
            <div className="bg-green-50 border border-green-100 rounded-xl px-4 py-3 mb-5 text-sm font-medium text-green-700">
              {apptToast}
            </div>
          )}

          {loading ? (
            <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
              <p className="text-slate-400 text-sm">Loading appointments...</p>
            </div>
          ) : appointments.length === 0 ? (
            <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
              <div className="text-5xl mb-3">📅</div>
              <h2 className="text-lg font-bold text-blue-900">No Appointments Yet</h2>
              <p className="text-slate-400 text-sm mt-2">Book your first appointment using the Book tab.</p>
              <button onClick={() => setTab("book")}
                className="mt-4 bg-blue-700 hover:bg-blue-800 text-white px-5 py-2 rounded-xl text-sm font-semibold">
                Book Appointment →
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {rescheduled.length > 0 && (
                <section>
                  <h3 className="text-sm font-bold text-blue-700 mb-3 flex items-center gap-2">
                    🔄 Action Required — Reschedule Proposed
                    <span className="text-xs font-semibold bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full border border-blue-100">{rescheduled.length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {rescheduled.map(a => (
                      <ApptCard key={a.id} appt={a}
                        onAccept={handleAcceptReschedule}
                        onDecline={handleDeclineReschedule}
                        actionBusy={rescheduleActionBusy} />
                    ))}
                  </div>
                </section>
              )}

              {approved.length > 0 && (
                <section>
                  <h3 className="text-sm font-bold text-green-700 mb-3 flex items-center gap-2">
                    ✅ Approved
                    <span className="text-xs font-semibold bg-green-50 text-green-600 px-2 py-0.5 rounded-full border border-green-100">{approved.length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {approved.map(a => <ApptCard key={a.id} appt={a} />)}
                  </div>
                </section>
              )}

              {pending.length > 0 && (
                <section>
                  <h3 className="text-sm font-bold text-yellow-700 mb-3 flex items-center gap-2">
                    ⏳ Pending
                    <span className="text-xs font-semibold bg-yellow-50 text-yellow-600 px-2 py-0.5 rounded-full border border-yellow-100">{pending.length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {pending.map(a => <ApptCard key={a.id} appt={a} />)}
                  </div>
                </section>
              )}

              {rejected.length > 0 && (
                <section>
                  <h3 className="text-sm font-bold text-red-700 mb-3 flex items-center gap-2">
                    ❌ Rejected
                    <span className="text-xs font-semibold bg-red-50 text-red-600 px-2 py-0.5 rounded-full border border-red-100">{rejected.length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {rejected.map(a => <ApptCard key={a.id} appt={a} />)}
                  </div>
                </section>
              )}

              {cancelled.length > 0 && (
                <section>
                  <h3 className="text-sm font-bold text-slate-500 mb-3 flex items-center gap-2">
                    ✕ Cancelled
                    <span className="text-xs font-semibold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full border border-slate-200">{cancelled.length}</span>
                  </h3>
                  <div className="flex flex-col gap-3">
                    {cancelled.map(a => <ApptCard key={a.id} appt={a} />)}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
