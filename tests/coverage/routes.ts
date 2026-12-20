import { administration } from './administration'
import { actions, controlled, sample, type Routes } from './contract'
import { counterRoutes } from './counter'
import { materialRoutes, productionRoutes } from './production'
import { trialRoutes } from './trials'

const assistant: Routes = {
  'POST /api/assistant/check': controlled('The operator chooses which isolated sample checks to send.',
    sample('settings', 'manual', 'settings.open', 'Test AI workflows')),
  'POST /api/assistant': controlled('Common authorized dispatch for every action in the catalogue.'),
  'POST /api/assistant/batch': actions('production', 'review', 'batch'),
  'POST /api/assistant/recipe': actions('recipes', 'review', 'recipe', 'yield', 'packaging.set', 'packaging.remove', 'packaging.clear'),
  'POST /api/assistant/hold': actions('counter', 'review', 'hold'),
  'POST /api/assistant/order': actions('counter', 'review', 'order'),
  'POST /api/assistant/menu': actions('menu', 'review', 'menu'),
  'POST /api/assistant/insight': { insights: true, examples: [] },
}

export const groups = [administration, counterRoutes, productionRoutes, materialRoutes, trialRoutes, assistant]
