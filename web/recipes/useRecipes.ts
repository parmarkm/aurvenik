import { useCallback, useEffect, useState } from 'react'
import type { MenuData } from '../../shared/products'
import type { Recipe } from '../../shared/recipes'
import { getRecipes } from '../api'
import type { Card } from './draft'

export function library({ products }: MenuData, recipes: Recipe[]): Card[] {
  const index = new Map(recipes.map(recipe => [recipe.productId, recipe]))
  return products.filter(product => product.active && product.stockMode !== 'purchased')
    .map(product => ({ product, recipe: index.get(product.id) }))
    .sort((a, b) => Number(!!b.recipe) - Number(!!a.recipe))
}

export function useRecipes(data: MenuData) {
  const [recipes, set] = useState<Recipe[]>()
  const [failed, fail] = useState(false)
  const [request, load] = useState(0)
  const reload = useCallback(() => {
    fail(false)
    set(undefined)
    load(id => id + 1)
  }, [])
  useEffect(() => {
    let active = true
    getRecipes().then(result => { if (active) set(result) }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [request])
  function save(recipe: Recipe, retry: boolean) {
    if (retry) return reload()
    set(prev => [...(prev ?? []).filter(item => item.productId !== recipe.productId), recipe])
  }
  return { savedRecipes: recipes ?? [], cards: library(data, recipes ?? []), pending: !recipes && !failed, failed, reload, save }
}
