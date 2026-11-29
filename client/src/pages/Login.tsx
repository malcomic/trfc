import { useForm } from 'react-hook-form'
import { useNavigate, Link, useSearchParams } from 'react-router-dom'
import { loginUser } from '../api/auth'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { Button, FormInput, PasswordToggle } from '../components/ui'
import { Logo } from '../components/Logo'
import { safeRedirect } from '../utils/safeRedirect'
import GoogleButton, { isGoogleEnabled } from '../components/auth/GoogleButton'
import { useGoogleSignIn } from '../components/auth/useGoogleSignIn'

export default function Login() {
  const [searchParams] = useSearchParams()
  const { register, handleSubmit, setValue, formState: { errors } } = useForm({
    defaultValues: { email: searchParams.get('email')?.trim() ?? '', password: '' },
  })
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const navigate = useNavigate()
  const { login } = useAuth()
  const passwordWasReset = searchParams.get('reset') === 'success'

  const defaultPathForRole = (role?: string) => {
    if (role === 'scanner') return '/admin/scan'
    if (role === 'admin') return '/admin'
    if (role === 'coach') return '/dashboard/coach'
    return '/dashboard'
  }

  const getRedirectPath = (role?: string) => {
    const fallback = defaultPathForRole(role)
    const target = safeRedirect(searchParams.get('redirect'), fallback)
    if (role === 'scanner' && !target.startsWith('/admin/scan')) return '/admin/scan'
    return target
  }

  const redirectParam = searchParams.get('redirect')
  const { handleCredential, handleGoogleError, googleLoading, googleError } = useGoogleSignIn({
    redirectFor: getRedirectPath,
    completeSearch: redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : '',
    onLinkRequired: (email) => {
      if (email) setValue('email', email)
    },
  })
  const shownError = errorMessage || googleError

  const onSubmit = async (data: any) => {
    try {
      setLoading(true)
      setErrorMessage('')
      const response = await loginUser(data)
      login(response.token, response.user, response.refreshToken)
      const linked = response.linked_purchases ?? 0
      navigate(getRedirectPath(response.user.role), linked > 0 ? { state: { linked } } : undefined)
    } catch (error: any) {
      console.error('Login failed:', error)
      setErrorMessage(error.response?.data?.error || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-night light:bg-night-light flex font-barlow relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 bg-gradient-lines pointer-events-none" />
      <div className="absolute top-0 right-0 w-96 h-96 bg-accent/15 light:bg-accent-light/15 rounded-full blur-3xl pointer-events-none" style={{ transform: 'translate(100px, -150px)' }} />
      <div className="absolute bottom-0 left-0 w-72 h-72 bg-accent/10 light:bg-accent-light/10 rounded-full blur-3xl pointer-events-none" style={{ transform: 'translate(-60px, 80px)' }} />

      {/* ── Left branding panel ── */}
      <div className="flex-1 hidden md:flex flex-col justify-between p-16 relative z-10 border-r border-white/5 light:border-black/8 light:border-black/8">
        <Link to="/" className="no-underline">
          <Logo size="xl" />
          <p className="font-barlow-condensed font-medium text-sm tracking-widest uppercase text-fog light:text-fog-light mt-5">Nairobi · Est. July 2025</p>
        </Link>

        <div className="flex gap-10">
          {[
            { val: '20,000+', label: 'Members' },
            { val: '16+',  label: 'Events' },
            { val: '300K+', label: 'Monthly Reach' },
          ].map((s) => (
            <div key={s.label}>
              <div className="font-bebas text-5xl text-accent light:text-accent-light leading-none">{s.val}</div>
              <div className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-fog light:text-fog-light mt-1">{s.label}</div>
            </div>
          ))}
        </div>

        <p className="italic text-sm text-chalk/35 light:text-chalk-light/50 leading-loose border-l-2 border-accent light:border-accent-light pl-4.5 max-w-64">
          "Every kilometre is a conversation between who you were and who you're becoming."
        </p>
      </div>

      {/* ── Right form panel ── */}
      <div className="w-full md:max-w-96 flex flex-col justify-center p-12 md:p-16 relative z-10">
        <Logo size="md" linkToHome className="mb-10 md:hidden" />

        <div className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-accent light:text-accent-light flex items-center gap-2 mb-3.5 before:w-5 before:h-0.5 before:bg-accent light:before:bg-accent-light before:inline-block before:flex-shrink-0">
          Member Access
        </div>

        <h1 className="font-bebas text-5xl text-chalk light:text-chalk-light leading-tight mb-2.5 tracking-tighter">
          WELCOME<br />BACK
        </h1>
        <p className="text-sm text-fog light:text-fog-light leading-loose mb-10">
          Sign in to access events, track your progress, and connect with the community.
        </p>

        {passwordWasReset && !shownError && (
          <div className="flex items-start gap-2.5 bg-green-500/10 border border-green-500/25 border-l-4 border-l-green-500 px-4 py-3.5 mb-7 text-sm text-green-700 dark:text-green-400 animate-fadeUp" role="status">
            <CheckCircle2 size={16} className="flex-shrink-0 mt-0.25" />
            <span>Your password has been reset. Sign in with your new password.</span>
          </div>
        )}

        {/* Error message */}
        {shownError && (
          <div className="flex items-start gap-2.5 bg-red-500/10 border border-red-500/25 border-l-4 border-l-red-500 px-4 py-3.5 mb-7 text-sm text-red-600 dark:text-red-400 animate-fadeUp" role="alert">
            <AlertCircle size={16} className="flex-shrink-0 mt-0.25" />
            <span>{shownError}</span>
          </div>
        )}

        {isGoogleEnabled && (
          <>
            <div className={googleLoading ? 'opacity-60 pointer-events-none' : undefined} aria-busy={googleLoading}>
              <GoogleButton text="signin_with" onCredential={handleCredential} onError={handleGoogleError} />
            </div>
            <div className="flex items-center gap-3.5 my-7">
              <div className="flex-1 h-px bg-white/10 light:bg-black/10" />
              <span className="font-barlow-condensed text-xs tracking-widest uppercase text-fog light:text-fog-light">or with email</span>
              <div className="flex-1 h-px bg-white/10 light:bg-black/10" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          {/* Email */}
          <FormInput
            label="Email Address"
            id="login-email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            error={errors.email ? (errors.email.message as string) : undefined}
            {...register('email', { required: 'Email is required' })}
          />

          {/* Password */}
          <div className="mb-2 mt-6">
            <FormInput
              label="Password"
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete="current-password"
              error={errors.password ? (errors.password.message as string) : undefined}
              endAdornment={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
              {...register('password', { required: 'Password is required' })}
            />
          </div>

          {/* Forgot password */}
          <div className="flex justify-end mb-8">
            <Link to="/forgot-password" className="font-barlow-condensed font-bold text-xs tracking-widest uppercase text-fog light:text-fog-light transition-colors duration-200 hover:text-accent light:hover:text-accent-light no-underline">Forgot password?</Link>
          </div>

          {/* Submit */}
          <Button
            type="submit"
            disabled={loading}
            isLoading={loading}
            variant="primary"
            size="lg"
            fullWidth
            className="h-13"
          >
            Sign In
          </Button>
        </form>

        <div className="flex items-center gap-3.5 my-7">
          <div className="flex-1 h-px bg-white/10 light:bg-black/10" />
          <span className="font-barlow-condensed text-xs tracking-widest uppercase text-fog light:text-fog-light">New to TRFC?</span>
          <div className="flex-1 h-px bg-white/10 light:bg-black/10" />
        </div>

        <p className="text-center text-sm text-fog light:text-fog-light">
          <Link
            to={
              redirectParam || searchParams.get('email')
                ? `/register?${new URLSearchParams({
                    ...(redirectParam ? { redirect: redirectParam } : {}),
                    ...(searchParams.get('email')?.trim()
                      ? { email: searchParams.get('email')!.trim() }
                      : {}),
                  }).toString()}`
                : '/register'
            }
            className="font-barlow-condensed font-black text-base tracking-widest uppercase text-accent light:text-accent-light no-underline border-b border-accent/30 light:border-accent-light/30 pb-0.25 transition-all duration-200 hover:text-accent light:hover:text-accent-light hover:border-accent light:hover:border-accent-light"
          >
            Create a free account →
          </Link>
        </p>
      </div>

      {/* Keyframes */}
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(2px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-fadeUp {
          animation: fadeUp 0.3s ease;
        }
        .bg-gradient-lines {
          background-image:
            linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px);
          background-size: 60px 60px;
          mask-image: radial-gradient(ellipse 80% 80% at 50% 50%, black 40%, transparent 100%);
        }
        html:not(.dark) .bg-gradient-lines {
          background-image:
            linear-gradient(rgba(0,0,0,0.04) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,0,0,0.04) 1px, transparent 1px);
        }
      `}</style>
    </div>
  )
}
