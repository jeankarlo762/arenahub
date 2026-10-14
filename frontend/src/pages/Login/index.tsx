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

  const inputCls = (hasErr: boolean, pr = 'pr-4') =>
    `w-full h-11 pl-10 ${pr} rounded-lg border text-sm not-italic bg-surface text-fg placeholder:text-fg-muted transition-colors outline-none focus:ring-1 ${
      hasErr
        ? 'border-tone-red-solid focus:border-tone-red-solid focus:ring-tone-red-solid'
        : 'border-border focus:border-orange-500 focus:ring-orange-400'
    }`
  const labelCls = 'text-xs font-semibold italic text-fg-muted'
  const iconCls = 'absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-muted'
  const eyeCls = 'absolute right-3.5 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg transition-colors'
  const errCls = 'text-xs text-tone-red-fg'
  const submitCls =
    'mt-1 w-full h-[46px] flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 dark:hover:bg-[#D11A1A] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold italic rounded-lg transition-colors text-[15px]'
  const backCls = 'flex items-center justify-center gap-1.5 text-xs font-semibold italic text-fg-muted hover:text-fg transition-colors'

  return (
    <div className="min-h-screen flex">
      {/* Painel esquerdo: foto + gradiente (só desktop) */}
      <div className="hidden lg:flex flex-[1.1] relative overflow-hidden bg-rail items-end">
        <img src="/sport/beach-tennis.jpg" alt="" className="absolute inset-0 w-full h-full object-cover opacity-55" />
        <div className="absolute inset-0 bg-gradient-to-t from-rail/90 via-rail/20 to-rail/10" />
        <div className="relative p-12 text-white flex flex-col gap-4 max-w-[560px]">
          <div className="self-start bg-white rounded-[9px] px-[9px] py-1.5 flex">
            <span className="font-black italic text-2xl text-orange-500 tracking-[-0.05em] leading-none select-none">MK</span>
          </div>
          <h2 className="font-black italic text-[46px] leading-[1.05] tracking-[-0.02em] text-balance">
            Sua arena no ritmo do jogo.
          </h2>
          <p className="text-base leading-normal text-white/85">
            Agenda, comandas, mensalistas e financeiro num lugar só.
          </p>
        </div>
      </div>

      {/* Painel direito: formulário */}
      <div className="flex-1 flex items-center justify-center px-5 py-8 bg-background">
        <div className="w-full max-w-[380px] flex flex-col gap-[22px]">
          <div className="flex items-center gap-2.5">
            <div className="bg-white border border-border rounded-lg px-[7px] py-[5px] flex">
              <span className="font-black italic text-lg text-orange-500 tracking-[-0.05em] leading-none select-none">MK</span>
            </div>
            <span className="italic font-extrabold text-[17px] text-fg">ArenaHub</span>
          </div>

          <div>
            <h1 className="italic font-extrabold text-[28px] text-fg">{headerText[step].title}</h1>
            <p className="mt-1.5 text-sm text-fg-muted">{headerText[step].subtitle}</p>
          </div>

          {step === 'login' && (
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>E-mail</label>
                <div className="relative">
                  <Mail size={16} className={iconCls} />
                  <input
                    type="email"
                    placeholder="seu@email.com"
                    autoComplete="email"
                    className={inputCls(!!errors.email)}
                    {...register('email')}
                  />
                </div>
                {errors.email && <p className={errCls}>{errors.email.message}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className={labelCls}>Senha</label>
                  <button
                    type="button"
                    onClick={() => setStep('request-code')}
                    className="text-xs font-semibold italic text-link hover:underline transition-colors"
                  >
                    Esqueci a senha
                  </button>
                </div>
                <div className="relative">
                  <Lock size={16} className={iconCls} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className={inputCls(!!errors.password, 'pr-10')}
                    {...register('password')}
                  />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className={eyeCls} tabIndex={-1}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {errors.password && <p className={errCls}>{errors.password.message}</p>}
              </div>

              <button type="submit" disabled={loading} className={submitCls}>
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
              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Telefone</label>
                <div className="relative">
                  <Phone size={16} className={iconCls} />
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
                        className={inputCls(!!requestForm.formState.errors.phone)}
                      />
                    )}
                  />
                </div>
                {requestForm.formState.errors.phone && (
                  <p className={errCls}>{requestForm.formState.errors.phone.message}</p>
                )}
              </div>

              <button type="submit" disabled={requestForm.formState.isSubmitting} className={submitCls}>
                {requestForm.formState.isSubmitting ? <Spinner size="sm" /> : <>Enviar código</>}
              </button>

              <button type="button" onClick={goToLogin} className={backCls}>
                <ArrowLeft size={14} />
                Voltar para o login
              </button>
            </form>
          )}

          {step === 'reset-password' && (
            <form onSubmit={resetForm.handleSubmit(onSubmitReset)} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Código recebido por SMS</label>
                <div className="relative">
                  <KeyRound size={16} className={iconCls} />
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
                        className={`${inputCls(!!resetForm.formState.errors.code)} tracking-[0.3em]`}
                      />
                    )}
                  />
                </div>
                {resetForm.formState.errors.code && (
                  <p className={errCls}>{resetForm.formState.errors.code.message}</p>
                )}
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="self-start text-xs font-semibold italic text-link hover:underline disabled:opacity-60 transition-colors"
                >
                  {resending ? 'Reenviando...' : 'Reenviar código'}
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Nova senha</label>
                <div className="relative">
                  <Lock size={16} className={iconCls} />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className={inputCls(!!resetForm.formState.errors.password, 'pr-10')}
                    {...resetForm.register('password')}
                  />
                  <button type="button" onClick={() => setShowNewPassword((v) => !v)} className={eyeCls} tabIndex={-1}>
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {resetForm.formState.errors.password && (
                  <p className={errCls}>{resetForm.formState.errors.password.message}</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Confirmar nova senha</label>
                <div className="relative">
                  <Lock size={16} className={iconCls} />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className={inputCls(!!resetForm.formState.errors.confirmPassword, 'pr-10')}
                    {...resetForm.register('confirmPassword')}
                  />
                  <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} className={eyeCls} tabIndex={-1}>
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {resetForm.formState.errors.confirmPassword && (
                  <p className={errCls}>{resetForm.formState.errors.confirmPassword.message}</p>
                )}
              </div>

              <button type="submit" disabled={resetForm.formState.isSubmitting} className={submitCls}>
                {resetForm.formState.isSubmitting ? <Spinner size="sm" /> : <>Redefinir senha</>}
              </button>

              <button type="button" onClick={() => setStep('request-code')} className={backCls}>
                <ArrowLeft size={14} />
                Usar outro telefone
              </button>
            </form>
          )}

          <div className="border-t border-border pt-[18px] text-xs text-fg-muted flex flex-col gap-2.5">
            <span>ArenaHub — MK Sistemas</span>
            <span className="flex gap-3">
              <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:text-fg underline transition-colors">Privacidade</Link>
              <Link to="/termos" target="_blank" rel="noopener noreferrer" className="hover:text-fg underline transition-colors">Termos de Uso</Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
