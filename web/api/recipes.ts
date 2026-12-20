import type { Recipe, RecipeEdit } from '../../shared/recipes'
import { request } from '../request'
import { inferenceTimeout } from './inferenceTimeout'

export const getRecipes = () => request<Recipe[]>('/api/recipes')
export const saveRecipe = (edit: RecipeEdit) => request<Recipe>('/api/recipes', edit, 'PUT')
export const reviewRecipe = (prompt: string) =>
  request<Omit<RecipeEdit, 'operationId'>>('/api/assistant/recipe', { prompt }, 'POST', inferenceTimeout)
