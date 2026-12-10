import './public.css'

// The pile, bottom row first, each from the middle out.
const PILE = [[7, 60, 85], [6, 70, 69], [5, 80, 54], [3, 100, 40]].flatMap(([n, x, y], row) =>
  Array.from({ length: n }, (_, i) => ({ x: x + i * 20, y: y + ((i * 7 + row) % 3) * 2 - 2 }))
    .sort((a, b) => Math.abs(a.x - 120) - Math.abs(b.x - 120)))
const BROWNS = ['#8a4b1f', '#a9622c', '#7a3f18']

type Props = {
  /** How full, 0 to 1. */
  fill: number
  /** When it changes, some food falls in. */
  dropKey?: string
  /** Food keeps falling. */
  pouring?: boolean
  className?: string
}

/** Decorative: always say the same thing in text next to it. */
export default function Bowl({ fill, dropKey, pouring = false, className = '' }: Props) {
  const shown = fill <= 0 ? 0 : Math.max(1, Math.round(Math.min(fill, 1) * PILE.length))
  return (
    <svg viewBox="0 0 240 150" className={`overflow-visible ${className}`} aria-hidden="true">
      <ellipse cx="120" cy="146" rx="92" ry="6" fill="#10312a" opacity="0.12" />
      <ellipse cx="120" cy="78" rx="98" ry="17" fill="#084434" />
      {PILE.slice(0, shown).map((k, i) => (
        <g key={i} className="pl-kibble" style={{ animationDelay: `${(i % 7) * 40}ms` }}>
          <circle cx={k.x} cy={k.y} r="12" fill={BROWNS[i % 3]} />
          <circle cx={k.x - 3} cy={k.y - 4} r="3" fill="#fff" opacity="0.18" />
        </g>
      ))}
      {(dropKey || pouring) && (
        <g key={dropKey}>
          {[96, 128, 112, 142, 120].map((x, i) => (
            <circle key={x} className={pouring ? 'pl-pour' : 'pl-drop'} style={{ animationDelay: `${i * 130}ms` }}
              cx={x} cy={62} r="10" fill={BROWNS[i % 3]} />
          ))}
        </g>
      )}
      <path d="M22 78 A98 17 0 0 0 218 78 L203 136 Q201 146 190 146 L50 146 Q39 146 37 136 Z" fill="#0f7a5a" />
      <path d="M22 78 A98 17 0 0 0 218 78" fill="none" stroke="#2f9b78" strokeWidth="5" strokeLinecap="round" />
      <g fill="#f2f7f4">
        <ellipse cx="120" cy="127" rx="12" ry="9" />
        <circle cx="103" cy="118" r="5" /><circle cx="113" cy="111" r="5.5" />
        <circle cx="127" cy="111" r="5.5" /><circle cx="137" cy="118" r="5" />
      </g>
    </svg>
  )
}
