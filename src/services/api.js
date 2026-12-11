import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const API = axios.create({ baseURL: BASE_URL })

API.interceptors.request.use((req) => {
  const token = sessionStorage.getItem('token')
  if (token) req.headers.Authorization = `Bearer ${token}`
  return req
})

API.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      // Only clear session and reload if this request was made with the CURRENT token.
      // Stale in-flight requests from a previous session (e.g. StrictMode double-invocation)
      // must not clobber a freshly-established session belonging to a different user.
      const requestToken = err.config?.headers?.Authorization?.replace('Bearer ', '')
      const currentToken = sessionStorage.getItem('token')
      if (requestToken && requestToken === currentToken) {
        sessionStorage.removeItem('token')
        sessionStorage.removeItem('user')
        window.location.reload()
      }
    }
    return Promise.reject(err)
  }
)

export async function apiLogin(email, password) {
  const res = await API.post('/auth/login', { email, password })
  return res.data
}

export async function apiAdminLogin(email, password, accessCode) {
  const res = await API.post('/admin/login', { email, password, access_code: accessCode })
  return res.data
}

export async function apiRegister(data) {
  const res = await API.post('/auth/register', data)
  return res.data
}

export async function apiGetMyProfile() {
  const res = await API.get('/patients/me')
  return res.data
}

export async function apiUpdateMyProfile(data) {
  const res = await API.put('/patients/me', data)
  return res.data
}

export async function apiUploadReport(file) {
  const formData = new FormData()
  formData.append('file', file)
  const res = await API.post('/reports/upload', formData)
  return res.data
}

export async function apiGetReportStatus(reportId) {
  const res = await API.get(`/reports/${reportId}/status`)
  return res.data
}

export async function apiGetMyReports() {
  const res = await API.get('/reports/my-reports')
  return res.data
}

export async function apiSaveAnalysis(data) {
  const res = await API.post('/reports/save-analysis', data)
  return res.data
}

export async function apiGetMyReportsFull() {
  const res = await API.get('/reports/my-reports-full')
  return res.data
}

export async function apiGenerateExplanation(reportId) {
  const res = await API.post(`/reports/${reportId}/explain`)
  return res.data
}

export async function apiAddLab(data) {
  const res = await API.post('/labs/add', data)
  return res.data
}

export async function apiGetMyLabs() {
  const res = await API.get('/labs/my-labs')
  return res.data
}

export async function apiGetPatientLabs(patientId) {
  const res = await API.get(`/labs/${patientId}`)
  return res.data
}

export async function apiGeneratePredictions() {
  const res = await API.post('/predictions/generate')
  return res.data
}

export async function apiGetMyPredictions() {
  const res = await API.get('/predictions/my-predictions')
  return res.data
}

export async function apiGetPredictionReadiness() {
  const res = await API.get('/predictions/readiness')
  return res.data
}

export async function apiGetPatientPredictions(patientId) {
  const res = await API.get(`/predictions/${patientId}`)
  return res.data
}

export async function apiGetMyTimeline() {
  const res = await API.get('/timeline/my-timeline')
  return res.data
}

export async function apiGetMyPatients() {
  const res = await API.get('/doctors/my-patients')
  return res.data
}

export async function apiAddDoctorNote(data) {
  const res = await API.post('/doctors/notes', data)
  return res.data
}

export async function apiGetPatientNotes(patientId) {
  const res = await API.get(`/doctors/notes/${patientId}`)
  return res.data
}

export async function apiGetPatientReports(patientId) {
  const res = await API.get(`/doctors/patients/${patientId}/reports`)
  return res.data
}

export async function apiUpdatePatientInfo(patientId, data) {
  const res = await API.patch(`/doctors/patients/${patientId}`, data)
  return res.data
}

export async function apiGetMyDoctorNotes() {
  const res = await API.get('/patients/me/notes')
  return res.data
}

export async function apiGetAdminStats() {
  const res = await API.get('/admin/stats')
  return res.data
}

export async function apiGetAllAppointments() {
  const res = await API.get('/admin/all-appointments')
  return res.data
}

export async function apiGetAdminUsers() {
  const res = await API.get('/admin/users')
  return res.data
}

export async function apiGetAdminDoctors() {
  const res = await API.get('/admin/doctors')
  return res.data
}

export async function apiGetAdminPatients() {
  const res = await API.get('/admin/patients')
  return res.data
}

