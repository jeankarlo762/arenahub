import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Settings2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { CourtForm } from '../Courts/CourtForm'
import { CourtSettingsModal } from '../Courts/CourtSettingsModal'
import { CourtManageModal } from '../Courts/CourtManageModal'
import { CourtDeleteConfirmModal } from '../Courts/CourtDeleteConfirmModal'
import type { Court } from '../../types/court'
import * as courtsApi from '../../api/courts.api'
import { errMsg } from '../../utils/apiError'

/**
 * Full court management (create, edit, schedules, activate/deactivate).
 * Lives in Configurações — the Quadras page is now operational-only.
 */
export function CourtsManageSection({ onChange }: { onChange?: () => void }) {
  const [courts, setCourts] = useState<Court[]>([])
  const [manageOpen, setManageOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [deactivateOpen, setDeactivateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [selected, setSelected] = useState<Court | null>(null)
  const [deactivating, setDeactivating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [activating, setActivating] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setCourts(await courtsApi.listCourts())
    } catch {
      toast.error('Erro ao carregar quadras')
    }
  }, [])

  // Recarrega esta seção E notifica o parent (pra outras seções, ex: preços, atualizarem).
  const reloadAll = useCallback(async () => {
    await load()
    onChange?.()
  }, [load, onChange])

  useEffect(() => { load() }, [load])

  async function handleActivate(court: Court) {
    setActivating(court.id)
    try {
      await courtsApi.activateCourt(court.id)
      toast.success(`${court.name} ativada`)
      reloadAll()
    } catch {
      toast.error('Erro ao ativar quadra')
    } finally {
      setActivating(null)
    }
  }

  async function handleDeactivate() {
    if (!selected) return
    setDeactivating(true)
    try {
      await courtsApi.deactivateCourt(selected.id)
      toast.success('Quadra desativada')
      setDeactivateOpen(false)
      reloadAll()
    } catch {
      toast.error('Erro ao desativar')
    } finally {
      setDeactivating(false)
    }
  }

  async function handleDelete() {
    if (!selected) return
    setDeleting(true)
    try {
      await courtsApi.deleteCourtPermanently(selected.id)
      toast.success('Quadra excluída')
      setDeleteOpen(false)
      reloadAll()
    } catch (err) {
      // 409 = quadra com histórico (agendamento/locação/torneio) — mensagem
      // do backend já explica exatamente o que bloqueou.
      toast.error(errMsg(err) ?? 'Erro ao excluir quadra')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5 flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Gerenciar quadras</p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Crie, edite, configure horários e ative/desative suas quadras.</p>
      </div>
      <Button variant="secondary" onClick={() => setManageOpen(true)}>
        <Settings2 size={16} /> Configurar Quadras
      </Button>

      <CourtManageModal
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        courts={courts}
        activatingId={activating}
        onNew={() => { setSelected(null); setFormOpen(true) }}
        onEdit={(court) => { setSelected(court); setFormOpen(true) }}
        onConfigure={(court) => { setSelected(court); setSettingsOpen(true) }}
        onActivate={handleActivate}
        onDeactivate={(court) => { setSelected(court); setDeactivateOpen(true) }}
        onDelete={(court) => { setSelected(court); setDeleteOpen(true) }}
      />

      <CourtForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSuccess={reloadAll}
        court={selected ?? undefined}
      />

      {selected && (
        <CourtSettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          court={selected}
          onSuccess={reloadAll}
        />
      )}

      <ConfirmDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={handleDeactivate}
        title="Desativar quadra"
        message={`Deseja desativar "${selected?.name}"? Agendamentos existentes não serão cancelados.`}
        confirmLabel="Desativar"
        loading={deactivating}
      />

      <CourtDeleteConfirmModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        court={selected}
        loading={deleting}
      />
    </div>
  )
}
