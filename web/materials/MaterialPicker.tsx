import { useId } from 'react'
import { findMaterial, type MaterialItem } from '../../shared/materialCatalog'
import { materialKey } from '../../shared/materials'

type Props = {
  items: readonly MaterialItem[]
  kind: MaterialItem['kind']
  label: string
  value: string
  change: (name: string) => void
  disabled?: boolean
  required?: boolean
}

export function suggestions({ items, kind, value }: Pick<Props, 'items' | 'kind' | 'value'>) {
  const term = materialKey(value)
  const choices = items.filter(item => item.kind === kind &&
    [item.name, item.code, item.gtin].some(text => text && materialKey(text).includes(term)))
  const exact = value && findMaterial(items, kind, value)
  const ranked = exact ? [exact, ...choices.filter(item => item !== exact)] : choices
  return ranked.slice(0, 12)
}

export function MaterialPicker(props: Props) {
  const id = useId()
  const { label, value, change, items, kind, disabled, required } = props
  function resolve() {
    const item = findMaterial(items, kind, value)
    if (!item) return false
    if (item.name !== value) change(item.name)
    return true
  }
  return <>
    <input className="workspace-control" list={id} aria-label={label} value={value} maxLength={64}
      disabled={disabled} required={required} autoComplete="off" placeholder="Name or code"
      onChange={event => change(event.target.value)} onBlur={resolve}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        if (resolve()) event.preventDefault()
      }}/>
    <datalist id={id}>
      {suggestions(props).map(item => <option key={item.code} value={item.name}
        label={item.code + (item.gtin ? ' · ' + item.gtin : '')}/>)}
    </datalist>
  </>
}