export async function apiExportExcel() {
  const res = await API.get('/admin/export-excel', { responseType: 'blob' })
  const url = URL.createObjectURL(new Blob([res.data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'aihealth_export.xlsx'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export async function apiGetPendingDoctors() {
  const res = await API.get('/admin/pending-doctors')
  return res.data
}

export async function apiApproveDoctor(doctorId) {
  const res = await API.post(`/admin/approve-doctor/${doctorId}`)
  return res.data
}

export async function apiRejectDoctor(doctorId) {
  const res = await API.post(`/admin/reject-doctor/${doctorId}`)
  return res.data
}

export async function apiGetDoctorPatients(doctorId) {
  const res = await API.get(`/admin/doctor-patients/${doctorId}`)
  return res.data
}

export async function apiAssignPatient(doctorId, patientId) {
  const res = await API.post('/admin/assign-patient', { doctor_id: doctorId, patient_id: patientId })
  return res.data
}

export async function apiUnassignPatient(doctorId, patientId) {
  const res = await API.delete(`/admin/assign-patient?doctor_id=${doctorId}&patient_id=${patientId}`)
  return res.data
}

export async function apiDownloadPredictionsPDF() {
  const res = await API.get('/predictions/download-pdf', { responseType: 'blob' })
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  const disposition = res.headers['content-disposition'] || ''
  const match = disposition.match(/filename=([^;]+)/)
  a.download = match ? match[1].trim() : 'health_predictions.pdf'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export async function apiRequestAppointment(data) {
  const res = await API.post('/appointments/request', data)
  return res.data
}

export async function apiGetMyAppointments() {
  const res = await API.get('/appointments/my-appointments')
  return res.data
}

export async function apiGetPendingAppointments() {
  const res = await API.get('/appointments/pending')
  return res.data
}

export async function apiGetAvailableDoctors() {
  const res = await API.get('/appointments/doctors-available')
  return res.data
}

export async function apiApproveAppointment(id, data) {
  const res = await API.patch(`/appointments/${id}/approve`, data)
  return res.data
}

export async function apiRejectAppointment(id, data) {
  const res = await API.patch(`/appointments/${id}/reject`, data)
  return res.data
}

export async function apiSoftDeleteReport(id) {
  const res = await API.patch(`/reports/${id}/soft-delete`)
  return res.data
}

export async function apiRestoreReport(id) {
  const res = await API.patch(`/reports/${id}/restore`)
  return res.data
}

export async function apiPermanentDeleteReport(id) {
  const res = await API.delete(`/reports/${id}/permanent`)
  return res.data
}

export async function apiGetBinReports() {
  const res = await API.get('/reports/my-reports-full?bin=true')
  return res.data
}

export async function apiCorrectValues(reportId, corrections) {
  const res = await API.patch(`/reports/${reportId}/correct-values`, { corrections })
  return res.data
}

export async function apiResubmitProfile(data) {
  const res = await API.patch('/doctors/resubmit-profile', data)
  return res.data
}

export async function apiForgotPassword(email) {
  const res = await API.post('/auth/forgot-password', { email })
  return res.data
}

export async function apiResetPassword(email, otp, newPassword) {
  const res = await API.post('/auth/reset-password', { email, otp, new_password: newPassword })
  return res.data
}

export async function apiGetAvailableSlots(doctorId, date) {
  const res = await API.get(`/doctors/${doctorId}/available-slots`, { params: { date } })
  return res.data
}

export async function apiGetMyAvailability() {
  const res = await API.get('/doctors/my-availability')
  return res.data
}

export async function apiSetDoctorAvailability(data) {
  const res = await API.patch('/doctors/availability', data)
  return res.data
}

export async function apiGetMyPendingAppointments() {
  const res = await API.get('/doctors/my-pending-appointments')
  return res.data
}

export async function apiGetMyUpcomingAppointments() {
  const res = await API.get('/doctors/my-upcoming-appointments')
  return res.data
}

export async function apiDoctorApproveAppointment(id) {
  const res = await API.patch(`/doctors/appointments/${id}/approve`)
  return res.data
}

export async function apiDoctorRejectAppointment(id, reason) {
  const res = await API.patch(`/doctors/appointments/${id}/reject`, { rejection_reason: reason || null })
  return res.data
}

export async function apiCancelAppointment(id, reason) {
  const res = await API.patch(`/doctors/appointments/${id}/cancel`, { cancellation_reason: reason || null })
  return res.data
}

export async function apiDoctorCancelAppointment(id, reason) {
  const res = await API.patch(`/doctors/appointments/${id}/cancel`, { cancellation_reason: reason || null })
  return res.data
}

export async function apiDoctorRescheduleAppointment(id, proposed_date, proposed_time, reschedule_reason) {
  const res = await API.patch(`/doctors/appointments/${id}/reschedule`, {
    proposed_date,
    proposed_time,
    reschedule_reason: reschedule_reason || null,
  })
  return res.data
}

export async function apiAcceptReschedule(id) {
  const res = await API.patch(`/appointments/${id}/accept-reschedule`)
  return res.data
}

export async function apiDeclineReschedule(id) {
  const res = await API.patch(`/appointments/${id}/reject-reschedule`)
  return res.data
}

export async function apiBookAppointment(doctorId, date, timeSlot, reason) {
  const res = await API.post('/appointments/request', {
    doctor_id: doctorId,
    date,
    time_slot: timeSlot,
    reason,
  })
  return res.data
}

function _triggerPdfDownload(res, fallbackName) {
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  const disposition = res.headers['content-disposition'] || ''
  const match = disposition.match(/filename=([^;]+)/)
  a.download = match ? match[1].trim() : fallbackName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export async function apiDownloadDoctorSchedulePDF(date) {
  const res = await API.get('/doctors/appointments/schedule-pdf', { params: { date }, responseType: 'blob' })
  _triggerPdfDownload(res, `schedule_${date}.pdf`)
}

export async function apiDownloadAdminSchedulePDF(doctorId, date) {
  const res = await API.get('/admin/appointments/schedule-pdf', { params: { doctor_id: doctorId, date }, responseType: 'blob' })
  _triggerPdfDownload(res, `schedule_${date}.pdf`)
}

export async function apiDownloadPatientRecordPDF(patientId) {
  const res = await API.get('/doctors/patients/record-pdf', { params: { patient_id: patientId }, responseType: 'blob' })
  _triggerPdfDownload(res, `patient_record_${patientId}.pdf`)
}

export async function apiDownloadAdminPatientRecordPDF(patientId, doctorId) {
  const params = { patient_id: patientId }
  if (doctorId != null) params.doctor_id = doctorId
  const res = await API.get('/admin/patients/record-pdf', { params, responseType: 'blob' })
  _triggerPdfDownload(res, `patient_record_${patientId}.pdf`)
}

export default API