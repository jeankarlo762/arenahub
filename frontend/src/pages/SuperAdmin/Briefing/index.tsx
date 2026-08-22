import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import {
  Plus, Pencil, Trash2, ChevronUp, ChevronDown, CheckCircle2, XCircle, ClipboardList, ListChecks,
} from 'lucide-react'
import { SuperAdminLayout } from '../SuperAdminLayout'
import { Spinner } from '../../../components/ui/Spinner'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Badge } from '../../../components/ui/Badge'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { cn } from '../../../utils/cn'
import { errMsg } from '../../../utils/apiError'
import * as briefingApi from '../../../api/briefing.api'
import {
  BriefingField, BriefingTemplate, BriefingTemplateType, CreateBriefingFieldInput, CreateBriefingTemplateInput,
  parseFieldOptions,
} from '../../../api/briefing.api'
import { FieldFormModal, FIELD_TYPE_LABELS, SPECIAL_FIELD_TYPES } from './FieldFormModal'
import { CreateTemplateModal } from './CreateTemplateModal'

const TABS: { key: BriefingTemplateType; label: string; hint: string }[] = [
  { key: 'CADASTRO', label: 'Cadastro', hint: 'Dados básicos preenchidos pelo lead logo no início do funil.' },
  { key: 'TECNICO', label: 'Técnico', hint: 'Briefing completo (quadras, horários, taxas, bar) que alimenta o provisionamento da arena.' },
]

const SPECIAL_SET = new Set(SPECIAL_FIELD_TYPES)

