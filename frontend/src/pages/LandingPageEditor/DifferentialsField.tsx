import { Plus, X } from 'lucide-react'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import type { LandingDifferential } from '../../types/landingPage'

const MAX_DIFFERENTIALS = 6

interface DifferentialsFieldProps {
  items: LandingDifferential[]
  onChange: (items: LandingDifferential[]) => void
}

export function DifferentialsField({ items, onChange }: DifferentialsFieldProps) {
  function update(index: number, patch: Partial<LandingDifferential>) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function remove(index: number) {
    onChange(items.filter((_, i) => i !== index))
  }

  function add() {
    onChange([...items, { title: '', description: '' }])
  }

  return (
    <div className="flex flex-col gap-4">
      {items.map((item, i) => (
        <div key={i} className="flex flex-col gap-2 border border-gray-100 dark:border-gray-800 rounded-lg p-3">
          <div className="flex items-start gap-2">
            <div className="flex-1 flex flex-col gap-2">
              <Input label="Título" value={item.title} onChange={(e) => update(i, { title: e.target.value })} placeholder="Ex: Quadra coberta" />
              <Input label="Descrição" value={item.description} onChange={(e) => update(i, { description: e.target.value })} placeholder="Ex: Jogue com chuva ou sol forte" />
            </div>
            <button
              type="button"
              onClick={() => remove(i)}
              className="mt-6 w-7 h-7 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950 flex items-center justify-center shrink-0 transition-colors"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      ))}

      {items.length < MAX_DIFFERENTIALS && (
        <Button type="button" variant="secondary" size="sm" onClick={add}>
          <Plus size={15} /> Adicionar diferencial
        </Button>
      )}
    </div>
  )
}
