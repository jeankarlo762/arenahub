import { useState, useEffect } from 'react'
import { Trash2, AlertTriangle } from 'lucide-react'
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

// Exclusão permanente — o backend recusa (409) se a quadra já tiver
// agendamento, locação ou torneio registrado, então digitar o nome aqui só
// confirma a intenção; a segurança de verdade (não apagar histórico) é
// garantida no servidor.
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
        <div className="flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-xl">
          <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
          <p className="text-xs text-red-700 dark:text-red-400">
            Ação permanente, não pode ser desfeita. Só funciona se <strong>"{court.name}"</strong> nunca teve
            agendamento, locação ou torneio registrado — havendo qualquer histórico, a exclusão é recusada e você
            deve desativar a quadra em vez disso.
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500 dark:text-gray-400">
            Digite <strong>{court.name}</strong> para confirmar
          </label>
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={court.name}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm focus:border-red-400 focus:ring-1 focus:ring-red-200 outline-none"
          />
        </div>
      </div>
    </Modal>
  )
}
