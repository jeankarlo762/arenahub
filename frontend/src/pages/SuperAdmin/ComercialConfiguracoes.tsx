import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Video, MessageSquare, Save } from 'lucide-react'
import { SuperAdminLayout } from './SuperAdminLayout'
import { Spinner } from '../../components/ui/Spinner'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { errMsg } from '../../utils/apiError'
import * as commercialApi from '../../api/commercialSettings.api'

const PLACEHOLDER_LEGEND = '{arena} {dono} {data} {hora} {meetLink}'

export default function ComercialConfiguracoesPage() {
  const [loading, setLoading] = useState(true)
  const [meetLink, setMeetLink] = useState('')
  const [savingMeet, setSavingMeet] = useState(false)
  const [templates, setTemplates] = useState<commercialApi.CommercialMessageTemplate[]>([])
  const [drafts, setDrafts] = useState<Record<string, { label: string; body: string }>>({})
  const [savingKey, setSavingKey] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([commercialApi.getCommercialSettings(), commercialApi.listMessageTemplates()])
      .then(([settings, list]) => {
        setMeetLink(settings.meetDefaultLink ?? '')
        setTemplates(list)
        const d: Record<string, { label: string; body: string }> = {}
        list.forEach((t) => { d[t.key] = { label: t.label, body: t.body } })
        setDrafts(d)
      })
      .catch(() => toast.error('Erro ao carregar configurações comerciais'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSaveMeetLink() {
    setSavingMeet(true)
    try {
      const updated = await commercialApi.updateCommercialSettings(meetLink.trim() || null)
      setMeetLink(updated.meetDefaultLink ?? '')
      toast.success('Link padrão do Meet salvo')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar')
    } finally {
      setSavingMeet(false)
    }
  }

  async function handleSaveTemplate(key: string) {
    const draft = drafts[key]
    if (!draft) return
    setSavingKey(key)
    try {
      const updated = await commercialApi.updateMessageTemplate(key, draft.label, draft.body)
      setTemplates((prev) => prev.map((t) => (t.key === key ? updated : t)))
      toast.success('Mensagem salva')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao salvar mensagem')
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <SuperAdminLayout title="Configurações" subtitle="Configurações do módulo Comercial (Pipeline)">
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Spinner size="md" />
        </div>
      ) : (
        <div className="flex flex-col gap-6 max-w-2xl">
          <section className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Video size={16} className="text-orange-500" />
              <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Link padrão do Meet</h2>
            </div>
            <p className="text-xs text-gray-500">
              Usado como sugestão ao agendar uma entrega — pode ser trocado por evento, se precisar.
            </p>
            <div className="flex gap-2">
              <Input
                value={meetLink}
                onChange={(e) => setMeetLink(e.target.value)}
                placeholder="https://meet.google.com/xxx-yyyy-zzz"
                className="flex-1"
              />
              <Button onClick={handleSaveMeetLink} loading={savingMeet}>
                <Save size={14} /> Salvar
              </Button>
            </div>
          </section>

          <section className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <MessageSquare size={16} className="text-orange-500" />
              <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">Mensagens automáticas</h2>
            </div>
            <p className="text-xs text-gray-500">
              Textos usados pelo botão "Copiar mensagem ao cliente" — nenhuma mensagem é enviada automaticamente, sempre é você quem copia e cola. Placeholders disponíveis: <span className="font-mono">{PLACEHOLDER_LEGEND}</span>
            </p>

            {templates.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhum template cadastrado ainda.</p>
            ) : (
              templates.map((t) => (
                <div key={t.key} className="flex flex-col gap-2 border-t border-gray-100 dark:border-gray-800 pt-4 first:border-0 first:pt-0">
                  <Input
                    label="Nome"
                    value={drafts[t.key]?.label ?? ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [t.key]: { ...d[t.key], label: e.target.value } }))}
                  />
                  <Textarea
                    label="Texto da mensagem"
                    rows={4}
                    value={drafts[t.key]?.body ?? ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [t.key]: { ...d[t.key], body: e.target.value } }))}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    className="self-start"
                    onClick={() => handleSaveTemplate(t.key)}
                    loading={savingKey === t.key}
                  >
                    <Save size={14} /> Salvar mensagem
                  </Button>
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </SuperAdminLayout>
  )
}
