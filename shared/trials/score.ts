import { chefWeights, keys, type ChefRatings } from './protocol'

export function chefScore(ratings: ChefRatings) {
  const points: Record<string, number | null> = {}
  let sum = 0
  for (const key of keys(chefWeights)) {
    const rating = ratings[key]
    if (!rating || !Number.isInteger(rating) || rating < 1 || rating > 5) points[key] = null
    else {
      points[key] = rating * chefWeights[key] / 5
      sum += points[key]
    }
  }
  return { points, total: Object.values(points).includes(null) ? null : sum }
}
