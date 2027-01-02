// Stable browser API. Keep request construction and response types in each capability.
export { ApiError } from './request'
export { getActivity } from './api/activity'
export { getDashboard } from './api/dashboard'
export { getDirectory, saveAccount, staffSession, staffSignIn, staffSignOut } from './api/staff'
export { uploadLogo, settings, saveSettings, checkApi, testModel } from './api/settings'
export { status, ask, runCheck } from './api/assistant'
export { getMenu, saveItem, reviewItem } from './api/menu'
export { getCarts, recoverCart, releaseCart, reserveStock, reviewOrder } from './api/carts'
export { checkout, reviewCounterTotal, reviewSaleReadiness, checkBilling, claimPayment, releasePayment } from './api/checkout'
export { readMemberSetup, reviewCounterMember, reviewMemberDiscount } from './api/membership'
export { today } from './api/sales'
export { reviewCancellation, cancelHeldOrder, readCancellation, amendHold, getTicket, getHolds, saveHold, discardHold, reviewHold } from './api/holds'
export { readSaleRecipeApproval, setSaleRecipeApproval, getRecipes, saveRecipe, reviewRecipe } from './api/recipes'
export { requestBatchLabel, getBatches, saveBatchOutput, saveBatch, reviewBatch, saveProductionSchedule } from './api/batches'
export { requestReplenishment, cancelReplenishment, dispatchBatch, receiveBatch } from './api/transfers'
export { receivePurchase } from './api/purchases'
export { reportWaste, decideWaste } from './api/waste'
export { getInventory, saveInventory } from './api/inventory'
export { getClosing, submitClosing, signClosing, putClosingSettings } from './api/closing'
export { getShortages, decideShortage } from './api/shortages'
export {
  getMaterialBook, getMaterialCatalog, getMaterialBills, getMaterials, getMaterialTrace, receiveMaterial,
  saveMaterial, saveMaterialBill, saveMaterialIssue, saveMaterialSettlement, saveProcurement, updateMaterial,
  type MaterialBook,
} from './materials/api'
