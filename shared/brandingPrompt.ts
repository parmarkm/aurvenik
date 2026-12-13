import { defaultBranding, nuArkBranding, type Branding } from './branding'

const fonts: Record<string, Branding['font']> = {
  'dejavu sans': 'dejavu', 'dm sans': 'dm', 'system sans': 'system',
}
const colours: Record<string, keyof Branding> = {
  paper: 'paper', text: 'ink', accent: 'accent', divider: 'rule',
}

// Only literal choices from the original request may enter the draft. A model
// can select the editor but cannot invent a logo reference, URL, name or colour.
export function requestedBranding(prompt: string): Partial<Branding> | undefined {
  const text = prompt.normalize('NFKC').trim().toLowerCase().replaceAll('’', "'")
    .replace(/\s+/g, ' ').replace(/^please /, '').replace(/[.!?]+$/, '')
  const preset = /^(?:preview|use|apply) (?:the )?(nu'?ark|aurvenik) (?:branding|preset|invoice template)$/.exec(text)
  if (preset) return preset[1] === 'aurvenik' ? defaultBranding : nuArkBranding

  const layout = /^(?:preview|use) (?:the )?(minimal|stationery) invoice (?:layout|template)$/.exec(text)
  if (layout) return { template: layout[1] === 'minimal' ? 'minimal' : 'stationery' }

  const font = /^(?:set|change) (?:the )?(?:print|invoice) font to (dejavu sans|dm sans|system sans)$/.exec(text)
  if (font) return { font: fonts[font[1]] }

  const shade = /^(?:set|change) (?:the )?invoice (paper|text|accent|divider)(?: colou?r)? to (#[0-9a-f]{6})$/.exec(text)
  if (shade) return { [colours[shade[1]]]: shade[2].toUpperCase() }
}
