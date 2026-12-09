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
    'login': { title: 'Seja Bem-vindo', subtitle: 'Acesse sua conta e gerencie sua arena.' },
    'request-code': { title: 'Esqueci minha senha', subtitle: 'Informe o telefone cadastrado na sua conta para receber um código por SMS' },
    'reset-password': { title: 'Criar nova senha', subtitle: `Enviamos um código por SMS para ${formatPhone(resetPhone)}` },
  }

  // Layout inspirado no "Espaço do Estudante": campos preenchidos com rótulo
  // flutuante, botão em pílula e card centralizado sobre fundo claro.
  const fieldCls = (hasErr: boolean) =>
    `flex items-center gap-3 min-h-[52px] pl-3.5 pr-1.5 py-1.5 rounded-xl bg-surface-hover border-2 transition-[border-color,box-shadow] focus-within:ring-4 ${
      hasErr
        ? 'border-tone-red-solid focus-within:ring-tone-red-solid/20'
        : 'border-transparent focus-within:border-orange-400 focus-within:ring-orange-400/20'
    }`
  const fieldLabelCls = 'block text-[11px] leading-3 font-medium text-fg-muted'
  const inputCls = 'block w-full min-w-0 bg-transparent border-0 p-0 outline-none text-[15px] leading-6 text-fg placeholder:text-fg-muted/70'
  const iconCls = 'shrink-0 text-fg'
  const eyeCls = 'size-9 shrink-0 flex items-center justify-center rounded-lg text-fg hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 transition-colors'
  const errCls = 'text-xs text-tone-red-fg px-1'
  const submitCls =
    'w-full h-12 flex items-center justify-center gap-2.5 bg-[#b80000] hover:bg-[#9c0000] active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium rounded-full transition-all text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400'
  const linkCls = 'text-sm font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400'
  const backCls = 'flex items-center justify-center gap-1.5 text-sm font-medium text-fg-muted hover:text-fg transition-colors'

  return (
    <div className="min-h-dvh grid grid-cols-1 min-[960px]:grid-cols-[1fr_1fr] gap-6 p-3 min-[960px]:p-4 bg-background">
      {/* Painel esquerdo: vitrine da marca (some abaixo de 960px) */}
      <aside className="hidden min-[960px]:flex relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#d10000] via-[#a30000] to-[#5c0000] text-white flex-col justify-between p-[clamp(32px,4vw,56px)] min-h-[calc(100dvh-32px)]">
        <div aria-hidden className="absolute -top-[10%] -right-[20%] w-[40%] h-[140%] bg-white/5 -skew-x-[24deg]" />
        <div aria-hidden className="absolute -bottom-[30%] -left-[10%] w-[60%] h-[60%] rounded-full bg-black/20 blur-3xl" />

        <div className="relative flex flex-col gap-2">
          <h2 className="text-[clamp(36px,3.6vw,52px)] leading-[1.05] font-semibold tracking-[-0.02em]">Sua arena, no próximo nível</h2>
          <p className="text-[clamp(20px,2vw,28px)] leading-tight font-normal text-white/90">Mais controle na gestão, mais tempo para crescer!</p>
        </div>

        {/* Celulares ilustrativos (CSS puro) */}
        <div aria-hidden className="relative flex-1 min-h-[300px] select-none">
          <div className="absolute left-[6%] top-[8%] w-[46%] max-w-[250px] aspect-[9/18] rotate-[-8deg] rounded-[28px] border-[6px] border-[#1a1a1d] bg-white shadow-2xl p-3 flex flex-col gap-2">
            <div className="h-1.5 w-12 mx-auto rounded-full bg-[#1a1a1d]" />
            <span className="text-[11px] font-bold text-gray-900 mt-1">Agenda de hoje</span>
            {[
              ['18:00', 'Quadra 1 · Futevôlei', 'bg-red-600'],
              ['19:00', 'Quadra 2 · Beach Tennis', 'bg-orange-500'],
              ['20:00', 'Quadra 1 · Vôlei', 'bg-rose-800'],
              ['21:00', 'Quadra 3 · Society', 'bg-red-500'],
            ].map(([hour, label, color]) => (
              <div key={hour} className={`${color} rounded-lg px-2 py-1.5 text-white`}>
                <div className="text-[9px] opacity-80">{hour}</div>
                <div className="text-[10px] font-semibold leading-tight">{label}</div>
              </div>
            ))}
            <div className="mt-auto rounded-lg bg-gray-100 px-2 py-1.5 text-[10px] text-gray-700">4 reservas confirmadas</div>
          </div>

          <div className="absolute right-[4%] top-[22%] w-[46%] max-w-[250px] aspect-[9/18] rotate-[7deg] rounded-[28px] border-[6px] border-[#1a1a1d] bg-white shadow-2xl p-3 flex flex-col gap-2">
            <div className="h-1.5 w-12 mx-auto rounded-full bg-[#1a1a1d]" />
            <span className="text-[11px] font-bold text-gray-900 mt-1">Financeiro</span>
            <div className="rounded-lg bg-gray-100 p-2">
              <div className="text-[9px] text-gray-500">Receita do mês</div>
              <div className="text-[15px] font-black text-gray-900">R$ 28.450</div>
            </div>
            <div className="flex items-end gap-1.5 h-20 px-1">
              {[40, 62, 48, 80, 66, 92, 74].map((h, i) => (
                <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-[#b80000] to-orange-400" style={{ height: `${h}%` }} />
              ))}
            </div>
            <div className="rounded-lg bg-green-100 px-2 py-1.5 text-[10px] font-semibold text-green-800">+18% vs. mês anterior</div>
            <div className="mt-auto rounded-lg bg-gray-100 px-2 py-1.5 text-[10px] text-gray-700">Comandas abertas: 6</div>
          </div>
        </div>

        <div className="relative text-sm text-white/80">MK ARENA · Uma solução Grupo MK</div>
      </aside>

      {/* Painel direito: card do formulário */}
      <main className="flex items-center justify-center">
        <div className="w-full max-w-[480px] rounded-3xl bg-surface shadow-sm border border-border px-[clamp(20px,5vw,40px)] py-10 flex flex-col gap-7">
          <div className="flex flex-col items-center gap-3 text-center">
            <div role="img" aria-label="Grupo MK" className="size-[72px] rounded-[22px] bg-gradient-to-br from-[#d10000] to-[#8f0000] flex flex-col items-center justify-center italic text-white leading-none select-none shadow-lg shadow-red-900/20">
              <span className="text-[9px] font-medium tracking-[0.1em]">GRUPO</span>
              <span className="text-[28px] font-black tracking-[-0.04em] -mt-0.5">MK</span>
            </div>
            <h1 className="text-lg font-medium text-fg">{headerText[step].title}</h1>
            <p className="text-sm leading-5 text-fg-muted max-w-[340px]">{headerText[step].subtitle}</p>
          </div>

          {step === 'login' && (
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <div className={fieldCls(!!errors.email)}>
                  <Mail size={20} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <div className="flex-1 min-w-0">
                    <label htmlFor="login-email" className={fieldLabelCls}>E-mail</label>
                    <input
                      id="login-email"
                      type="email"
                      placeholder="seuemail@empresa.com"
                      autoComplete="email"
                      className={inputCls}
                      {...register('email')}
                    />
                  </div>
                </div>
                {errors.email && <p className={errCls}>{errors.email.message}</p>}
              </div>

              <div className="flex flex-col gap-1">
                <div className={fieldCls(!!errors.password)}>
                  <Lock size={20} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <div className="flex-1 min-w-0">
                    <label htmlFor="login-password" className={fieldLabelCls}>Senha</label>
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Sua senha"
                      autoComplete="current-password"
                      className={inputCls}
                      {...register('password')}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className={eyeCls}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
                  </button>
                </div>
                {errors.password && <p className={errCls}>{errors.password.message}</p>}
              </div>

              <label className="flex items-center gap-3 text-sm text-fg-muted cursor-pointer px-1">
                <input type="checkbox" className="size-[18px] m-0 accent-[#b80000]" {...register('keepConnected')} />
                Manter conectado
              </label>

              <button type="submit" disabled={loading} className={`${submitCls} mt-2`}>
                {loading ? <Spinner size="sm" /> : 'Entrar'}
              </button>

              <button type="button" onClick={() => setStep('request-code')} className={`${linkCls} self-center mt-3`}>
                Esqueci minha senha
              </button>
            </form>
          )}

          {step === 'request-code' && (
            <form onSubmit={requestForm.handleSubmit(onSubmitRequest)} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <div className={fieldCls(!!requestForm.formState.errors.phone)}>
                  <Phone size={20} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <div className="flex-1 min-w-0">
                    <label htmlFor="reset-phone" className={fieldLabelCls}>Telefone</label>
                    <Controller
                      control={requestForm.control}
                      name="phone"
                      render={({ field }) => (
                        <input
                          id="reset-phone"
                          type="tel"
                          placeholder="(11) 99999-9999"
                          autoComplete="tel"
                          value={field.value}
                          onChange={(e) => field.onChange(formatPhone(e.target.value))}
                          className={inputCls}
                        />
                      )}
                    />
                  </div>
                </div>
                {requestForm.formState.errors.phone && (
                  <p className={errCls}>{requestForm.formState.errors.phone.message}</p>
                )}
              </div>

              <button type="submit" disabled={requestForm.formState.isSubmitting} className={`${submitCls} mt-2`}>
                {requestForm.formState.isSubmitting ? <Spinner size="sm" /> : 'Enviar código'}
              </button>

              <button type="button" onClick={goToLogin} className={`${backCls} mt-3`}>
                <ArrowLeft size={14} />
                Voltar para o login
              </button>
            </form>
          )}

          {step === 'reset-password' && (
            <form onSubmit={resetForm.handleSubmit(onSubmitReset)} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <div className={fieldCls(!!resetForm.formState.errors.code)}>
                  <KeyRound size={20} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <div className="flex-1 min-w-0">
                    <label htmlFor="reset-code" className={fieldLabelCls}>Código recebido por SMS</label>
                    <Controller
                      control={resetForm.control}
                      name="code"
                      render={({ field }) => (
                        <input
                          id="reset-code"
                          type="text"
                          inputMode="numeric"
                          placeholder="000000"
                          maxLength={6}
                          value={field.value}
                          onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          className={`${inputCls} tracking-[0.3em]`}
                        />
                      )}
                    />
                  </div>
                </div>
                {resetForm.formState.errors.code && (
                  <p className={errCls}>{resetForm.formState.errors.code.message}</p>
                )}
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className={`${linkCls} self-start px-1 disabled:opacity-60`}
                >
                  {resending ? 'Reenviando...' : 'Reenviar código'}
                </button>
              </div>

              <div className="flex flex-col gap-1">
                <div className={fieldCls(!!resetForm.formState.errors.password)}>
                  <Lock size={20} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <div className="flex-1 min-w-0">
                    <label htmlFor="reset-password" className={fieldLabelCls}>Nova senha</label>
                    <input
                      id="reset-password"
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className={inputCls}
                      {...resetForm.register('password')}
                    />
                  </div>
                  <button type="button" onClick={() => setShowNewPassword((v) => !v)} className={eyeCls} aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showNewPassword ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
                  </button>
                </div>
                {resetForm.formState.errors.password && (
                  <p className={errCls}>{resetForm.formState.errors.password.message}</p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <div className={fieldCls(!!resetForm.formState.errors.confirmPassword)}>
                  <Lock size={20} strokeWidth={1.75} className={iconCls} aria-hidden />
                  <div className="flex-1 min-w-0">
                    <label htmlFor="reset-confirm" className={fieldLabelCls}>Confirmar nova senha</label>
                    <input
                      id="reset-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className={inputCls}
                      {...resetForm.register('confirmPassword')}
                    />
                  </div>
                  <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} className={eyeCls} aria-label={showConfirmPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showConfirmPassword ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
                  </button>
                </div>
                {resetForm.formState.errors.confirmPassword && (
                  <p className={errCls}>{resetForm.formState.errors.confirmPassword.message}</p>
                )}
              </div>

              <button type="submit" disabled={resetForm.formState.isSubmitting} className={`${submitCls} mt-2`}>
                {resetForm.formState.isSubmitting ? <Spinner size="sm" /> : 'Redefinir senha'}
              </button>

              <button type="button" onClick={() => setStep('request-code')} className={`${backCls} mt-3`}>
                <ArrowLeft size={14} />
                Usar outro telefone
              </button>
            </form>
          )}

          <div className="flex justify-center gap-6 pt-2 text-xs text-fg-muted">
            <Link to="/termos" target="_blank" rel="noopener noreferrer" className="underline hover:text-fg transition-colors">Termos de uso</Link>
            <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="underline hover:text-fg transition-colors">Política de privacidade</Link>
          </div>
        </div>
      </main>
    </div>
  )
}
