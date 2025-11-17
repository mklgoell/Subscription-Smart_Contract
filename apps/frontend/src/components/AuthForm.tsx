"use client"
import { useState } from 'react'
import { useAuth } from '../context/auth'
import { KEEPER_API_URL } from '../lib/config'

export default function AuthForm() {
  const { token, email, setAuth } = useAuth()
  const [mode, setMode] = useState<'login'|'signup'>('signup')
  const [form, setForm] = useState({ email: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setLoading(true); setError(null)
    try {
      const res = await fetch(`${KEEPER_API_URL}/auth/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      if (!res.ok) {
        // try to parse error json; otherwise use status text
        let errMsg = res.statusText
        try { const j = await res.json(); errMsg = j.error || errMsg } catch {}
        throw new Error(errMsg || 'Auth failed')
      }
      const json = await res.json()
      if (!json.ok) throw new Error(json.error || 'Auth failed')
      setAuth(json.token, json.email)
    } catch (e: any) {
      setError(e.message)
    } finally { setLoading(false) }
  }

  if (token) {
    return (
      <div className="flex items-center justify-between bg-emerald-900/30 border border-emerald-700 p-3 rounded">
        <div className="text-emerald-300 text-sm">Signed in as {email}</div>
        <button className="text-sm underline text-emerald-200" onClick={() => setAuth(null, null)}>Sign out</button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2 text-sm">
        <button className={`px-3 py-1 rounded border ${mode==='signup'?'bg-blue-600 text-white border-blue-600':'bg-white/10 text-white/80 border-white/20'}`} onClick={()=>setMode('signup')}>Sign up</button>
        <button className={`px-3 py-1 rounded border ${mode==='login'?'bg-blue-600 text-white border-blue-600':'bg-white/10 text-white/80 border-white/20'}`} onClick={()=>setMode('login')}>Log in</button>
      </div>
      <div className="grid grid-cols-1 gap-2">
        <input className="border border-white/30 bg-white/10 text-white placeholder-white/50 rounded p-2" placeholder="Email" value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))} />
        <input className="border border-white/30 bg-white/10 text-white placeholder-white/50 rounded p-2" placeholder="Password" type="password" value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))} />
        <button disabled={loading || !form.email || !form.password} onClick={submit} className="btn btn-primary disabled:opacity-50">{loading? 'Please wait…' : (mode==='signup'?'Create account':'Log in')}</button>
        {error && <div className="text-sm text-rose-400">{error}</div>}
      </div>
    </div>
  )
}
