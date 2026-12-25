import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { getSupabase } from './supabaseClient'
import {
  isSupabaseConfigured,
  loadRuntimeSupabaseConfig,
  onSupabaseConfigChange,
} from './supabaseConfig'
import { pullSharedSupabaseConfig } from './supabaseSharedConfig'
import './AuthGate.css'

type AuthStatus = 'checking' | 'no-config' | 'signed-out' | 'signed-in'

function arabicAuthError(message: string): string {
  const text = message.toLowerCase()
  if (text.includes('invalid login credentials')) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة. تحقق منهما وحاول مرة أخرى.'
  }
  if (text.includes('email not confirmed')) {
    return 'هذا البريد غير مؤكد بعد. أكّد البريد من Supabase ثم حاول مرة أخرى.'
  }
  if (text.includes('rate limit') || text.includes('too many')) {
    return 'محاولات كثيرة في وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.'
  }
  if (text.includes('fetch') || text.includes('network')) {
    return 'تعذر الاتصال بالخادم. تحقق من الإنترنت ثم حاول مرة أخرى.'
  }
  return 'تعذر تسجيل الدخول. تحقق من البيانات وحاول مرة أخرى.'
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking')
  const [session, setSession] = useState<Session | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const clientRef = useRef<SupabaseClient | null>(null)

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | null = null
    let initRun = 0

    async function init() {
      const run = ++initRun
      // إعداد Supabase قد يصل من ملف runtime أو الإعداد المشترك،
      // كما كان يحدث داخل App قبل إضافة بوابة الدخول.
      await loadRuntimeSupabaseConfig()
      if (cancelled || run !== initRun) return
      if (!isSupabaseConfigured()) {
        await pullSharedSupabaseConfig()
      }
      if (cancelled || run !== initRun) return

      const supabase = getSupabase()
      clientRef.current = supabase
      if (!supabase) {
        setSession(null)
        setStatus('no-config')
        return
      }

      unsubscribe?.()
      const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (cancelled || run !== initRun) return
        setSession(nextSession)
        setStatus(nextSession ? 'signed-in' : 'signed-out')
        if (nextSession) setError(null)
      })
      unsubscribe = () => listener.subscription.unsubscribe()

      const { data, error: sessionError } = await supabase.auth.getSession()
      if (cancelled || run !== initRun) return
      if (sessionError) {
        setSession(null)
        setStatus('signed-out')
        return
      }
      setSession(data.session)
      setStatus(data.session ? 'signed-in' : 'signed-out')
    }

    void init()
    const offConfigChange = onSupabaseConfigChange(() => {
      // عند تغيّر الإعداد يُعاد فحص الجلسة على العميل الجديد.
      setStatus('checking')
      void init()
    })

    return () => {
      cancelled = true
      unsubscribe?.()
      offConfigChange()
    }
  }, [])

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const supabase = clientRef.current ?? getSupabase()
    if (!supabase) {
      setStatus('no-config')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (signInError) {
        setError(arabicAuthError(signInError.message))
        return
      }
      setPassword('')
      setSession(data.session)
      setStatus(data.session ? 'signed-in' : 'signed-out')
    } catch (err) {
      setError(arabicAuthError(err instanceof Error ? err.message : ''))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSignOut() {
    const supabase = clientRef.current ?? getSupabase()
    if (!supabase) return
    setSigningOut(true)
    try {
      await supabase.auth.signOut()
      setSession(null)
      setStatus('signed-out')
    } finally {
      setSigningOut(false)
    }
  }

  if (status === 'checking') {
    return (
      <main className="auth-gate" dir="rtl" lang="ar">
        <section className="auth-card" aria-live="polite">
          <h1 className="auth-title">لوحة مبيعات بنك الرياض</h1>
          <p className="auth-subtitle">جارٍ التحقق من تسجيل الدخول…</p>
        </section>
      </main>
    )
  }

  if (status === 'no-config') {
    return (
      <main className="auth-gate" dir="rtl" lang="ar">
        <section className="auth-card" role="alert">
          <h1 className="auth-title">لوحة مبيعات بنك الرياض</h1>
          <p className="auth-subtitle">
            إعداد Supabase غير مكتمل على هذا الجهاز، لذلك لا يمكن تسجيل الدخول أو عرض
            البيانات. أكمل إعداد Supabase أولًا ثم أعد تحميل الصفحة.
          </p>
        </section>
      </main>
    )
  }

  if (status === 'signed-in' && session) {
    return (
      <>
        {children}
        <button
          type="button"
          className="auth-signout"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
        >
          {signingOut ? 'جارٍ تسجيل الخروج…' : 'تسجيل الخروج'}
        </button>
      </>
    )
  }

  return (
    <main className="auth-gate" dir="rtl" lang="ar">
      <section className="auth-card">
        <h1 className="auth-title">لوحة مبيعات بنك الرياض</h1>
        <p className="auth-subtitle">سجّل الدخول للوصول إلى طلبات تمويل السيارات.</p>
        <form className="auth-form" onSubmit={(event) => void handleSignIn(event)}>
          <label className="auth-label">
            البريد الإلكتروني
            <input
              className="auth-input"
              type="email"
              name="email"
              autoComplete="username"
              dir="ltr"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
            />
          </label>
          <label className="auth-label">
            كلمة المرور
            <input
              className="auth-input"
              type="password"
              name="password"
              autoComplete="current-password"
              dir="ltr"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
            />
          </label>
          {error && (
            <p className="auth-form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="auth-submit" disabled={submitting}>
            {submitting ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
          </button>
        </form>
      </section>
    </main>
  )
}
