import type { AdviceRow, Finding } from './types'

const count = (n: number) => n + (n === 1 ? ' unit' : ' units')
const rate = (n: number) => Number(n.toFixed(1))

function transfer(row: AdviceRow) {
  const gap = row.target - row.demand.soldToday - row.outlet - row.reserved - row.inTransit
  return 'Request ' + count(Math.min(row.bakery, gap)) + ' from the bakery before making more.'
}

function mix(row: AdviceRow) {
  const runs = row.canMake / (row.yieldUnits ?? 1)
  const amount = runs === 1 ? 'one recipe' : runs + ' recipes'
  return 'Review ' + amount + ' for ' + count(row.canMake) + '. Confirm shelf life before saving.'
}

const descriptions: Record<Finding, (row: AdviceRow) => string> = {
  pendingShortage: () => 'Existing plans share a material shortage. Check those plans before adding a batch.',
  shortage: () => 'Check the material gaps. Receive supplies or reconsider the target.',
  mix, transfer,
  incoming: row => 'Confirm arrival of ' + count(row.inTransit) + ' in transit before promising them.',
  waste: row => 'Review the ' + count(row.waste) + ' of approved waste in the last seven days before increasing output.',
  surplus: row => 'Making all ' + row.quantity + ' would leave ' + count(row.quantity - row.gap) + ' above target. Check shelf life.',
  lowHistory: row => 'Sales on ' + row.demand.sellingDays + ' of ' + row.demand.days + ' prior days. Check the target with the chef.',
  rising: row => 'Daily sales rose from ' + rate(row.demand.previous) + ' to ' + rate(row.demand.recent) + '. Check replenishment.',
  falling: row => 'Daily sales fell from ' + rate(row.demand.previous) + ' to ' + rate(row.demand.recent) + '. Avoid excess stock.',
  event: row => 'Check the effect of ' + row.demand.event?.name + ' against the last comparable dates.',
  recipe: row => row.recipeRevision ? 'Set the recipe yield to check stock.' : 'Add a recipe to calculate material requirements.',
  covered: row => row.target ? 'The current supply and sales cover the target if plans arrive as expected.' :
    'No demand projected yet. Enter a sales target to check the materials you would need.',
  cafe: row => 'Allow for ' + count(row.canMake) + ' made to order. Check supplies before service.',
  costUnknown: () => 'Some invoice prices are missing. Check purchase bills before relying on an estimate.',
  inProgress: row => 'Check the ready time for ' + count(row.inProgress) + ' in production today.',
  planned: row => 'Confirm the chef will start the ' + count(row.planned) + ' already planned today.',
  target: row => 'Your target of ' + row.target + ' replaces the forecast of ' + row.demand.expected + ' for this preview.',
}

export function reason(row: AdviceRow, finding: Finding) {
  return descriptions[finding](row)
}
