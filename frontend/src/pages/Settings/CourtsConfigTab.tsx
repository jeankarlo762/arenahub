import { useState, useEffect, useCallback, useRef } from 'react'
import { Pencil, Check, X, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { Spinner } from '../../components/ui/Spinner'
import type { Court } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import { formatCurrency } from '../../utils/format'

export function CourtsConfigTab({ reloadSignal }: { reloadSignal?: number }) {
  const [courts, setCourts] = useState<Court[]>([])
  const [loading, setLoading] = useState(true)

  const [nameEditing, setNameEditing] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [nameSaving, setNameSaving] = useState(false)
  const nameInputRef = useRef<HTMLInputElement>(null)


  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await courtsApi.listCourts()
      setCourts(data)
    } finally {
      setLoading(false)
    }
  }, [])

  // Recarrega ao montar E sempre que o sinal externo mudar (ex: nova quadra criada).
  useEffect(() => { load() }, [load, reloadSignal])

  useEffect(() => {
    if (nameEditing) setTimeout(() => nameInputRef.current?.focus(), 50)
  }, [nameEditing])

  function startNameEdit(court: Court, e: React.MouseEvent) {
    e.stopPropagation()
    setNameEditing(court.id)
    setNameDraft(court.name)
  }

  async function saveName() {
    if (!nameEditing) return
    const name = nameDraft.trim()
    if (!name) { toast.error('Nome não pode estar vazio'); return }
    setNameSaving(true)
    try {
      await courtsApi.updateCourt(nameEditing, { name })
      toast.success('Nome atualizado')
      setNameEditing(null)
      await load()
    } catch {
      toast.error('Erro ao salvar nome')
    } finally {
      setNameSaving(false)
    }
  }

  function cancelNameEdit(e?: React.MouseEvent) {
    e?.stopPropagation()
    setNameEditing(null)
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Cabeçalho com botão de atualizar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <p className="text-base font-bold italic text-fg">Quadras</p>
          <p className="text-xs text-fg-muted">Duração, valor e faixas de horário de cada quadra ficam em Configurações → Horários.</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-link border border-border hover:border-primary-500/40 rounded-lg px-3 py-1.5 transition-colors disabled:opacity-50"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" className="text-link" /></div>
      ) : courts.length === 0 ? (
        <p className="text-sm text-fg-muted text-center py-10">Nenhuma quadra cadastrada ainda.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {courts.map((court) => {
        const isNameEditing = nameEditing === court.id

        return (
          <div
            key={court.id}
            className="bg-surface rounded-xl border border-border"
          >
            <div className="w-full flex items-center gap-3 px-5 py-4 text-left">
              <div className="flex-1 min-w-0">
                {isNameEditing ? (
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      ref={nameInputRef}
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveName()
                        if (e.key === 'Escape') cancelNameEdit()
                      }}
                      className="flex-1 min-w-0 rounded-lg border border-primary-500 ring-1 ring-primary-500/30 px-3 py-1.5 text-sm font-medium text-fg bg-surface outline-none"
                    />
                    <button
                      onClick={saveName}
                      disabled={nameSaving}
                      className="p-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600 transition-colors disabled:opacity-50"
                    >
                      {nameSaving ? <Spinner size="sm" /> : <Check size={14} />}
                    </button>
                    <button
                      onClick={cancelNameEdit}
                      className="p-1.5 rounded-lg border border-border text-fg-muted hover:text-fg transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-fg truncate">{court.name}</span>
                      {!court.active && (
                        <span className="text-xs text-tone-red-fg bg-tone-red-bg px-2 py-0.5 rounded-full shrink-0">Inativa</span>
                      )}
                    </div>
                    {/* No celular o resumo de preço/duração vai pra 2ª linha (à direita só cabe tipo + ações). */}
                    <p className="text-xs text-fg-muted mt-0.5 sm:hidden">{formatCurrency(Number(court.pricePerSlot))} · {court.slotMinutes} min</p>
                  </>
                )}
              </div>

              {!isNameEditing && (
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-fg-muted bg-surface-hover px-2 py-0.5 rounded-full">{court.type}</span>
                  <span className="text-xs text-fg-muted hidden sm:inline">{formatCurrency(Number(court.pricePerSlot))} · {court.slotMinutes} min</span>
                  <button
                    onClick={(e) => startNameEdit(court, e)}
                    className="p-1.5 rounded-lg border border-border text-fg-muted hover:text-link hover:border-primary-500/40 transition-colors"
                    title="Editar nome da quadra"
                  >
                    <Pencil size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      })}
        </div>
      )}
    </div>
  )
}
