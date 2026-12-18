import { baking } from './baking'
import { chilled } from './chilled'
import { fruit } from './fruit'
import { drinks } from './drinks'
import { pastry } from './pastry'
import { pantry } from './pantry'
import { kitchen } from './kitchen'
import { packaging } from './packaging'
import { service } from './service'
import type { StarterMaterial } from './group'

export const starterMaterials: StarterMaterial[] = [
  ...baking,
  ...chilled,
  ...fruit,
  ...drinks,
  ...pastry,
  ...pantry,
  ...kitchen,
  ...packaging,
  ...service,
]
