import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Mail, Lock, ArrowRight, ArrowLeft, Eye, EyeOff, Phone, KeyRound } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { Spinner } from '../../components/ui/Spinner'
import * as authApi from '../../api/auth.api'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import { formatPhone } from '../../utils/format'

const schema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha obrigatória'),
})

type FormData = z.infer<typeof schema>

// Etapa 1 do fluxo "esqueci minha senha": telefone cadastrado.
const requestSchema = z.object({
  phone: z.string().min(1, 'Telefone obrigatório'),
})
type RequestFormData = z.infer<typeof requestSchema>

// Etapa 2: código recebido por SMS + nova senha.
const resetBaseSchema = z.object({
  code: z.string().length(6, 'Código deve ter 6 dígitos'),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
  confirmPassword: z.string().min(1, 'Confirme a senha'),
})
const resetSchema = resetBaseSchema.refine((data) => data.password === data.confirmPassword, {
  message: 'As senhas não coincidem',
  path: ['confirmPassword'],
})
type ResetFormData = z.infer<typeof resetSchema>

type Step = 'login' | 'request-code' | 'reset-password'

export default function LoginPage() {
  const { login, loading, isAuthenticated, user } = useAuth()
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [step, setStep] = useState<Step>('login')
  const [resetPhone, setResetPhone] = useState('')
  const [resending, setResending] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  const requestForm = useForm<RequestFormData>({ resolver: zodResolver(requestSchema), defaultValues: { phone: '' } })
  const resetForm = useForm<ResetFormData>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: '', password: '', confirmPassword: '' },
  })

  useEffect(() => {
    if (isAuthenticated) {
      navigate(user?.role === 'SUPERADMIN' ? '/superadmin' : '/', { replace: true })
    }
  }, [isAuthenticated, navigate, user])

  async function onSubmit(data: FormData) {
    try {
      const result = await login(data.email, data.password)
      if (result.user.role === 'SUPERADMIN') {
        navigate('/superadmin', { replace: true })
        return
      }
      navigate('/', { replace: true })
    } catch (err: unknown) {
      const response = (err as { response?: { status?: number; data?: { message?: string } } }).response
      if (!response) {
        toast.error('Não foi possível conectar ao servidor. Tente novamente.')
      } else if (response.status === 403 && response.data?.message) {
        // Blocked accounts (e.g. arena desativada) — show the server message
        toast.error(response.data.message)
      } else if (response.status === 401) {
        toast.error('Email ou senha incorretos')
      } else {
        toast.error('Não foi possível entrar. Tente novamente em instantes.')
      }
    }
  }

  function goToLogin() {
    setStep('login')
    setResetPhone('')
    requestForm.reset({ phone: '' })
    resetForm.reset({ code: '', password: '', confirmPassword: '' })
  }

  async function onSubmitRequest(data: RequestFormData) {
    try {
      await authApi.forgotPassword(data.phone)
      setResetPhone(data.phone)
      resetForm.reset({ code: '', password: '', confirmPassword: '' })
      toast.success('Se o telefone estiver cadastrado, enviamos um código por SMS.')
      setStep('reset-password')
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      if (fieldErrors) {
        for (const [field, message] of Object.entries(fieldErrors)) {
          if (field in requestSchema.shape) requestForm.setError(field as keyof RequestFormData, { message })
        }
        toast.error('Corrija os campos destacados')
      } else {
        toast.error(errMsg(err) ?? 'Não foi possível enviar o código. Tente novamente.')
      }
    }
  }

  async function handleResend() {
    if (!resetPhone) return
    setResending(true)
    try {
      await authApi.forgotPassword(resetPhone)
      toast.success('Código reenviado por SMS.')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Não foi possível reenviar o código.')
    } finally {
      setResending(false)
    }
  }

  async function onSubmitReset(data: ResetFormData) {
    try {
      const { resetToken } = await authApi.verifyResetCode(resetPhone, data.code)
      await authApi.resetPassword(resetToken, data.password)
      toast.success('Senha redefinida com sucesso! Faça login com sua nova senha.')
      goToLogin()
    } catch (err) {
      const fieldErrors = getFieldErrors(err)
      if (fieldErrors) {
        for (const [field, message] of Object.entries(fieldErrors)) {
          if (field in resetBaseSchema.shape) resetForm.setError(field as keyof ResetFormData, { message })
        }
        toast.error('Corrija os campos destacados')
      } else {
        toast.error(errMsg(err) ?? 'Código inválido ou expirado')
      }
    }
  }

  const headerText: Record<Step, { title: string; subtitle: string }> = {
    'login': { title: 'Bem-vindo de volta', subtitle: 'Entre com suas credenciais para continuar' },
    'request-code': { title: 'Esqueci minha senha', subtitle: 'Informe o telefone cadastrado na sua conta para receber um código por SMS' },
    'reset-password': { title: 'Criar nova senha', subtitle: `Enviamos um código por SMS para ${formatPhone(resetPhone)}` },
  }

  return (
    <div className="min-h-screen flex">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-orange-500 to-orange-700 flex-col items-center justify-center p-12 relative overflow-hidden">
        {/* Background circles */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-white/10 rounded-full" />
        <div className="absolute -bottom-32 -left-16 w-80 h-80 bg-white/10 rounded-full" />
        <div className="absolute top-1/2 right-8 w-48 h-48 bg-white/5 rounded-full" />

        <div className="relative z-10 flex flex-col items-center text-center space-y-8">
          {/* Logo centralizada e grande */}
          <div className="flex flex-col items-center gap-4">
            <div className="w-28 h-28 bg-white/20 rounded-3xl flex items-center justify-center shadow-2xl">
              <span
                className="font-black italic text-6xl text-white leading-none select-none"
                style={{ fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' }}
              >
                MK
              </span>
            </div>
            <div>
              <p className="text-white font-bold text-3xl tracking-tight">ArenaHub</p>
              <p className="text-white/70 text-sm mt-1">MK Sistemas</p>
            </div>
          </div>

          <div className="w-16 h-px bg-white/30" />

          <div className="space-y-3">
            <h1 className="text-2xl font-semibold text-white leading-snug">
              Gestão de quadras<br />esportivas simplificada
            </h1>
            <p className="text-white/70 text-sm leading-relaxed max-w-xs">
              Agendamentos, torneios e controle financeiro em um só lugar.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {['Agendamentos em tempo real', 'Controle financeiro completo', 'Gestão de torneios'].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" fill="none" className="w-3 h-3" stroke="white" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <span className="text-white/80 text-sm">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-gray-50">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 mb-10 lg:hidden">
            <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
              <span className="font-black italic text-sm text-white leading-none" style={{ fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' }}>MK</span>
            </div>
            <span className="font-bold text-gray-900 text-lg">ArenaHub</span>
          </div>

          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-1">{headerText[step].title}</h2>
            <p className="text-gray-500 text-sm">{headerText[step].subtitle}</p>
          </div>

          {step === 'login' && (
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
              {/* Email field */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">Email</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    placeholder="seu@email.com"
                    autoComplete="email"
                    className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm bg-white transition-all outline-none
                      ${errors.email
                        ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                        : 'border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100'
                      }`}
                    {...register('email')}
                  />
                </div>
                {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
              </div>

              {/* Password field */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">Senha</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className={`w-full pl-10 pr-10 py-2.5 rounded-xl border text-sm bg-white transition-all outline-none
                      ${errors.password
                        ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                        : 'border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100'
                      }`}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-red-500">{errors.password.message}</p>}
              </div>

              <div className="flex justify-end -mt-2">
                <button
                  type="button"
                  onClick={() => setStep('request-code')}
                  className="text-xs font-medium text-orange-600 hover:text-orange-700 transition-colors"
                >
                  Esqueci minha senha
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
              >
                {loading ? (
                  <Spinner size="sm" />
                ) : (
                  <>
                    Entrar
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          )}

          {step === 'request-code' && (
            <form onSubmit={requestForm.handleSubmit(onSubmitRequest)} className="flex flex-col gap-5">
              {/* Phone field */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">Telefone</label>
                <div className="relative">
                  <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <Controller
                    control={requestForm.control}
                    name="phone"
                    render={({ field }) => (
                      <input
                        type="tel"
                        placeholder="(11) 99999-9999"
                        autoComplete="tel"
                        value={field.value}
                        onChange={(e) => field.onChange(formatPhone(e.target.value))}
                        className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm bg-white transition-all outline-none
                          ${requestForm.formState.errors.phone
                            ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                            : 'border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100'
                          }`}
                      />
                    )}
                  />
                </div>
                {requestForm.formState.errors.phone && (
                  <p className="text-xs text-red-500">{requestForm.formState.errors.phone.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={requestForm.formState.isSubmitting}
                className="mt-1 w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
              >
                {requestForm.formState.isSubmitting ? <Spinner size="sm" /> : <>Enviar código</>}
              </button>

              <button
                type="button"
                onClick={goToLogin}
                className="flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors"
              >
                <ArrowLeft size={14} />
                Voltar para o login
              </button>
            </form>
          )}

          {step === 'reset-password' && (
            <form onSubmit={resetForm.handleSubmit(onSubmitReset)} className="flex flex-col gap-5">
              {/* Code field */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">Código recebido por SMS</label>
                <div className="relative">
                  <KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <Controller
                    control={resetForm.control}
                    name="code"
                    render={({ field }) => (
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="000000"
                        maxLength={6}
                        value={field.value}
                        onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm bg-white transition-all outline-none tracking-[0.3em]
                          ${resetForm.formState.errors.code
                            ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                            : 'border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100'
                          }`}
                      />
                    )}
                  />
                </div>
                {resetForm.formState.errors.code && (
                  <p className="text-xs text-red-500">{resetForm.formState.errors.code.message}</p>
                )}
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="self-start text-xs font-medium text-orange-600 hover:text-orange-700 disabled:opacity-60 transition-colors"
                >
                  {resending ? 'Reenviando...' : 'Reenviar código'}
                </button>
              </div>

              {/* New password field */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">Nova senha</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className={`w-full pl-10 pr-10 py-2.5 rounded-xl border text-sm bg-white transition-all outline-none
                      ${resetForm.formState.errors.password
                        ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                        : 'border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100'
                      }`}
                    {...resetForm.register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {resetForm.formState.errors.password && (
                  <p className="text-xs text-red-500">{resetForm.formState.errors.password.message}</p>
                )}
              </div>

              {/* Confirm password field */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-gray-700">Confirmar nova senha</label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className={`w-full pl-10 pr-10 py-2.5 rounded-xl border text-sm bg-white transition-all outline-none
                      ${resetForm.formState.errors.confirmPassword
                        ? 'border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                        : 'border-gray-200 focus:border-orange-400 focus:ring-2 focus:ring-orange-100'
                      }`}
                    {...resetForm.register('confirmPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {resetForm.formState.errors.confirmPassword && (
                  <p className="text-xs text-red-500">{resetForm.formState.errors.confirmPassword.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={resetForm.formState.isSubmitting}
                className="mt-1 w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
              >
                {resetForm.formState.isSubmitting ? <Spinner size="sm" /> : <>Redefinir senha</>}
              </button>

              <button
                type="button"
                onClick={() => setStep('request-code')}
                className="flex items-center justify-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors"
              >
                <ArrowLeft size={14} />
                Usar outro telefone
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-gray-400">
            ArenaHub — MK Sistemas
          </p>
          <p className="mt-2 text-center text-xs text-gray-300 space-x-2">
            <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:text-gray-500 underline transition-colors">Política de Privacidade</Link>
            <span>·</span>
            <Link to="/termos" target="_blank" rel="noopener noreferrer" className="hover:text-gray-500 underline transition-colors">Termos de Uso</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
