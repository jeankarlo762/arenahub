import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { MapPin, ClipboardList, Wrench, Check, ChevronRight, CheckCircle, PartyPopper } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import * as publicApi from '../../api/public.api'
import { PublicBriefingData, BriefingTemplateType, BriefingAnswers } from '../../types/briefing'
import { DynamicForm } from './DynamicForm'

type View = 'menu' | 'form' | 'sectionSuccess' | 'allDone'

const SECTIONS: { type: BriefingTemplateType; title: string; description: string; icon: typeof ClipboardList }[] = [
  { type: 'CADASTRO', title: 'Cadastro', description: 'Dados básicos da sua arena', icon: ClipboardList },
  { type: 'TECNICO', title: 'Técnico', description: 'Quadras, horários, taxas e bar', icon: Wrench },
]

function errMsg(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'response' in err
    ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
    : undefined
}

// Mesma casca de tela cheia usada pela página pública de agendamento —
// evita o bounce/scroll lateral do iOS/Android e centraliza tudo dentro do
// próprio frame com scroll interno.
const PAGE_FRAME = 'fixed inset-0 overflow-y-auto overflow-x-hidden overscroll-none touch-pan-y'

export default function BriefingPublicPage() {
  const { token } = useParams<{ token: string }>()

  useEffect(() => {
    const { body } = document
    const prevOverflow = body.style.overflow
    const prevOverscroll = body.style.overscrollBehavior
    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
    return () => {
      body.style.overflow = prevOverflow
      body.style.overscrollBehavior = prevOverscroll
    }
  }, [])

  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [networkError, setNetworkError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const [data, setData] = useState<PublicBriefingData | null>(null)

  const [view, setView] = useState<View>('menu')
  const [activeType, setActiveType] = useState<BriefingTemplateType | null>(null)
  const [lastCompleted, setLastCompleted] = useState<BriefingTemplateType | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) return
    setLoading(true)
    setNotFound(false)
    setNetworkError(false)
    publicApi.getBriefing(token)
      .then((res) => {
        if (!res?.lead) {
          setNetworkError(true)
          return
        }
        setData(res)
        const required = (['CADASTRO', 'TECNICO'] as const).filter((t) => res.templates[t] !== null)
        const allAnswered = required.length > 0 && required.every((t) => res.answeredTypes.includes(t))
        setView(allAnswered ? 'allDone' : 'menu')
      })
      .catch((err) => {
        if (err?.response?.status === 404) setNotFound(true)
        else setNetworkError(true)
      })
      .finally(() => setLoading(false))
  }, [token, retryKey])

  async function handleSubmit(answers: BriefingAnswers) {
    if (!token || !activeType) return
    setSubmitting(true)
    try {
      await publicApi.submitBriefing(token, activeType, answers)
      setData((prev) => {
        if (!prev) return prev
        const answeredTypes = prev.answeredTypes.includes(activeType)
          ? prev.answeredTypes
          : [...prev.answeredTypes, activeType]
        return { ...prev, answeredTypes }
      })
      setLastCompleted(activeType)

      const nextData = data
      const required = nextData ? (['CADASTRO', 'TECNICO'] as const).filter((t) => nextData.templates[t] !== null) : []
      const alreadyAnswered = nextData?.answeredTypes ?? []
      const nowAnswered = alreadyAnswered.includes(activeType) ? alreadyAnswered : [...alreadyAnswered, activeType]
      const allAnswered = required.length > 0 && required.every((t) => nowAnswered.includes(t))

      setView(allAnswered ? 'allDone' : 'sectionSuccess')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao enviar respostas. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className={`${PAGE_FRAME} bg-gray-50 flex items-center justify-center`}>
        <Spinner size="lg" className="text-orange-500" />
      </div>
    )
  }

  if (networkError) {
    return (
      <div className={`${PAGE_FRAME} bg-gray-50 flex flex-col items-center justify-center gap-4 text-gray-500 px-6 text-center`}>
        <MapPin size={48} className="text-gray-300" />
        <p className="text-xl font-semibold">Erro de conexão</p>
        <p className="text-sm">Não foi possível conectar ao servidor. Tente novamente em instantes.</p>
        <button
          onClick={() => setRetryKey((k) => k + 1)}
          className="mt-2 px-4 py-2 bg-orange-500 text-white rounded-xl text-sm font-medium hover:bg-orange-600 transition-colors"
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  if (notFound || !data) {
    return (
      <div className={`${PAGE_FRAME} bg-gray-50 flex flex-col items-center justify-center gap-4 text-gray-500 px-6 text-center`}>
        <MapPin size={48} className="text-gray-300" />
        <p className="text-xl font-semibold">Link não encontrado</p>
        <p className="text-sm">Este link de briefing não existe ou foi desativado. Entre em contato com a equipe MK.</p>
      </div>
    )
  }

  const activeTemplate = activeType ? data.templates[activeType] : null

  return (
    <div className={`${PAGE_FRAME} bg-gradient-to-b from-orange-50 via-gray-50 to-gray-50`}>
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-6 text-center text-white shadow-md">
        <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center mx-auto mb-2">
          <ClipboardList size={24} className="text-white" />
        </div>
        <h1 className="text-xl font-bold">{data.lead.arenaName}</h1>
        <p className="text-sm text-white/80">Briefing de implantação · {data.lead.contactName}</p>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6">
        {/* Menu: as duas seções */}
        {view === 'menu' && (
          <div className="flex flex-col gap-4">
            <div>
              <h2 className="text-lg font-bold text-gray-800">Preencha o briefing</h2>
              <p className="text-sm text-gray-500 mt-0.5">Responda as duas seções abaixo para darmos continuidade à implantação.</p>
            </div>

            {SECTIONS.map(({ type, title, description, icon: Icon }) => {
              const template = data.templates[type]
              const answered = data.answeredTypes.includes(type)
              const locked = type === 'TECNICO' && !data.technicalUnlocked
              const unavailable = !template || locked
              return (
                <button
                  key={type}
                  type="button"
                  disabled={unavailable}
                  onClick={() => {
                    if (unavailable) return
                    setActiveType(type)
                    setView('form')
                  }}
                  className={`flex items-center gap-4 bg-white rounded-2xl border p-4 text-left transition-all ${
                    unavailable
                      ? 'border-gray-100 opacity-60 cursor-not-allowed'
                      : answered
                      ? 'border-green-200 hover:shadow-lg active:scale-[0.99]'
                      : 'border-gray-200 hover:border-orange-400 hover:shadow-lg active:scale-[0.99]'
                  }`}
                >
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${answered ? 'bg-green-100 text-green-600' : 'bg-orange-50 text-orange-500'}`}>
                    {answered ? <Check size={20} /> : <Icon size={20} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900">{title}</p>
                    <p className="text-sm text-gray-500 truncate">
                      {locked
                        ? 'Aguardando assinatura do contrato'
                        : unavailable
                          ? 'Formulário ainda não disponível'
                          : answered
                            ? 'Respondido — obrigado!'
                            : description}
                    </p>
                  </div>
                  {!unavailable && (
                    answered
                      ? <span className="shrink-0 text-xs font-semibold text-green-600 bg-green-50 px-2.5 py-1 rounded-full">Concluído</span>
                      : <ChevronRight size={18} className="text-gray-300 shrink-0" />
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* Formulário dinâmico da seção escolhida */}
        {view === 'form' && activeTemplate && (
          <DynamicForm
            template={activeTemplate}
            submitting={submitting}
            onBack={() => { setActiveType(null); setView('menu') }}
            onSubmit={handleSubmit}
          />
        )}

        {/* Sucesso de UMA seção — ainda falta a outra */}
        {view === 'sectionSuccess' && (
          <div className="flex flex-col items-center gap-6 py-10 text-center">
            <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle size={40} className="text-green-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">Recebemos suas informações!</h2>
              <p className="text-gray-500 text-sm">Nossa equipe vai dar continuidade. {lastCompleted && 'Falta só a outra seção do briefing.'}</p>
            </div>
            <button
              type="button"
              onClick={() => setView('menu')}
              className="px-5 py-2.5 bg-orange-500 text-white rounded-xl text-sm font-semibold hover:bg-orange-600 transition-colors active:scale-95"
            >
              Continuar briefing
            </button>
          </div>
        )}

        {/* Conclusão — as duas seções foram enviadas */}
        {view === 'allDone' && (
          <div className="flex flex-col items-center gap-6 py-10 text-center">
            <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center">
              <PartyPopper size={40} className="text-green-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">Tudo pronto!</h2>
              <p className="text-gray-500 text-sm">
                Recebemos todas as suas informações. Nossa equipe vai dar continuidade à implantação da {data.lead.arenaName}.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-gray-100 mt-8 py-5 text-center">
        <p className="text-xs text-gray-400">Powered by <span className="font-semibold text-gray-500">ArenaHub</span> · MK Sistemas</p>
      </div>
    </div>
  )
}
