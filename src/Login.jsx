import { useState } from "react"
import { apiLogin, apiRegister, apiForgotPassword, apiResetPassword } from "./services/api"

function getRoleFromToken(token) {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
    return JSON.parse(atob(b64)).role
  } catch {
    return null
  }
}

export default function Login({ onLogin, onRegister }) {
  const [mode, setMode]           = useState("login")
  const [role, setRole]           = useState("patient")
  const [email, setEmail]         = useState("")
  const [password, setPassword]   = useState("")
  const [name, setName]           = useState("")
  const [age, setAge]             = useState("")
  const [gender, setGender]       = useState("")
  const [spec, setSpec]           = useState("")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [aadhaar, setAadhaar]     = useState("")
  const [address, setAddress]     = useState("")
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError]         = useState("")
  const [loading, setLoading]     = useState(false)
  const [pendingApproval, setPendingApproval] = useState(false)
  const [successMsg, setSuccessMsg] = useState("")

  // Forgot-password flow state
  const [fpStep, setFpStep]       = useState(null)   // null | "email" | "otp"
  const [fpEmail, setFpEmail]     = useState("")
  const [fpOtp, setFpOtp]         = useState("")
  const [fpNew, setFpNew]         = useState("")
  const [fpConfirm, setFpConfirm] = useState("")
  const [fpErr, setFpErr]         = useState("")
  const [fpLoading, setFpLoading] = useState(false)

  const signupRole = role === "doctor" ? "doctor" : "patient"

  async function handleFpSendOtp(e) {
    e.preventDefault()
    setFpErr("")
    setFpLoading(true)
    try {
      await apiForgotPassword(fpEmail)
      setFpOtp(""); setFpNew(""); setFpConfirm("")
      setFpStep("otp")
    } catch (err) {
      setFpErr(err.response?.data?.detail || "Something went wrong. Please try again.")
    } finally {
      setFpLoading(false)
    }
  }

  async function handleFpReset(e) {
    e.preventDefault()
    setFpErr("")
    if (fpNew !== fpConfirm) { setFpErr("Passwords do not match"); return }
    if (fpNew.length < 6)    { setFpErr("Password must be at least 6 characters"); return }
    setFpLoading(true)
    try {
      await apiResetPassword(fpEmail, fpOtp, fpNew)
      setFpStep(null)
      setFpEmail(""); setFpOtp(""); setFpNew(""); setFpConfirm(""); setFpErr("")
      setSuccessMsg("Password reset successfully! Please sign in with your new password.")
    } catch (err) {
      const detail = err.response?.data?.detail
      setFpErr(typeof detail === "string" ? detail : "Reset failed. Check your OTP and try again.")
    } finally {
      setFpLoading(false)
    }
  }

  function validatePatientFields() {
    const errs = {}
    if (!/^\d{10}$/.test(phoneNumber.trim()))
      errs.phoneNumber = "Phone number must be exactly 10 digits"
    if (!/^\d{12}$/.test(aadhaar.trim()))
      errs.aadhaar = "Aadhaar number must be exactly 12 digits"
    if (!address.trim())
      errs.address = "Address is required"
    return errs
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")
    setFieldErrors({})

    // All validation before loading starts — no flicker
    if (mode === "signup") {
      if (!name.trim())        { setError("Please enter your full name"); return }
      if (!email.trim())       { setError("Please enter your email"); return }
      if (password.length < 6) { setError("Password must be at least 6 characters"); return }

      if (signupRole === "patient") {
        const errs = validatePatientFields()
        if (Object.keys(errs).length > 0) { setFieldErrors(errs); return }
      }
    }

    setLoading(true)

    try {
      if (mode === "signup") {

        const payload = {
          email,
          password,
          name: name.trim(),
          role: signupRole,
          ...(signupRole === "patient" && {
            age: age ? parseInt(age) : null,
            gender,
            phone_number: phoneNumber.trim(),
            aadhaar_number: aadhaar.trim(),
            address: address.trim(),
          }),
          ...(signupRole === "doctor" && { specialization: spec }),
        }
        await apiRegister(payload)

        if (signupRole === "doctor") {
          setPendingApproval(true)
        } else {
          const loginData = await apiLogin(email, password)
          const userRole = getRoleFromToken(loginData.access_token) || "patient"
          sessionStorage.removeItem("token")
          sessionStorage.removeItem("user")
          sessionStorage.setItem("token", loginData.access_token)
          sessionStorage.setItem("user", JSON.stringify({ email, role: userRole, name: name.trim() }))
          onRegister({ role: userRole, email, name: name.trim(), age, phoneNumber, gender })
        }

      } else {
        const data = await apiLogin(email, password)
        const userRole = getRoleFromToken(data.access_token) || data.role

        if (!userRole) {
          setError("Could not determine user role. Contact admin.")
          return
        }

        if (userRole === "admin") {
          setError("Admin accounts must use the designated admin login page.")
          return
        }

        // Extract doctor-specific fields from the JWT payload
        let doctorStatus = null, rejectionReason = null, doctorSpec = null
        if (userRole === "doctor") {
          try {
            const b64 = data.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
            const payload = JSON.parse(atob(b64))
            doctorStatus    = payload.doctor_status        || null
            rejectionReason = payload.rejection_reason     || null
            doctorSpec      = payload.doctor_specialization || null
          } catch {}
        }

        const userName = data.full_name || email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, c => c.toUpperCase()).trim()
        const userObj = { email, role: userRole, name: userName, doctor_status: doctorStatus, rejection_reason: rejectionReason, doctor_specialization: doctorSpec }
        sessionStorage.removeItem("token")
        sessionStorage.removeItem("user")
        sessionStorage.setItem("token", data.access_token)
        sessionStorage.setItem("user", JSON.stringify(userObj))
        onLogin(userObj)
      }
    } catch (err) {
      const detail = err.response?.data?.detail
      if (typeof detail === "string") {
        setError(detail)
      } else if (Array.isArray(detail)) {
        // Pydantic v2 validation errors: [{msg: "Value error, ..."}]
        const raw = detail[0]?.msg || "Validation failed"
        // Strip Pydantic's "Value error, " prefix for cleaner display
        setError(raw.replace(/^Value error,\s*/i, ""))
      } else {
        setError("Something went wrong. Please try again.")
      }
    } finally {
      setLoading(false)
    }
  }

  if (pendingApproval) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-3xl p-10 shadow-2xl text-center">
            <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center text-3xl mx-auto mb-4">⏳</div>
            <h2 className="text-xl font-bold text-blue-900 mb-2">Registration Submitted</h2>
            <p className="text-slate-500 text-sm mb-2">
              Your doctor account is <strong>pending admin approval</strong>.
            </p>
            <p className="text-slate-400 text-xs mb-6">
              You will be able to log in once an administrator reviews and approves your registration.
            </p>
            <button
              onClick={() => { setPendingApproval(false); setMode("login"); setPassword(""); setError("") }}
              className="bg-blue-700 hover:bg-blue-800 text-white px-6 py-2.5 rounded-xl text-sm font-semibold transition-all"
            >
              Back to Sign In
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (fpStep === "email") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-3 shadow-lg">🩺</div>
            <h1 className="text-white text-3xl font-bold">AI Health</h1>
            <p className="text-white/50 text-sm mt-1">Intelligence Platform</p>
          </div>
          <div className="bg-white rounded-3xl p-8 shadow-2xl">
            <h2 className="text-xl font-bold text-blue-900 text-center mb-1">Forgot Password</h2>
            <p className="text-slate-400 text-xs text-center mb-6">Enter your email to receive a one-time password</p>
            <form onSubmit={handleFpSendOtp} className="flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Email *</label>
                <input value={fpEmail} onChange={e => setFpEmail(e.target.value)} type="email" required
                  placeholder="you@example.com"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
              {fpErr && <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-red-600 text-xs font-medium">⚠️ {fpErr}</div>}
              <button type="submit" disabled={fpLoading}
                className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all">
                {fpLoading ? "Sending..." : "Send OTP →"}
              </button>
            </form>
            <p className="text-center text-slate-400 text-xs mt-5">
              <button onClick={() => { setFpStep(null); setFpErr("") }} className="text-blue-600 font-semibold hover:underline">
                Back to Sign In
              </button>
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (fpStep === "otp") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-3 shadow-lg">🩺</div>
            <h1 className="text-white text-3xl font-bold">AI Health</h1>
            <p className="text-white/50 text-sm mt-1">Intelligence Platform</p>
          </div>
          <div className="bg-white rounded-3xl p-8 shadow-2xl">
            <h2 className="text-xl font-bold text-blue-900 text-center mb-1">Reset Password</h2>
            <p className="text-slate-400 text-xs text-center mb-1">Check your email for the OTP sent to</p>
            <p className="text-blue-700 text-xs text-center font-semibold mb-6">{fpEmail}</p>
            <form onSubmit={handleFpReset} className="flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">OTP *</label>
                <input value={fpOtp} onChange={e => setFpOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  type="text" inputMode="numeric" maxLength={6} required placeholder="6-digit code"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 tracking-widest text-center text-lg" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">New Password *</label>
                <input value={fpNew} onChange={e => setFpNew(e.target.value)} type="password" required
                  placeholder="Minimum 6 characters"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Confirm Password *</label>
                <input value={fpConfirm} onChange={e => setFpConfirm(e.target.value)} type="password" required
                  placeholder="Re-enter new password"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
              {fpErr && <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-red-600 text-xs font-medium">⚠️ {fpErr}</div>}
              <button type="submit" disabled={fpLoading}
                className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all">
                {fpLoading ? "Resetting..." : "Reset Password →"}
              </button>
            </form>
            <p className="text-center text-slate-400 text-xs mt-5">
              <button onClick={() => { setFpStep("email"); setFpOtp(""); setFpNew(""); setFpConfirm(""); setFpErr("") }}
                className="text-blue-600 font-semibold hover:underline">Resend OTP</button>
              {" · "}
              <button onClick={() => { setFpStep(null); setFpErr("") }} className="text-slate-500 hover:underline">
                Back to Sign In
              </button>
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-3 shadow-lg">🩺</div>
          <h1 className="text-white text-3xl font-bold">AI Health</h1>
          <p className="text-white/50 text-sm mt-1">Intelligence Platform</p>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl">
          <h2 className="text-xl font-bold text-blue-900 text-center mb-1">
            {mode === "login" ? "Sign in to your account" : `Register as ${signupRole === "doctor" ? "a Doctor" : "a Patient"}`}
          </h2>
          <p className="text-slate-400 text-xs text-center mb-6">
            {mode === "login" ? "Welcome back!" : "Create your account to get started"}
          </p>

          <div className="flex bg-slate-100 rounded-xl p-1 mb-6">
            {[
              { id:"patient", label:"🧑 Patient" },
              { id:"doctor",  label:"👨‍⚕️ Doctor"  },
            ].map(r => (
              <button key={r.id} onClick={() => { setRole(r.id); setFieldErrors({}) }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all
                  ${role === r.id ? "bg-blue-700 text-white shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
                {r.label}
              </button>
            ))}
          </div>

          {mode === "signup" && signupRole === "doctor" && (
            <div className="bg-yellow-50 border border-yellow-100 rounded-xl px-4 py-3 mb-4 text-yellow-700 text-xs">
              Doctor registrations require admin approval before you can log in.
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {mode === "signup" && (
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Full Name *</label>
                <input value={name} onChange={e => setName(e.target.value)}
                  placeholder={signupRole === "doctor" ? "e.g. Dr. Ramesh Kumar" : "e.g. Sathya Sharan"}
                  required
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
            )}

            {mode === "signup" && signupRole === "doctor" && (
              <div>
                <label className="text-xs font-semibold text-slate-500 mb-1 block">Specialization</label>
                <input value={spec} onChange={e => setSpec(e.target.value)}
                  placeholder="e.g. Cardiologist, General Physician"
                  className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              </div>
            )}

            {mode === "signup" && signupRole === "patient" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-1 block">Age</label>
                    <input value={age} onChange={e => setAge(e.target.value)} placeholder="e.g. 25" type="number" min="1" max="120"
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 mb-1 block">Gender *</label>
                    <select value={gender} onChange={e => setGender(e.target.value)} required
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 bg-white">
                      <option value="">Select</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                {/* Phone Number */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-1 block">Phone Number *</label>
                  <input
                    value={phoneNumber}
                    onChange={e => {
                      const v = e.target.value.replace(/\D/g, "").slice(0, 10)
                      setPhoneNumber(v)
                      if (fieldErrors.phoneNumber) setFieldErrors(prev => ({ ...prev, phoneNumber: "" }))
                    }}
                    placeholder="10-digit mobile number"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    required
                    className={`w-full border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300
                      ${fieldErrors.phoneNumber ? "border-red-400 bg-red-50" : "border-slate-200"}`}
                  />
                  {fieldErrors.phoneNumber && (
                    <p className="text-red-500 text-xs mt-1">{fieldErrors.phoneNumber}</p>
                  )}
                </div>

                {/* Aadhaar Number */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-1 block">Aadhaar Number *</label>
                  <input
                    value={aadhaar}
                    onChange={e => {
                      const v = e.target.value.replace(/\D/g, "").slice(0, 12)
                      setAadhaar(v)
                      if (fieldErrors.aadhaar) setFieldErrors(prev => ({ ...prev, aadhaar: "" }))
                    }}
                    placeholder="12-digit Aadhaar number"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    pattern="[0-9]{12}"
                    required
                    className={`w-full border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300
                      ${fieldErrors.aadhaar ? "border-red-400 bg-red-50" : "border-slate-200"}`}
                  />
                  {fieldErrors.aadhaar && (
                    <p className="text-red-500 text-xs mt-1">{fieldErrors.aadhaar}</p>
                  )}
                  {aadhaar.length > 0 && aadhaar.length < 12 && (
                    <p className="text-slate-400 text-xs mt-1">{aadhaar.length}/12 digits entered</p>
                  )}
                </div>

                {/* Address */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-1 block">Address *</label>
                  <textarea
                    value={address}
                    onChange={e => {
                      setAddress(e.target.value)
                      if (fieldErrors.address) setFieldErrors(prev => ({ ...prev, address: "" }))
                    }}
                    placeholder="House/Flat No., Street, City, State, PIN"
                    rows={3}
                    required
                    className={`w-full border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none
                      ${fieldErrors.address ? "border-red-400 bg-red-50" : "border-slate-200"}`}
                  />
                  {fieldErrors.address && (
                    <p className="text-red-500 text-xs mt-1">{fieldErrors.address}</p>
                  )}
                </div>
              </>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">Email *</label>
              <input value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" type="email" required
                className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 mb-1 block">Password *</label>
              <input value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" type="password" required
                className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
              {mode === "signup" && <p className="text-slate-300 text-xs mt-1">Minimum 6 characters</p>}
            </div>

            {mode === "login" && (
              <div className="text-right -mt-2">
                <button type="button"
                  onClick={() => { setFpStep("email"); setFpEmail(email); setFpErr("") }}
                  className="text-blue-600 text-xs hover:underline">
                  Forgot Password?
                </button>
              </div>
            )}

            {successMsg && (
              <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-green-700 text-xs font-medium">✓ {successMsg}</div>
            )}
            {error && (
              <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 text-red-600 text-xs font-medium">⚠️ {error}</div>
            )}

            <button type="submit" disabled={loading}
              className="w-full bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all mt-1">
              {loading ? "Please wait..." : mode === "login" ? "Sign In →" : "Create Account →"}
            </button>
          </form>

          <p className="text-center text-slate-400 text-xs mt-5">
            {mode === "login" ? (
              <>Don't have an account?{" "}
                <button onClick={() => { setMode("signup"); setError(""); setFieldErrors({}); setSuccessMsg("") }} className="text-blue-600 font-semibold hover:underline">
                  Register here
                </button>
              </>
            ) : (
              <>Already have an account?{" "}
                <button onClick={() => { setMode("login"); setError(""); setFieldErrors({}); setSuccessMsg("") }} className="text-blue-600 font-semibold hover:underline">
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}
