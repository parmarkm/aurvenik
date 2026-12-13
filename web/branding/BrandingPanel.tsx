import { useRef } from 'react'
import { ImagePlus, RotateCcw, Upload } from 'lucide-react'
import { defaultBranding, nuArkBranding, readable, type LogoSlot, type Branding } from '../../shared/branding'
import type { Preferences } from '../settings/useSettings'
import { usePromptRoute } from '../PromptRoute'
import { requestedBranding } from '../../shared/brandingPrompt'
import { logoUrl } from './logos'
import { BrandPreview } from './BrandPreview'
import './editor.css'

type Props = { value: Branding; change: (next: Branding) => void }
type LogoProps = Props & { slot: LogoSlot; choose: Preferences['chooseLogo'] }

function logoPicker(choose: LogoProps['choose'], slot: LogoSlot) {
  return (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void choose(slot, file)
    event.target.value = ''
  }
}

function LogoField({ value, change, choose, slot }: LogoProps) {
  const input = useRef<HTMLInputElement>(null)
  const logo = logoUrl(value[slot])
  const primary = slot === 'primaryLogo'
  const label = primary ? 'Primary logo' : 'Secondary logo'
  return <div className="logo-row">
    <div className="logo-tile">
      {logo ? <img src={logo} alt={label}/> : <ImagePlus size={20}/>}
    </div>
    <div>
      <h3>{label}</h3>
      <small>{primary ? 'Counter and A4 invoice' : 'Thermal receipt'}</small>
      <input type="file" hidden ref={input} aria-label={label} accept="image/png,image/jpeg,image/webp"
        onChange={logoPicker(choose, slot)}/>
      <div className="logo-tools">
        <button type="button" aria-label={'Upload ' + label.toLowerCase()} onClick={() => input.current?.click()}>
          <Upload size={14}/>{logo ? 'Replace' : 'Upload'}
        </button>
        {logo && <button type="button" aria-label={'Remove ' + label.toLowerCase()}
          onClick={() => change({ ...value, [slot]: 'none' })}>Remove</button>}
      </div>
    </div>
  </div>
}

function Typography({ value, change }: Props) {
  return <div className="brand-fields">
    <label>Invoice layout
      <select value={value.template}
        onChange={event => change({ ...value, template: event.target.value as Branding['template'] })}>
        <option value="stationery">Stationery</option><option value="minimal">Minimal</option>
      </select>
    </label>
    <label>Print font
      <select value={value.font} onChange={event => change({ ...value, font: event.target.value as Branding['font'] })}>
        <option value="dejavu">DejaVu Sans</option>
        <option value="dm">DM Sans</option>
        <option value="system">System sans</option>
      </select>
    </label>
  </div>
}

const colours = { paper: 'Paper', ink: 'Text', accent: 'Accent', rule: 'Divider' } as const

function Palette({ value, change }: Props) {
  return <div>
    <h3>Invoice colours</h3>
    <div className="brand-fields palette">
      {(Object.keys(colours) as (keyof typeof colours)[]).map(key =>
        <label key={key}>
          <input type="color" value={value[key]} aria-label={colours[key] + ' colour'}
            onChange={event => change({ ...value, [key]: event.target.value.toUpperCase() })}/>
          <span>{colours[key]}<small>{value[key]}</small></span>
        </label>)}
    </div>
    {!readable(value.ink, value.paper) && <p role="alert">Increase the contrast between text and paper.</p>}
  </div>
}

function Presets({ change }: Pick<Props, 'change'>) {
  return <div className="brand-presets">
    <button type="button" onClick={() => change(nuArkBranding)}>
      <img src="/branding/nuark.png" alt=""/>Use Nu'Ark preset
    </button>
    <button type="button" onClick={() => change(defaultBranding)}>
      <RotateCcw size={15}/>Reset to default
    </button>
  </div>
}

function useBranding(prefs: Preferences) {
  const fields = { value: prefs.values.branding, change: (next: Branding) => prefs.change('branding', next) }
  usePromptRoute({
    task: 'branding',
    submit(text) {
      const proposal = requestedBranding(text)
      if (proposal) fields.change({ ...fields.value, ...proposal })
    },
  })
  return fields
}

export function BrandingPanel({ prefs }: { prefs: Preferences }) {
  const fields = useBranding(prefs)
  return <>
    <div className="branding-intro">
      <div><h2>Branding</h2><p>Apply a preset or customise your own. Saved sales keep their original design.</p></div>
      <Presets change={fields.change}/>
    </div>
    <div className="branding-panel">
      <div className="branding-controls">
        <div>
          <LogoField {...fields} choose={prefs.chooseLogo} slot="primaryLogo"/>
          <LogoField {...fields} choose={prefs.chooseLogo} slot="secondaryLogo"/>
          <p>PNG, JPEG or WebP up to 5 MB each.</p>
        </div>
        <Typography {...fields}/>
        <Palette {...fields}/>
      </div>
      <BrandPreview values={prefs.values}/>
    </div>
  </>
}
