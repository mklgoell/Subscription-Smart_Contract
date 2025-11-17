"use client"
import { createContext, useContext, useEffect, useMemo, useState } from 'react'

type AuthCtx = {
  token: string | null
  email: string | null
  setAuth: (t: string | null, e: string | null) => void
}

const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  useEffect(() => {
    const t = localStorage.getItem('auth:token')
    const e = localStorage.getItem('auth:email')
    if (t) setToken(t)
    if (e) setEmail(e)
  }, [])
  const setAuth = (t: string | null, e: string | null) => {
    setToken(t)
    setEmail(e)
    if (t) localStorage.setItem('auth:token', t); else localStorage.removeItem('auth:token')
    if (e) localStorage.setItem('auth:email', e); else localStorage.removeItem('auth:email')
  }
  const value = useMemo(() => ({ token, email, setAuth }), [token, email])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('AuthProvider missing')
  return c
}

