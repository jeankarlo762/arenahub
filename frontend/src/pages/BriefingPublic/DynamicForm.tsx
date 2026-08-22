import { useState } from 'react'
import { ChevronLeft, Plus, Trash2, CheckCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { Select } from '../../components/ui/Select'
import { cn } from '../../utils/cn'
import {
  BriefingTemplate, BriefingField, BriefingAnswers,
  BriefingCourtItem, BriefingBusinessHourItem, BriefingPaymentFeeItem, BriefingBarProductItem,
  BriefingPaymentMethod,
} from '../../types/briefing'

const DAY_NAMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
const PAYMENT_METHODS: BriefingPaymentMethod[] = ['CASH', 'CREDIT_CARD', 'DEBIT_CARD', 'PIX', 'TRANSFER']
const METHOD_LABELS: Record<BriefingPaymentMethod, string> = {
  CASH: 'Dinheiro', CREDIT_CARD: 'Cartão de Crédito', DEBIT_CARD: 'Cartão de Débito', PIX: 'PIX', TRANSFER: 'Transferência',
}

function parseOptions(field: BriefingField): string[] {
  if (!field.options) return []
  try {
    const parsed = JSON.parse(field.options)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

function defaultBusinessHours(): BriefingBusinessHourItem[] {
  return Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, openTime: '08:00', closeTime: '22:00', active: true }))
}

function defaultPaymentFees(): BriefingPaymentFeeItem[] {
  return PAYMENT_METHODS.map((method) => ({ method, feePercent: 0 }))
}

function buildInitialValues(template: BriefingTemplate): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const field of template.fields) {
    switch (field.fieldType) {
      case 'MULTISELECT': values[field.id] = []; break
      case 'BOOLEAN': values[field.id] = undefined; break
      case 'COURTS_LIST': values[field.id] = [{ name: '', type: '', pricePerSlot: 0, slotMinutes: 60 }] as BriefingCourtItem[]; break
      case 'BAR_PRODUCTS': values[field.id] = [] as BriefingBarProductItem[]; break
      case 'BUSINESS_HOURS': values[field.id] = defaultBusinessHours(); break
      case 'PAYMENT_FEES': values[field.id] = defaultPaymentFees(); break
      default: values[field.id] = ''
    }
  }
  return values
}

function validCourtRow(c: BriefingCourtItem): boolean {
  return !!c.name?.trim() && !!c.type?.trim() && Number(c.pricePerSlot) >= 0 && Number(c.slotMinutes) > 0
}

function validProductRow(p: BriefingBarProductItem): boolean {
  return !!p.name?.trim() && Number(p.price) > 0
}

function isRequiredFilled(field: BriefingField, value: unknown): boolean {
  switch (field.fieldType) {
    case 'TEXT':
    case 'TEXTAREA':
      return typeof value === 'string' && value.trim().length > 0
    case 'NUMBER':
      return typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))
    case 'SELECT':
      return typeof value === 'string' && value !== ''
    case 'MULTISELECT':
      return Array.isArray(value) && value.length > 0
    case 'BOOLEAN':
      return value === true || value === false
    case 'DATE':
      return typeof value === 'string' && value !== ''
    case 'COURTS_LIST':
      return Array.isArray(value) && (value as BriefingCourtItem[]).some(validCourtRow)
    case 'BAR_PRODUCTS':
      return Array.isArray(value) && (value as BriefingBarProductItem[]).some(validProductRow)
    case 'BUSINESS_HOURS':
    case 'PAYMENT_FEES':
      return true // grade fixa — sempre considerada preenchida
    default:
      return true
  }
}

