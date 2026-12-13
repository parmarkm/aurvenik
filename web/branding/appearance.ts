import type { CSSProperties } from 'react'
import { readable, type Branding } from '../../shared/branding'

const fonts = {
  dejavu: '"DejaVu Sans Local", "DejaVu Sans", sans-serif',
  dm: '"DM Sans Variable", system-ui, sans-serif',
  system: 'system-ui, sans-serif',
}

function headingInk({ ink, accent }: Branding) {
  if (readable(ink, accent)) return ink
  return readable('#000000', accent) ? '#000000' : '#ffffff'
}

export function appearance(brand: Branding) {
  return {
    fontFamily: fonts[brand.font],
    '--invoice-paper': brand.paper,
    '--invoice-ink': brand.ink,
    '--invoice-accent': brand.accent,
    '--invoice-heading': headingInk(brand),
    '--invoice-rule': brand.rule,
  } as CSSProperties
}
