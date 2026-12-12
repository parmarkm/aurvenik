import type { Product } from './contracts'

// The order also indexes the photographs in the menu sheet.
export const catalog: Product[] = [
  { id: 'coffee', name: 'Cappuccino', category: 'Drinks', price: 12000 },
  { id: 'bread', name: 'Sourdough Loaf', category: 'Bakery', price: 6000 },
  { id: 'sandwich', name: 'Club Sandwich', category: 'Meals', price: 18000 },
  { id: 'chocolate', name: 'Chocolate Cake', category: 'Desserts', price: 16000 },
  { id: 'latte', name: 'Iced Latte', category: 'Drinks', price: 15000 },
  { id: 'croissant', name: 'Butter Croissant', category: 'Bakery', price: 9000 },
  { id: 'pizza', name: 'Margherita Pizza', category: 'Meals', price: 25000 },
  { id: 'pineapple', name: 'Pineapple Cake', category: 'Desserts', price: 14000 },
  { id: 'chai', name: 'Masala Chai', category: 'Drinks', price: 5000 },
  { id: 'muffin', name: 'Blueberry Muffin', category: 'Bakery', price: 8000 },
  { id: 'wrap', name: 'Paneer Wrap', category: 'Meals', price: 17000 },
  { id: 'cheesecake', name: 'Berry Cheesecake', category: 'Desserts', price: 19000 },
]
