interface ToggleProps {
  checked: boolean
  onChange: () => void
  label: string
}

/** Toggle 40x24 do Redesign A: ligado = primária, desligado = surface-hover. */
export function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={onChange}
      className={`relative w-10 h-6 rounded-full shrink-0 border border-border transition-colors ${
        checked ? 'bg-primary-500 border-primary-500' : 'bg-surface-hover'
      }`}
    >
      <span
        className={`absolute top-[2px] left-[2px] w-[18px] h-[18px] rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  )
}
