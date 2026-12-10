import type { ReactElement } from 'react'
import { cloneElement } from 'react'

type Props = { label: string; name: string; error?: string; hint?: string; children: ReactElement<Record<string, unknown>> }

/** Label + control + error, wired together for screen readers. The child is the input, select or textarea. */
export default function Field({ label, name, error, hint, children }: Props) {
  const id = `f-${name}`
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      {cloneElement(children, {
        id, name, className: `field ${error ? 'border-alert' : ''}`,
        'aria-invalid': !!error, 'aria-describedby': described || undefined,
      })}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm font-semibold text-alert">{error}</p>}
    </div>
  )
}