function FieldRow({ field, index, total, onMoveUp, onMoveDown, onEdit, onDelete }: {
  field: BriefingField
  index: number
  total: number
  onMoveUp: () => void
  onMoveDown: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const options = parseFieldOptions(field)
  return (
    <div className="flex items-start gap-3 rounded-lg border border-gray-200 dark:border-gray-700 p-3">
      <div className="flex flex-col gap-0.5 shrink-0 pt-0.5">
        <button
          onClick={onMoveUp}
          disabled={index === 0}
          className="rounded p-0.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Mover para cima"
        >
          <ChevronUp size={14} />
        </button>
        <button
          onClick={onMoveDown}
          disabled={index === total - 1}
          className="rounded p-0.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Mover para baixo"
        >
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{field.label}</p>
          <Badge label={FIELD_TYPE_LABELS[field.fieldType]} variant={SPECIAL_SET.has(field.fieldType) ? 'purple' : 'gray'} />
          {field.required && <Badge label="Obrigatório" variant="orange" />}
        </div>
        {field.helpText && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{field.helpText}</p>}
        {options.length > 0 && (
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Opções: {options.join(', ')}</p>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button onClick={onEdit} className="rounded-lg p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800" title="Editar campo">
          <Pencil size={14} />
        </button>
        <button onClick={onDelete} className="rounded-lg p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" title="Excluir campo">
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  )
}

export default function BriefingPage() {
  const [templates, setTemplates] = useState<BriefingTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<BriefingTemplateType>('CADASTRO')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [fieldModal, setFieldModal] = useState<{ template: BriefingTemplate; field: BriefingField | null } | null>(null)
  const [deleteFieldTarget, setDeleteFieldTarget] = useState<{ template: BriefingTemplate; field: BriefingField } | null>(null)
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<BriefingTemplate | null>(null)
  const [actionBusy, setActionBusy] = useState(false)

  async function load() {
    setLoading(true)
    try {
      setTemplates(await briefingApi.listTemplates())
    } catch {
      toast.error('Erro ao carregar os templates de briefing')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  function updateTemplateInList(updated: BriefingTemplate) {
    setTemplates((prev) => {
      const exists = prev.some((t) => t.id === updated.id)
      return exists ? prev.map((t) => (t.id === updated.id ? updated : t)) : [updated, ...prev]
    })
  }

  async function handleCreateTemplate(input: CreateBriefingTemplateInput) {
    const created = await briefingApi.createTemplate(input)
    updateTemplateInList(created)
    setCreateModalOpen(false)
    toast.success('Template criado — monte os campos e ative quando estiver pronto')
  }

  async function handleSetActive(template: BriefingTemplate, active: boolean) {
    setBusyId(template.id)
    try {
      const updated = await briefingApi.setTemplateActive(template.id, active)
      setTemplates((prev) => prev.map((t) => {
        if (t.id === updated.id) return updated
        if (active && t.type === updated.type) return { ...t, active: false }
        return t
      }))
      toast.success(active ? 'Template ativado' : 'Template desativado')
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao atualizar o template')
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmDeleteTemplate() {
    if (!deleteTemplateTarget) return
    setActionBusy(true)
    try {
      await briefingApi.deleteTemplate(deleteTemplateTarget.id)
      setTemplates((prev) => prev.filter((t) => t.id !== deleteTemplateTarget.id))
      toast.success('Template excluído')
      setDeleteTemplateTarget(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao excluir template')
    } finally {
      setActionBusy(false)
    }
  }

  function applyField(templateId: string, field: BriefingField) {
    setTemplates((prev) => prev.map((t) => {
      if (t.id !== templateId) return t
      const exists = t.fields.some((f) => f.id === field.id)
      const fields = exists
        ? t.fields.map((f) => (f.id === field.id ? field : f))
        : [...t.fields, field].sort((a, b) => a.position - b.position)
      return { ...t, fields }
    }))
  }

  async function handleFieldSubmit(input: CreateBriefingFieldInput) {
    if (!fieldModal) return
    const { template, field } = fieldModal
    const saved = field
      ? await briefingApi.updateField(field.id, input)
      : await briefingApi.addField(template.id, input)
    applyField(template.id, saved)
    setFieldModal(null)
    toast.success(field ? 'Campo atualizado' : 'Campo adicionado')
  }

  async function handleConfirmDeleteField() {
    if (!deleteFieldTarget) return
    setActionBusy(true)
    try {
      await briefingApi.deleteField(deleteFieldTarget.field.id)
      setTemplates((prev) => prev.map((t) => (
        t.id === deleteFieldTarget.template.id
          ? { ...t, fields: t.fields.filter((f) => f.id !== deleteFieldTarget.field.id) }
          : t
      )))
      toast.success('Campo removido')
      setDeleteFieldTarget(null)
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao remover campo')
    } finally {
      setActionBusy(false)
    }
  }

  async function moveField(template: BriefingTemplate, field: BriefingField, direction: 'up' | 'down') {
    const fields = template.fields
    const idx = fields.findIndex((f) => f.id === field.id)
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1
    if (idx < 0 || swapIdx < 0 || swapIdx >= fields.length) return
    const ids = fields.map((f) => f.id)
    ;[ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]]
    try {
      updateTemplateInList(await briefingApi.reorderFields(template.id, ids))
    } catch (err) {
      toast.error(errMsg(err) ?? 'Erro ao reordenar campos')
    }
  }

  const currentTab = TABS.find((t) => t.key === activeTab)!
  const templatesOfType = templates.filter((t) => t.type === activeTab)
  const activeTemplate = templatesOfType.find((t) => t.active) ?? null
  const inactiveTemplates = templatesOfType.filter((t) => !t.active)

  return (
    <SuperAdminLayout
      title="Briefing"
      subtitle="Monte os formulários de briefing (Cadastro e Técnico) preenchidos pelo lead via link público"
    >
      <div className="flex gap-1 mb-6 border-b border-gray-200 dark:border-gray-700">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={cn(
              'px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
              activeTab === t.key
                ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-gray-400 dark:text-gray-500 -mt-3 mb-5">{currentTab.hint}</p>

      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3">
          <Spinner size="md" />
          <span className="text-sm text-gray-400">Carregando templates...</span>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {activeTemplate ? (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{activeTemplate.name}</h2>
                    <Badge label="Ativo" variant="green" />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{activeTemplate.fields.length} campo(s)</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setFieldModal({ template: activeTemplate, field: null })}>
                    <Plus size={14} /> Adicionar campo
                  </Button>
                  <Button
                    variant="secondary" size="sm"
                    loading={busyId === activeTemplate.id}
                    onClick={() => handleSetActive(activeTemplate, false)}
                  >
                    <XCircle size={14} /> Desativar
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => setDeleteTemplateTarget(activeTemplate)}>
                    <Trash2 size={14} /> Excluir
                  </Button>
                </div>
              </div>

              {activeTemplate.fields.length === 0 ? (
                <EmptyState
                  icon={<ListChecks size={36} />}
                  title="Nenhum campo neste template ainda"
                  description="Adicione ao menos um campo para que o lead tenha o que preencher no link público."
                  action={{ label: 'Adicionar campo', onClick: () => setFieldModal({ template: activeTemplate, field: null }) }}
                />
              ) : (
                <div className="flex flex-col gap-2">
                  {activeTemplate.fields.map((field, idx) => (
                    <FieldRow
                      key={field.id}
                      field={field}
                      index={idx}
                      total={activeTemplate.fields.length}
                      onMoveUp={() => moveField(activeTemplate, field, 'up')}
                      onMoveDown={() => moveField(activeTemplate, field, 'down')}
                      onEdit={() => setFieldModal({ template: activeTemplate, field })}
                      onDelete={() => setDeleteFieldTarget({ template: activeTemplate, field })}
                    />
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <Card>
              <EmptyState
                icon={<ClipboardList size={40} />}
                title="Nenhum template ativo"
                description={`Crie um template de ${currentTab.label.toLowerCase()} para gerar o link público de briefing.`}
                action={{ label: 'Criar novo template', onClick: () => setCreateModalOpen(true) }}
              />
            </Card>
          )}

          {inactiveTemplates.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                Outros templates ({inactiveTemplates.length}) — inativos
              </p>
              <div className="flex flex-col gap-2">
                {inactiveTemplates.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">{t.name}</p>
                      <p className="text-xs text-gray-400">{t.fields.length} campo(s)</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button variant="secondary" size="sm" loading={busyId === t.id} onClick={() => handleSetActive(t, true)}>
                        <CheckCircle2 size={14} /> Ativar
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleteTemplateTarget(t)}>
                        <Trash2 size={14} className="text-red-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {!activeTemplate && (
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => setCreateModalOpen(true)}>
                  <Plus size={14} /> Criar novo template
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <CreateTemplateModal
        open={createModalOpen}
        defaultType={activeTab}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={handleCreateTemplate}
      />

      {fieldModal && (
        <FieldFormModal
          open={!!fieldModal}
          field={fieldModal.field}
          templateType={fieldModal.template.type}
          onClose={() => setFieldModal(null)}
          onSubmit={handleFieldSubmit}
        />
      )}

      <ConfirmDialog
        open={!!deleteFieldTarget}
        onClose={() => setDeleteFieldTarget(null)}
        onConfirm={handleConfirmDeleteField}
        title="Excluir campo"
        message={`Excluir o campo "${deleteFieldTarget?.field.label}"? Essa ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        loading={actionBusy}
      />

      <ConfirmDialog
        open={!!deleteTemplateTarget}
        onClose={() => setDeleteTemplateTarget(null)}
        onConfirm={handleConfirmDeleteTemplate}
        title="Excluir template"
        message={`Excluir o template "${deleteTemplateTarget?.name}" e todos os seus campos? Templates com respostas de leads vinculadas não podem ser excluídos.`}
        confirmLabel="Excluir"
        loading={actionBusy}
      />
    </SuperAdminLayout>
  )
}
