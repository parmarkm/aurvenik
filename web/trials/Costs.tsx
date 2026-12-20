import { useState } from 'react'
import { trialCost, type TrialCosts } from '../../shared/trials'
import { money } from '../format'
import { entry, Facts, Field, Missing, Note, optionalNumber } from './fields'

export function costs(data: FormData): TrialCosts {
  const lots = data.getAll('lot').map((lot, index) => {
    const text = (key: string) => entry(data, key + index)
    const optional = (key: string) => optionalNumber(data, key + index)
    return {
      lot: String(lot), material: text('material'), unit: text('unit'), invoice: text('invoice') || undefined,
      issued: Number(text('issued')), returned: Number(text('returned')), waste: Number(text('waste')),
      date: text('date') || undefined, ratePaise: optional('rate'), per: optional('per'),
    }
  })
  return {
    lots, good: Number(entry(data, 'good')), rejected: Number(entry(data, 'rejected')), basis: entry(data, 'basis'),
    packagingPaise: optionalNumber(data, 'packaging'), labourPaise: optionalNumber(data, 'labour'),
    powerPaise: optionalNumber(data, 'power'),
  }
}

function Lot({ index }: { index: number }) {
  return <div className="trial-fields">
    <Field name={'material' + index} label="Material" required/>
    <Field name="lot" label="Lot" required/>
    <Field name={'unit' + index} label="Unit (mg for mass)" required/>
    <Field name={'issued' + index} label="Issued" type="number" min="0" required/>
    <Field name={'returned' + index} label="Accepted safe return" type="number" min="0" required/>
    <Field name={'waste' + index} label="Waste in usage" type="number" min="0" required/>
    <Field name={'invoice' + index} label="Invoice"/>
    <Field name={'date' + index} label="Invoice date" type="date"/>
    <Field name={'rate' + index} label="Rate (paise)" type="number" min="0"/>
    <Field name={'per' + index} label="Rate per quantity" type="number" min="1"/>
  </div>
}

export function CostEntry() {
  const [count, set] = useState(1)
  return <>
    <p>Record measured usage. Enter whole units. Leave unknown rates blank.</p>
    {Array.from({ length: count }, (_, index) => <Lot key={index} index={index}/>)}
    <div className="trial-nav">
      <button className="secondary" type="button" onClick={() => set(count + 1)}>Add lot</button>
      {count > 1 && <button className="secondary" type="button" onClick={() => set(count - 1)}>Remove last lot</button>}
    </div>
    <div className="trial-fields">
      <Field name="good" label="Good equivalent units" type="number" min="0" required/>
      <Field name="rejected" label="Rejected units" type="number" min="0" required/>
      <Field name="packaging" label="Packaging (paise)" type="number" min="0"/>
      <Field name="labour" label="Labour (paise)" type="number" min="0"/>
      <Field name="power" label="Power (paise)" type="number" min="0"/>
    </div>
    <Note label="Cost basis" name="basis" required/>
  </>
}

function price(paise?: number | null) {
  return paise == null ? 'Unresolved' : money(paise)
}

export function CostResult({ value }: { value: TrialCosts }) {
  const { usage, totalPaise, unitPaise, missing } = trialCost(value)
  return <div className="workspace-stack">
    {value.lots.map((row, index) => <Facts key={index} values={{
      Material: row.material, Lot: row.lot, Invoice: row.invoice, Date: row.date,
      Usage: row.issued + ' − ' + row.returned + ' = ' + usage[index] + ' ' + row.unit,
      'Waste included': row.waste, Rate: price(row.ratePaise) + (row.per ? ' per ' + row.per + ' ' + row.unit : ''),
    }}/>)}
    <Facts values={{
      Good: value.good, Rejected: value.rejected, Packaging: price(value.packagingPaise), Labour: price(value.labourPaise),
      Power: price(value.powerPaise), Basis: value.basis, [value.good ? 'Batch cost' : 'Loss']: price(totalPaise),
      'Cost per good unit': value.good ? price(unitPaise) : 'No good output',
    }}/>
    <Missing title="Unresolved costs" reasons={missing}/>
  </div>
}
