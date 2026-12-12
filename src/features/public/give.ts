// The donate form: how much, and what to say when it fails. The create-donation function checks it all again.

export const PRESETS = [1000, 2500, 5000]
const MIN = 100
const MAX = 1000000

export function donationAmount(choice: number | 'other', other: string): { amount: number } | { error: string } {
  if (choice !== 'other') return { amount: choice }
  const text = other.trim().replace(/\./g, '')
  if (!/^\d+$/.test(text)) return { error: 'Escribí cuánto querés donar.' }
  const amount = Number(text)
  if (amount < MIN) return { error: 'El mínimo es $ 100.' }
  if (amount > MAX) return { error: 'El máximo es $ 1.000.000.' }
  return { amount }
}

export function giveError(code: string): string {
  if (code === 'not_accepting') return 'Este refugio no está recibiendo donaciones ahora. Probá más tarde.'
  return 'No pudimos abrir Mercado Pago. Probá de nuevo.'
}
