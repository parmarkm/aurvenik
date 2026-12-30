import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { Services } from '../ports'
import { saleDecisionSchema, saleReviewSchema } from '../../shared/recipes/approval'
import { RecipeError } from '../../shared/recipes'
import { identity, sessionValid } from '../staffIdentity'

async function local(request: FastifyRequest, reply: FastifyReply) {
  const origin = request.headers.origin
  const site = request.headers['sec-fetch-site']
  if (site === 'same-site' || site === 'cross-site' || (origin !== undefined && origin !== request.protocol + '://' + request.host)) {
    return reply.code(403).send({ message: 'Open Recipes directly to review this decision.' })
  }
}

function reviewer(request: FastifyRequest) {
  return { ...identity(request), current: () => sessionValid(request) }
}

export function registerSaleApproval(app: FastifyInstance, recipes: Services['recipes']) {
  app.post('/api/recipes/sale-review', { preHandler: local }, async request => {
    const input = saleReviewSchema.safeParse(request.body)
    if (!input.success) throw new RecipeError('Select a recipe and its revision.', 400)
    if (!recipes.readSaleRecipeApproval) throw new RecipeError('Sale review unavailable.', 409)
    return recipes.readSaleRecipeApproval(input.data, reviewer(request))
  })
  app.put('/api/recipes/sale-approval', { preHandler: local }, async request => {
    const input = saleDecisionSchema.safeParse(request.body)
    if (!input.success) throw new RecipeError('Check the confirmation and reason.', 400)
    if (!recipes.setSaleRecipeApproval) throw new RecipeError('Sale approval unavailable.', 409)
    return recipes.setSaleRecipeApproval(input.data, reviewer(request))
  })
}
