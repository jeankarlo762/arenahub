import { useState, useEffect } from 'react'
import { Trash2, Info } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import type { Court } from '../../types/court'

interface CourtDeleteConfirmModalProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  court: Court | null
  loading: boolean
}

// Exclusão "do ponto de vista do cliente": a quadra some de toda tela, lista
// e do link público, mas a linha no banco continua existindo — agendamentos,
// locações e torneios já registrados não são apagados nem afetados.
export function CourtDeleteConfirmModal({ open, onClose, onConfirm, court, loading }: CourtDeleteConfirmModalProps) {
  const [confirmText, setConfirmText] = useState('')

  useEffect(() => { if (open) setConfirmText('') }, [open])

  if (!court) return null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Excluir quadra permanentemente"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button variant="danger" onClick={onConfirm} loading={loading} disabled={confirmText !== court.name}>
            <Trash2 size={14} /> Confirmar exclusão
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2 p-3 bg-tone-sky-bg border border-border rounded-xl">
          <Info size={16} className="text-tone-sky-fg shrink-0 mt-0.5" />
          <p className="text-xs text-tone-sky-fg">
            <strong>"{court.name}"</strong> vai sumir de todas as telas e do link público, inclusive se já tiver
            agendamentos, locações ou torneios — nada disso é apagado, continua registrado normalmente nos
            relatórios e no histórico do cliente.
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-fg-muted">
            Digite <strong>{court.name}</strong> para confirmar
          </label>
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={court.name}
            className="w-full rounded-lg border border-border bg-surface text-fg px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500/30 outline-none"
          />
        </div>
      </div>
    </Modal>
  )
}