// Monta o payload final { [fieldId]: valor } no mesmo shape esperado pelo
// backend (submitBriefingSchema + validateFieldValue em briefing.service.ts).
// Campos vazios/opcionais não entram no objeto.
function buildAnswers(template: BriefingTemplate, values: Record<string, unknown>): BriefingAnswers {
  const answers: BriefingAnswers = {}
  for (const field of template.fields) {
    const raw = values[field.id]
    switch (field.fieldType) {
      case 'TEXT':
      case 'TEXTAREA': {
        const v = typeof raw === 'string' ? raw.trim() : ''
        if (v) answers[field.id] = v
        break
      }
      case 'NUMBER': {
        if (typeof raw === 'string' && raw.trim() !== '') {
          const n = Number(raw)
          if (!Number.isNaN(n)) answers[field.id] = n
        }
        break
      }
      case 'SELECT': {
        if (typeof raw === 'string' && raw) answers[field.id] = raw
        break
      }
      case 'MULTISELECT': {
        if (Array.isArray(raw) && raw.length > 0) answers[field.id] = raw as string[]
        break
      }
      case 'BOOLEAN': {
        if (raw === true || raw === false) answers[field.id] = raw
        break
      }
      case 'DATE': {
        if (typeof raw === 'string' && raw) answers[field.id] = raw
        break
      }
      case 'COURTS_LIST': {
        const rows = ((raw as BriefingCourtItem[]) ?? []).filter(validCourtRow).map((c) => ({
          name: c.name.trim(),
          type: c.type.trim(),
          pricePerSlot: Number(c.pricePerSlot) || 0,
          slotMinutes: Number(c.slotMinutes) || 60,
          ...(c.capacity !== undefined && c.capacity !== null && String(c.capacity) !== '' ? { capacity: Number(c.capacity) } : {}),
        }))
        if (rows.length > 0) answers[field.id] = rows
        break
      }
      case 'BAR_PRODUCTS': {
        const rows = ((raw as BriefingBarProductItem[]) ?? []).filter(validProductRow).map((p) => ({
          name: p.name.trim(),
          price: Number(p.price) || 0,
          costPrice: Number(p.costPrice) || 0,
          ...(p.category && p.category.trim() ? { category: p.category.trim() } : {}),
        }))
        if (rows.length > 0) answers[field.id] = rows
        break
      }
      case 'BUSINESS_HOURS': {
        answers[field.id] = (raw as BriefingBusinessHourItem[]) ?? defaultBusinessHours()
        break
      }
      case 'PAYMENT_FEES': {
        const rows = ((raw as BriefingPaymentFeeItem[]) ?? defaultPaymentFees()).map((f) => ({
          method: f.method,
          feePercent: Number(f.feePercent) || 0,
        }))
        answers[field.id] = rows
        break
      }
    }
  }
  return answers
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 self-start rounded-full border border-gray-200 bg-white pl-2 pr-3.5 py-2 text-sm font-semibold text-gray-600 shadow-sm transition-all hover:border-orange-300 hover:text-orange-600 hover:shadow active:scale-95"
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gray-100 text-gray-500">
        <ChevronLeft size={14} />
      </span>
      Voltar
    </button>
  )
}

function MultiSelectField({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  function toggle(opt: string) {
    onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt])
  }
  if (options.length === 0) {
    return <p className="text-xs text-gray-400">Nenhuma opção configurada para este campo.</p>
  }
  return (
    <div className="flex flex-col gap-2">
      {options.map((opt) => (
        <label key={opt} className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={value.includes(opt)}
            onChange={() => toggle(opt)}
            className="w-4 h-4 rounded border-gray-300 accent-orange-500 shrink-0"
          />
          <span className="text-sm text-gray-700">{opt}</span>
        </label>
      ))}
    </div>
  )
}

function BooleanField({ value, onChange }: { value: boolean | undefined; onChange: (v: boolean) => void }) {
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => onChange(true)}
        className={cn(
          'flex-1 py-2 rounded-lg border text-sm font-medium transition-colors',
          value === true ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white border-gray-300 text-gray-600 hover:border-orange-300',
        )}
      >
        Sim
      </button>
      <button
        type="button"
        onClick={() => onChange(false)}
        className={cn(
          'flex-1 py-2 rounded-lg border text-sm font-medium transition-colors',
          value === false ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white border-gray-300 text-gray-600 hover:border-orange-300',
        )}
      >
        Não
      </button>
    </div>
  )
}

