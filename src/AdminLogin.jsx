import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { apiLogin } from "./services/api"

const ADMIN_SECRET = "AIHEALTH@ADMIN2024"

function getRoleFromToken(token) {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
    return JSON.parse(atob(b64)).role
  } catch {
    return null
  }
}

export default function AdminLogin() {
  const [email, setEmail]       = useState("")
  const [password, setPassword] = useState("")
  const [code, setCode]         = useState("")
  const [error, setError]       = useState("")
  const [loading, setLoading]   = useState(false)
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError("")

    if (code !== ADMIN_SECRET) {
      setError("Invalid access code")
      return
    }

    setLoading(true)
    try {
      const data = await apiLogin(email, password)
      const role = getRoleFromToken(data.access_token) || data.role

      if (role !== "admin") {
        setError("Unauthorized: this account does not have admin privileges")
        sessionStorage.removeItem("token")
        sessionStorage.removeItem("user")
        return
      }

      const rawName = data.full_name || email.split("@")[0]
      const name = rawName.replace(/[._-]/g, " ").replace(/\b\w/g, c => c.toUpperCase()).trim()

      // Clear any previous session (patient or stale admin) before writing the new one
      sessionStorage.removeItem("token")
      sessionStorage.removeItem("user")
      sessionStorage.setItem("token", data.access_token)
      sessionStorage.setItem("user", JSON.stringify({ email, role: "admin", name }))

      navigate("/")
    } catch (err) {
      const msg = err.response?.data?.detail
      if (typeof msg === "string") setError(msg)
      else setError("Login failed. Check your credentials and try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <div className="mb-6">
            <h2 className="text-white text-lg font-bold">Restricted Access</h2>
            <p className="text-slate-500 text-xs mt-1">Authorized personnel only</p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 mb-1 block">Email</label>
              <input
                value={email}
                onChange={e => setEmail(e.target.value)}
                type="email"
                required
                autoComplete="off"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400 mb-1 block">Password</label>
              <input
                value={password}
                onChange={e => setPassword(e.target.value)}
                type="password"
                required
                autoComplete="off"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-400 mb-1 block">Access Code</label>
              <input
                value={code}
                onChange={e => setCode(e.target.value)}
                type="password"
                required
                autoComplete="off"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-500"
              />
            </div>

            {error && (
              <div className="bg-red-950/60 border border-red-900 rounded-xl px-4 py-3 text-red-400 text-xs font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:text-slate-500 text-white py-3 rounded-xl font-bold text-sm transition-all mt-1"
            >
              {loading ? "Verifying..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
