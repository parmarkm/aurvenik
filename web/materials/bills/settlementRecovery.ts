import { settlementInputSchema } from '../../../shared/materialSettlement'
import { saveMaterialSettlement } from '../../api'
import { recoverable } from './pending'

export const { pending: pendingSettlement, post: postSettlement } = recoverable(
  'aurvenik.material.settlement.v1', raw => settlementInputSchema.safeParse(raw).data, saveMaterialSettlement,
)