function CourtsListField({ value, onChange }: { value: BriefingCourtItem[]; onChange: (v: BriefingCourtItem[]) => void }) {
  function update(idx: number, patch: Partial<BriefingCourtItem>) {
    onChange(value.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }
  function add() {
    onChange([...value, { name: '', type: '', pricePerSlot: 0, slotMinutes: 60 }])
  }
  function remove(idx: number) {
    onChange(value.filter((_, i) => i !== idx))
  }
  return (
    <div className="flex flex-col gap-2">
      {value.map((c, idx) => (
        <div key={idx} className="flex flex-col gap-2 p-3 rounded-xl bg-gray-50 border border-gray-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400">Quadra {idx + 1}</span>
            {value.length > 1 && (
              <button type="button" onClick={() => remove(idx)} className="text-gray-400 hover:text-red-600" title="Remover quadra">
                <Trash2 size={15} />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label="Nome" value={c.name} onChange={(e) => update(idx, { name: e.target.value })} placeholder="Quadra 1" />
            <Input label="Tipo" value={c.type} onChange={(e) => update(idx, { type: e.target.value })} placeholder="Society, Beach Tennis..." />
            <Input label="Preço por horário (R$)" type="number" min={0} step="0.01" value={c.pricePerSlot} onChange={(e) => update(idx, { pricePerSlot: Number(e.target.value) })} />
            <Input label="Duração do horário (min)" type="number" min={1} value={c.slotMinutes} onChange={(e) => update(idx, { slotMinutes: Number(e.target.value) })} />
            <div className="col-span-2">
              <Input
                label="Capacidade (opcional)"
                type="number"
                min={1}
                value={c.capacity ?? ''}
                onChange={(e) => update(idx, { capacity: e.target.value === '' ? undefined : Number(e.target.value) })}
              />
            </div>
          </div>
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" onClick={add} className="self-start"><Plus size={14} /> Adicionar quadra</Button>
    </div>
  )
}

function BusinessHoursField({ value, onChange }: { value: BriefingBusinessHourItem[]; onChange: (v: BriefingBusinessHourItem[]) => void }) {
  function update(day: number, patch: Partial<BriefingBusinessHourItem>) {
    onChange(value.map((h) => (h.dayOfWeek === day ? { ...h, ...patch } : h)))
  }
  return (
    <div className="flex flex-col gap-2">
      {value.map((h) => (
        <div key={h.dayOfWeek} className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-200 flex-wrap">
          <label className="flex items-center gap-2 w-36 shrink-0 cursor-pointer">
            <input type="checkbox" checked={h.active} onChange={(e) => update(h.dayOfWeek, { active: e.target.checked })} className="w-4 h-4 rounded accent-orange-500" />
            <span className="text-sm text-gray-700">{DAY_NAMES[h.dayOfWeek]}</span>
          </label>
          {h.active ? (
            <div className="flex items-center gap-2">
              <input type="time" value={h.openTime} onChange={(e) => update(h.dayOfWeek, { openTime: e.target.value })} className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm" />
              <span className="text-gray-400 text-sm">até</span>
              <input type="time" value={h.closeTime} onChange={(e) => update(h.dayOfWeek, { closeTime: e.target.value })} className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm" />
            </div>
          ) : (
            <span className="text-xs text-gray-400">Fechado</span>
          )}
        </div>
      ))}
    </div>
  )
}

function PaymentFeesField({ value, onChange }: { value: BriefingPaymentFeeItem[]; onChange: (v: BriefingPaymentFeeItem[]) => void }) {
  function update(method: string, feePercent: number) {
    onChange(value.map((f) => (f.method === method ? { ...f, feePercent } : f)))
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {value.map((f) => (
        <div key={f.method} className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-gray-200">
          <span className="text-sm text-gray-700">{METHOD_LABELS[f.method]}</span>
          <div className="relative w-24">
            <input
              type="number" min={0} max={100} step={0.1}
              value={f.feePercent}
              onChange={(e) => update(f.method, Number(e.target.value))}
              className="w-full pr-6 py-1.5 pl-2 text-sm rounded-lg border border-gray-300 bg-white text-right"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">%</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function BarProductsField({ value, onChange }: { value: BriefingBarProductItem[]; onChange: (v: BriefingBarProductItem[]) => void }) {
  function update(idx: number, patch: Partial<BriefingBarProductItem>) {
    onChange(value.map((p, i) => (i === idx ? { ...p, ...patch } : p)))
  }
  function add() {
    onChange([...value, { name: '', price: 0, costPrice: 0 }])
  }
  function remove(idx: number) {
    onChange(value.filter((_, i) => i !== idx))
  }
  return (
    <div className="flex flex-col gap-2">
      {value.map((p, idx) => (
        <div key={idx} className="flex flex-col gap-2 p-3 rounded-xl bg-gray-50 border border-gray-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400">Produto {idx + 1}</span>
            <button type="button" onClick={() => remove(idx)} className="text-gray-400 hover:text-red-600" title="Remover produto">
              <Trash2 size={15} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label="Nome" value={p.name} onChange={(e) => update(idx, { name: e.target.value })} placeholder="Água mineral" />
            <Input label="Categoria (opcional)" value={p.category ?? ''} onChange={(e) => update(idx, { category: e.target.value || undefined })} placeholder="Bebidas" />
            <Input label="Preço de venda (R$)" type="number" min={0} step="0.01" value={p.price} onChange={(e) => update(idx, { price: Number(e.target.value) })} />
            <Input label="Custo (R$)" type="number" min={0} step="0.01" value={p.costPrice} onChange={(e) => update(idx, { costPrice: Number(e.target.value) })} />
          </div>
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" onClick={add} className="self-start"><Plus size={14} /> Adicionar produto</Button>
      {value.length === 0 && <p className="text-xs text-gray-400">Nenhum produto adicionado ainda (opcional).</p>}
    </div>
  )
}

function FieldRenderer({ field, value, error, onChange }: { field: BriefingField; value: unknown; error?: string; onChange: (v: unknown) => void }) {
  const options = parseOptions(field)

  return (
    <div className="flex flex-col gap-1.5">
      <div>
        <label className="text-sm font-semibold text-gray-800">
          {field.label}{field.required && <span className="text-orange-500"> *</span>}
        </label>
        {field.helpText && <p className="text-xs text-gray-400 mt-0.5">{field.helpText}</p>}
      </div>

      {field.fieldType === 'TEXT' && (
        <Input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Digite aqui" />
      )}
      {field.fieldType === 'TEXTAREA' && (
        <Textarea value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} rows={4} placeholder="Digite aqui" />
      )}
      {field.fieldType === 'NUMBER' && (
        <Input type="number" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="0" />
      )}
      {field.fieldType === 'SELECT' && (
        <Select
          options={options.map((o) => ({ value: o, label: o }))}
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Selecione..."
        />
      )}
      {field.fieldType === 'MULTISELECT' && (
        <MultiSelectField options={options} value={(value as string[]) ?? []} onChange={onChange} />
      )}
      {field.fieldType === 'BOOLEAN' && (
        <BooleanField value={value as boolean | undefined} onChange={onChange} />
      )}
      {field.fieldType === 'DATE' && (
        <Input type="date" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      )}
      {field.fieldType === 'COURTS_LIST' && (
        <CourtsListField value={(value as BriefingCourtItem[]) ?? []} onChange={onChange} />
      )}
      {field.fieldType === 'BUSINESS_HOURS' && (
        <BusinessHoursField value={(value as BriefingBusinessHourItem[]) ?? defaultBusinessHours()} onChange={onChange} />
      )}
      {field.fieldType === 'PAYMENT_FEES' && (
        <PaymentFeesField value={(value as BriefingPaymentFeeItem[]) ?? defaultPaymentFees()} onChange={onChange} />
      )}
      {field.fieldType === 'BAR_PRODUCTS' && (
        <BarProductsField value={(value as BriefingBarProductItem[]) ?? []} onChange={onChange} />
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}

interface DynamicFormProps {
  template: BriefingTemplate
  submitting: boolean
  onBack: () => void
  onSubmit: (answers: BriefingAnswers) => void
}

export function DynamicForm({ template, submitting, onBack, onSubmit }: DynamicFormProps) {
  const [values, setValues] = useState<Record<string, unknown>>(() => buildInitialValues(template))
  const [errors, setErrors] = useState<Record<string, string>>({})

  function setValue(fieldId: string, value: unknown) {
    setValues((prev) => ({ ...prev, [fieldId]: value }))
    setErrors((prev) => {
      if (!prev[fieldId]) return prev
      const next = { ...prev }
      delete next[fieldId]
      return next
    })
  }

  function handleSubmit() {
    const nextErrors: Record<string, string> = {}
    for (const field of template.fields) {
      if (field.required && !isRequiredFilled(field, values[field.id])) {
        nextErrors[field.id] = 'Campo obrigatório'
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      toast.error('Preencha os campos obrigatórios destacados')
      return
    }
    onSubmit(buildAnswers(template, values))
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      <BackButton onClick={onBack} />
      <h2 className="text-lg font-bold text-gray-800">{template.name}</h2>

      {template.fields.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-8">Este formulário ainda não tem perguntas configuradas.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {template.fields.map((field) => (
            <FieldRenderer
              key={field.id}
              field={field}
              value={values[field.id]}
              error={errors[field.id]}
              onChange={(v) => setValue(field.id, v)}
            />
          ))}
        </div>
      )}

      <Button
        size="lg"
        onClick={handleSubmit}
        loading={submitting}
        disabled={template.fields.length === 0}
        className="w-full rounded-2xl shadow-lg shadow-orange-500/30 active:scale-[0.98] transition-transform"
      >
        <CheckCircle size={18} /> Enviar respostas
      </Button>
    </div>
  )
}
