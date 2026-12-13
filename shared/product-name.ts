import type { Product } from './contracts'

// Link shorthand to names, so renaming a product also retires its old aliases.
const aliases = new Map([
  ['cappuccino', ['coffee']],
  ['sourdough loaf', ['bread', 'loaf', 'sourdough', 'sourdough bread']],
  ['club sandwich', ['sandwich']],
  ['chocolate cake', ['cake']],
  ['pineapple cake', ['cake']],
  ['iced latte', ['latte']],
  ['butter croissant', ['croissant']],
  ['margherita pizza', ['pizza']],
  ['masala chai', ['chai', 'tea']],
  ['blueberry muffin', ['muffin']],
  ['paneer wrap', ['wrap']],
  ['berry cheesecake', ['cheesecake']],
])

const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

export function plural(name: string) {
  if (name.endsWith('loaf')) return name.slice(0, -1) + 'ves'
  if (/[^aeiou]y$/.test(name)) return name.slice(0, -1) + 'ies'
  if (/(s|ch|sh|x|z)$/.test(name)) return name + 'es'
  return name + 's'
}

function matchesShorthand(name: string, query: string) {
  if (plural(name) === query) return true
  return aliases.get(name)?.some(alias => alias === query || plural(alias) === query)
}

export function matchingProducts(query: string, products: Product[]) {
  const term = normalize(query)
  const exact = products.filter(product => normalize(product.name) === term)
  if (exact.length) return exact
  // A new item such as Garlic Bread can make an existing alias ambiguous.
  // Only full names, their plurals or registered aliases can select a product.
  const matches = products.filter(product => matchesShorthand(normalize(product.name), term))
  if (!matches.length) return []
  return products.filter(product => {
    const lastWord = normalize(product.name).split(' ').at(-1)!
    return matches.includes(product) || lastWord === term || plural(lastWord) === term
  })
}
