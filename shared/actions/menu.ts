import { register, route } from '../../modules/operations/index'
import { menuStockPrompt } from '../menuStockPrompt'
import { browse } from './browse'
import { definePack } from './contract'

export const menu = definePack({
  owner: 'menu', workspace: 'Management',
  routes: [
    register('menuStock', menuStockPrompt, () => route('menu', 'review')),
    browse('menu'),
  ],
  localOnly: [text => /\b(?:stock rule|edit (?:barcode|item))\b/i.test(text)],
  local: [
    ['menuStock', 'menu', 'admin', 'review', 'Edit item Cappuccino'],
    ['menuStock', 'menu', 'admin', 'review', 'Set stock rule for item Lime Soda to bought for resale'],
    ['menuStock', 'menu', 'admin', 'review', 'Edit barcode 200000000002'],
    ['menuStock', 'menu', 'admin', 'review', 'Set stock rule for barcode 00123456 to bought for resale'],
    ['browse.menu', 'menu', 'admin', 'read', 'Show menu items'],
    ['browse.archived', 'menu', 'admin', 'read', 'Show archived menu items'],
  ],
  model: [
    ['menu', 'menu', 'admin', 'review', 'Add Mango Tart in Desserts for ₹95.50'],
    ['menu', 'menu', 'admin', 'review', 'Set Tea to ₹50'],
    ['menu', 'menu', 'admin', 'review', 'Rename Tea to Masala Tea'],
    ['menu', 'menu', 'admin', 'review', 'Move Tea to category Drinks'],
    ['menu', 'menu', 'admin', 'review', 'Archive Tea'],
    ['menu', 'menu', 'admin', 'review', 'Restore Tea'],
    ['menu', 'menu', 'admin', 'review', 'Assign barcode 00123456 to Tea'],
    ['menu', 'menu', 'admin', 'review', 'Remove barcode from Tea'],
  ],
})
