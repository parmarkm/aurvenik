import type { MenuProduct } from './products'

// The order also indexes the photographs in the menu sheet.
export const catalog: Omit<MenuProduct, 'active'>[] = [
  { id: 'coffee', name: 'Cappuccino', category: 'Drinks', price: 12000, barcode: '200000000001', stockMode: 'made-to-order' },
  { id: 'bread', name: 'Sourdough Loaf', category: 'Bakery', price: 6000, barcode: '200000000002', stockMode: 'batch' },
  { id: 'sandwich', name: 'Club Sandwich', category: 'Meals', price: 18000, barcode: '200000000003', stockMode: 'made-to-order' },
  { id: 'chocolate', name: 'Chocolate Cake', category: 'Desserts', price: 16000, barcode: '200000000004', stockMode: 'batch' },
  { id: 'latte', name: 'Iced Latte', category: 'Drinks', price: 15000, barcode: '200000000005', stockMode: 'made-to-order' },
  { id: 'croissant', name: 'Butter Croissant', category: 'Bakery', price: 9000, barcode: '200000000006', stockMode: 'batch' },
  { id: 'pizza', name: 'Margherita Pizza', category: 'Meals', price: 25000, barcode: '200000000007', stockMode: 'made-to-order' },
  { id: 'pineapple', name: 'Pineapple Cake', category: 'Desserts', price: 14000, barcode: '200000000008', stockMode: 'batch' },
  { id: 'chai', name: 'Masala Chai', category: 'Drinks', price: 5000, barcode: '200000000009', stockMode: 'made-to-order' },
  { id: 'muffin', name: 'Blueberry Muffin', category: 'Bakery', price: 8000, barcode: '200000000010', stockMode: 'batch' },
  { id: 'wrap', name: 'Paneer Wrap', category: 'Meals', price: 17000, barcode: '200000000011', stockMode: 'made-to-order' },
  { id: 'cheesecake', name: 'Berry Cheesecake', category: 'Desserts', price: 19000, barcode: '200000000012', stockMode: 'batch' },
]
