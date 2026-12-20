import { register, route } from '../../modules/operations/index'
import { packagingPrompt } from '../packaging'
import { requestedRecipeYield } from '../recipeYield'
import { browse } from './browse'
import { definePack } from './contract'

export const recipes = definePack({
  owner: 'recipes', workspace: 'Production',
  routes: [
    register('packaging', packagingPrompt, () => route('recipe', 'review')),
    register('yield', requestedRecipeYield, () => route('recipe', 'review')),
    browse('recipe'),
  ],
  localOnly: [text => /\b(?:packaging|recipe\s+yield)\b/i.test(text)],
  local: [
    ['browse.recipe', 'recipe', 'production', 'read', 'Show recipe for Pineapple Cake'],
    ['yield', 'recipe', 'production', 'review', 'Set recipe yield for Sourdough Loaf to 10 units'],
    ['packaging.set', 'recipe', 'production', 'review', 'Set packaging for Sourdough Loaf to 1 Bread bag per unit'],
    ['packaging.clear', 'recipe', 'production', 'review', 'Remove packaging for Sourdough Loaf'],
    ['packaging.remove', 'recipe', 'production', 'review', 'Remove Bread bag from packaging for Sourdough Loaf'],
  ],
  model: [
    ['recipe', 'recipe', 'production', 'review', 'Generate a recipe for Butter Croissant for 6 units'],
    ['recipe', 'recipe', 'production', 'review', 'Change egg from 250 g to 300 g in Pineapple Cake recipe'],
  ],
})
