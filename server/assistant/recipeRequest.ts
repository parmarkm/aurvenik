import { menuKey } from '../../shared/products'

// The model proposes the ingredient list. Only explicit operator wording can
// set its serving count, and product names must still match the menu exactly.
export function requestedIngredients(text: string, item: string) {
  const units = '([1-9]\\d{0,2}) (?:units?|servings?|pieces?|cups?)'
  const forms = [
    '(?:the )?(?:recipe )?ingredients (?:for|of) (?:recipes? (?:of|for) )?' + item + '(?: recipe)?',
    '(?:a |the )?recipe (?:for|of) ' + item,
    item + ' recipe',
  ]
  const prefix = '^(?:generate|suggest|create|draft) '
  const request = new RegExp(prefix + '(?:' + forms.join('|') + ')(?:,? for ' + units + ')?$', 'u').exec(text)
  if (request) return { units: request[1] ? Number(request[1]) : undefined }
  const first = new RegExp(prefix + '(?:a recipe|recipe|ingredients) for ' + units + ' of ' + item + '$', 'u').exec(text)
  if (first) return { units: Number(first[1]) }
}

export function recipeWording(prompt: string) {
  return menuKey(prompt).replace(/^(?:(?:can|could|would) you )?(?:please )?/, '').replace(/[.!]$/, '')
}
