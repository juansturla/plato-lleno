/** The checkbox to accept the privacy policy (and the terms, for shelters) before sending. */
export default function Consent({ what, checked, onChange, error }: {
  what: 'application' | 'shelter'; checked: boolean; onChange: (checked: boolean) => void; error: string
}) {
  const link = (href: string, text: string) =>
    <a className="font-semibold text-leaf underline" href={href} target="_blank" rel="noreferrer">{text}</a>
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-leaf" checked={checked} onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined} aria-describedby={error ? `consent-${what}-error` : undefined} />
        <span>
          {what === 'application'
            ? <>Acepto la {link('#/privacidad', 'política de privacidad')} y que el refugio vea mis datos para contactarme.</>
            : <>Acepto los {link('#/terminos', 'términos de uso')} y la {link('#/privacidad', 'política de privacidad')}.</>}
        </span>
      </label>
      {error && <p id={`consent-${what}-error`} className="mt-1 text-sm font-semibold text-alert">{error}</p>}
    </div>
  )
}
