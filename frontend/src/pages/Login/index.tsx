import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Lock, ArrowLeft, Eye, EyeOff, Phone, KeyRound } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { Spinner } from '../../components/ui/Spinner'
import * as authApi from '../../api/auth.api'
import { errMsg, getFieldErrors } from '../../utils/apiError'
import { formatPhone } from '../../utils/format'
import { MTLogo } from '../../components/ui/MTLogo'

const schema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha obrigatória'),
  // TODO: "Manter conectado" ainda não altera a persistência da sessão — os
  // tokens sempre ficam no localStorage (auth.store.ts / axios.ts). Para
  // respeitar o desmarcado, guardar em sessionStorage nesse caso.
  keepConnected: z.boolean().optional(),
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
  const { login, loading, isAuthenticated } = useAuth()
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
  } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { keepConnected: true } })

  const requestForm = useForm<RequestFormData>({ resolver: zodResolver(requestSchema), defaultValues: { phone: '' } })
  const resetForm = useForm<ResetFormData>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: '', password: '', confirmPassword: '' },
  })

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true })
    }
  }, [isAuthenticated, navigate])

  async function onSubmit(data: FormData) {
    try {
      await login(data.email, data.password)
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
    'login': { title: 'Entrar', subtitle: 'Acesse o painel da sua arena.' },
    'request-code': { title: 'Esqueci minha senha', subtitle: 'Informe o telefone cadastrado na sua conta para receber um código por SMS' },
    'reset-password': { title: 'Criar nova senha', subtitle: `Enviamos um código por SMS para ${formatPhone(resetPhone)}` },
  }

  const fieldCls = (hasErr: boolean) =>
    `flex items-center gap-3 h-11 pl-3.5 pr-1 rounded-xl border bg-surface-hover transition-[border-color,box-shadow] focus-within:ring-4 ${
      hasErr
        ? 'border-tone-red-solid focus-within:ring-tone-red-solid/20'
        : 'border-border focus-within:border-orange-400 focus-within:ring-orange-400/20'
    }`
  const inputCls = 'flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-sm not-italic text-fg placeholder:text-fg-muted'
  const labelCls = 'text-xs font-medium text-fg-muted'
  const iconCls = 'shrink-0 text-fg-muted'
  const eyeCls = 'size-9 shrink-0 flex items-center justify-center rounded-lg text-fg-muted hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 transition-colors'
  const errCls = 'text-xs text-tone-red-fg'
  const submitCls =
    'mt-1 w-full h-11 flex items-center justify-center gap-2.5 bg-orange-500 hover:bg-orange-600 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-full transition-all text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400'
  const linkCls = 'text-xs font-medium text-fg underline underline-offset-4 hover:text-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400'
  const backCls = 'flex items-center justify-center gap-1.5 text-sm font-semibold text-fg-muted hover:text-fg transition-colors'

  // Visual Pulso: o login é sempre escuro, qualquer que seja o tema escolhido no painel.
  return (
    <div className="dark h-dvh overflow-hidden grid grid-cols-1 min-[960px]:grid-cols-2 bg-background text-fg">
      {/* Painel esquerdo: marca (some abaixo de 960px) */}
      <aside className="hidden min-[960px]:flex m-3.5 rounded-[28px] border border-border bg-surface flex-col justify-between gap-6 px-[clamp(32px,4.5vw,64px)] py-[clamp(28px,7vh,64px)]">
        <MTLogo size="lg" />

        <div className="flex flex-col gap-5 max-w-[420px]">
          <h2 className="text-[clamp(32px,min(3.4vw,6vh),44px)] leading-[1.08] font-semibold tracking-[-0.04em] text-[#f05a5a]">
            O braço direito do dono da arena.
          </h2>
          <p className="text-[15px] leading-relaxed text-fg-muted">
            Agenda, comandas, mensalistas, torneios e financeiro em um só lugar.
          </p>
        </div>

        <div role="img" aria-label="Grupo MK" className="flex items-center gap-2 leading-none select-none">
          <span className="text-xl font-light tracking-tight text-fg">grupo</span>
          <span className="rounded-full bg-orange-500 px-3 py-1 text-sm font-extrabold tracking-tight text-white">MK</span>
        </div>
      </aside>

      {/* Painel direito: formulário */}
      <main className="h-dvh overflow-y-auto flex flex-col items-center px-6 py-4 bg-background">
        {/* my-auto centraliza quando cabe; em telas baixas (celular deitado/teclado aberto) rola em vez de cortar o formulário */}
        <div className="login-float-card w-full max-w-[440px] my-auto flex flex-col gap-[clamp(12px,2.4vh,20px)] rounded-[28px] border border-border bg-surface p-[clamp(24px,4vh,40px)] shadow-[0_30px_60px_-15px_rgba(0,0,0,0.55),0_10px_24px_-8px_rgba(0,0,0,0.35)]">
          {/* No celular o painel da marca some: o logo aparece aqui. */}
          <div className="min-[960px]:hidden"><MTLogo size="md" /></div>

          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg">{headerText[step].title}</h1>
            <p className="text-sm leading-5 text-fg-muted">{headerText[step].subtitle}</p>
          </div>

          {step === 'login' && (
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-[clamp(10px,2vh,16px)]">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-email" className={labelCls}>E-mail</label>
                <div className={fieldCls(!!errors.email)}>
                  <input
                    id="login-email"
                    type="email"
                    placeholder="voce@suaarena.com.br"
                    autoComplete="email"
                    className={`${inputCls} pr-3`}
                    {...register('email')}
                  />
                </div>
                {errors.email && <p className={errCls}>{errors.email.message}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-password" className={labelCls}>Senha</label>
                <div className={fieldCls(!!errors.password)}>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Sua senha"
                    autoComplete="current-password"
                    className={inputCls}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className={eyeCls}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
                  </button>
                </div>
                {errors.password && <p className={errCls}>{errors.password.message}</p>}
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 text-xs text-fg-muted cursor-pointer">
                  <input type="checkbox" className="size-4 m-0 accent-[#b80000]" {...register('keepConnected')} />
                  Manter conectado
                </label>
                <button type="button" onClick={() => setStep('request-code')} className={linkCls}>
                  Esqueci minha senha
                </button>
              </div>

              <button type="submit" disabled={loading} className={submitCls}>
                {loading ? (
                  <Spinner size="sm" />
                ) : (
                  <>Entrar</>
                )}
              </button>
            </form>
          )}

          {step === 'request-code' && (
            <form onSubmit={requestForm.handleSubmit(onSubmitRequest)} className="flex flex-col gap-[clamp(10px,2vh,16px)]">
              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Telefone</label>
                <div className={fieldCls(!!requestForm.formState.errors.phone)}>
                  <Phone size={18} strokeWidth={1.75} className={iconCls} aria-hidden />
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
                        className={`${inputCls} pr-3`}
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
            <form onSubmit={resetForm.handleSubmit(onSubmitReset)} className="flex flex-col gap-[clamp(10px,2vh,16px)]">
              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Código recebido por SMS</label>
                <div className={fieldCls(!!resetForm.formState.errors.code)}>
                  <KeyRound size={18} strokeWidth={1.75} className={iconCls} aria-hidden />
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
                        className={`${inputCls} pr-3 tracking-[0.3em]`}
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
                  className={`${linkCls} self-start disabled:opacity-60`}
                >
                  {resending ? 'Reenviando...' : 'Reenviar código'}
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Nova senha</label>
                <div className={fieldCls(!!resetForm.formState.errors.password)}>
                  <Lock size={18} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className={inputCls}
                    {...resetForm.register('password')}
                  />
                  <button type="button" onClick={() => setShowNewPassword((v) => !v)} className={eyeCls} aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showNewPassword ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
                  </button>
                </div>
                {resetForm.formState.errors.password && (
                  <p className={errCls}>{resetForm.formState.errors.password.message}</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={labelCls}>Confirmar nova senha</label>
                <div className={fieldCls(!!resetForm.formState.errors.confirmPassword)}>
                  <Lock size={18} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className={inputCls}
                    {...resetForm.register('confirmPassword')}
                  />
                  <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} className={eyeCls} aria-label={showConfirmPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showConfirmPassword ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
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

          <div className="flex flex-col gap-3">
            <div className="flex flex-col items-center gap-3 text-xs leading-4 text-fg-muted">
              <span>
                Ainda não usa o Arena Hub?{' '}
                <a href="https://grupomksistemas.com.br" target="_blank" rel="noopener noreferrer" className="text-fg underline underline-offset-4 hover:text-link">Fale com o Grupo MK</a>
              </span>
              <span className="flex gap-4">
                <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="hover:text-fg underline transition-colors">Privacidade</Link>
                <span aria-hidden>|</span>
                <Link to="/termos" target="_blank" rel="noopener noreferrer" className="hover:text-fg underline transition-colors">Termos de uso</Link>
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
