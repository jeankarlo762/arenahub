import { Plus, X } from 'lucide-react'
import { Input } from '../../components/ui/Input'
import { Textarea } from '../../components/ui/Textarea'
import { Button } from '../../components/ui/Button'
import type { LandingTestimonial } from '../../types/landingPage'

const MAX_TESTIMONIALS = 6

interface TestimonialsFieldProps {
  items: LandingTestimonial[]
  onChange: (items: LandingTestimonial[]) => void
}

export function TestimonialsField({ items, onChange }: TestimonialsFieldProps) {
  function update(index: number, patch: Partial<LandingTestimonial>) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function remove(index: number) {
    onChange(items.filter((_, i) => i !== index))
  }

  function add() {
    onChange([...items, { text: '', author: '' }])
  }

  return (
    <div className="flex flex-col gap-4">
      {items.map((item, i) => (
        <div key={i} className="flex flex-col gap-2 border border-gray-100 dark:border-gray-800 rounded-lg p-3">
          <div className="flex items-start gap-2">
            <div className="flex-1 flex flex-col gap-2">
              <Textarea rows={2} label="Depoimento" value={item.text} onChange={(e) => update(i, { text: e.target.value })} placeholder="Escreva o depoimento do cliente..." />
              <Input label="Nome / referência" value={item.author} onChange={(e) => update(i, { author: e.target.value })} placeholder="Ex: Cliente, 2x por semana" />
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

      {items.length < MAX_TESTIMONIALS && (
        <Button type="button" variant="secondary" size="sm" onClick={add}>
          <Plus size={15} /> Adicionar depoimento
        </Button>
      )}
    </div>
  )
}
