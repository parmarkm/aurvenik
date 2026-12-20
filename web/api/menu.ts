import type { MenuData, MenuEdit } from '../../shared/products'
import { request } from '../request'
import { inferenceTimeout } from './inferenceTimeout'

export const getMenu = () => request<MenuData>('/api/menu')
export const saveItem = (edit: MenuEdit) => request<MenuData>('/api/menu', edit, 'PUT')
export const reviewItem = (prompt: string, revision: number) =>
  request<MenuEdit['product']>('/api/assistant/menu', { prompt, revision }, 'POST', inferenceTimeout)
