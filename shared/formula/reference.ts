import type { Reference, ReferenceVariant } from '../reference'
import { blankFormula, blankIngredient, blankStage, type Programme } from './schema'
import { instructions, object, records, words } from './guide'

function heating(programmes: unknown, settings: unknown) {
  return records(programmes).flatMap((cycle, k) => records(cycle.steps).map((step, i) => {
    const endpoint = records(settings).find(row => row.stage === cycle.endpointRow)?.instruction
    const duration = step.durationMin
    const [min, max] = Array.isArray(duration) ? duration : [duration, duration]
    return {
      ...blankStage('cycle-' + k + '-' + i), component: words(cycle.component),
      temperature: Number(step.temperatureC ?? 0), min: Number(min ?? 0), max: Number(max ?? min ?? 0),
      fan: words(step.fanSetting), steam: words(step.steamInput), firstCheck: words(step.firstCheckMin),
      recheck: words(step.repeatCheckMin), endpoint: words(endpoint ?? cycle.endpointRow),
      preheat: words(cycle.preheatIfStartingColdC),
    }
  }))
}

function programme(e: ReferenceVariant['equipment'], defaults: Programme): Programme {
  const oven = object(e.oven), proof = object(e.proofer)
  const tray = Array.isArray(oven.trayMm) ? oven.trayMm.join(' × ') + ' mm' : ''
  const rails = [oven.t01RailsBottomUp, oven.t06RailsBottomUp].map(words)
  return {
    ...defaults, oven: oven.enabled ? words(oven.model) : 'Off',
    preheat: words(oven.preheatC), stages: heating(oven.programmes, e.settingsRows), setup: words(oven.setup),
    proofer: proof.enabled ? words(proof.model) : 'Off', proof: words(proof.setup),
    proofTemperature: words(proof.temperatureC), humidity: words(proof.humidityPct), rise: words(proof.rise),
    proofTime: words(proof.durationMin), calibration: words(e.calibration), load: words(e.loadGuidance),
    station: words(e.station), texture: words(e.textureCheck), tray,
    rails: rails.some(Boolean) ? 'T01 ' + rails[0] + ' · T06 ' + rails[1] : '',
    equipment: words(e.otherEquipment),
  }
}

function ingredients(r: Reference, variant: ReferenceVariant, mappings: Record<string, string>) {
  const seen = new Set<string>()
  return variant.components.map(({ component, ref, preparedMg }, i) => {
    const total = variant.totals.find(t => ref === t.ref)
    const material = r.materials.find(m => m.ref === ref)?.name ?? ref
    if (!total) throw new Error('Missing reference total for ' + material)
    const recoveryBps = Math.round(total.recoveryPct * 100)
    const gross = Math.ceil(total.preparedMg * 10000 / recoveryBps)
    const working = total.starredStock && !seen.has(ref)
    seen.add(ref)
    return {
      ...blankIngredient('line-' + i), component, ref, quantity: preparedMg, material,
      code: mappings[ref] ?? '', recoveryBps, extra: working ? Math.max(0, total.grossMg - gross) : 0,
      referenceGross: total.grossMg, referencePrepared: total.preparedMg,
    }
  })
}

function transfers(value: unknown) {
  return records(value).map((t, i) => ({
    ...blankIngredient('transfer-' + i), component: words(t.toComponent ?? t.to ?? t.destination),
    material: words(t.material ?? t.name ?? t.component ?? t.from),
    transferFrom: words(t.fromComponent ?? t.from ?? t.origin), quantity: Number(t.quantity_mg ?? t.transfer_mg ?? t.prepared_mg ?? t.basePrepared_mg),
  }))
}

export function fromReference(reference: Reference, v: ReferenceVariant, mappings: Record<string, string> = {}) {
  const sections = reference.guides.find(g => g.productId === v.productId)?.sections ?? {}
  const base = blankFormula(v.sku, v.name)
  const portionMg = Number(v.details.nutritionServingG) * 1000
  const servings = v.targetUnitMg * v.yieldUnits / portionMg
  return {
    ...base, productId: v.productId, range: v.range, diet: v.diet,
    description: v.methodScope, unitMg: v.targetUnitMg, yieldUnits: v.yieldUnits,
    portion: portionMg > 0 ? portionMg / 1000 + ' g' : '', servings: Number.isInteger(servings) ? servings : 0,
    ingredients: [...ingredients(reference, v, mappings), ...transfers(v.details.internalTransfers)],
    programme: programme(v.equipment, base.programme), limits: words(v.equipment.safety),
    nutrition: words(v.details.controlNutritionDisplayEstimate), ...instructions(sections, v.diet),
  }
}
