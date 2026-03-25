import axios from 'axios'
import type { SearchParams, SearchResponse, Product, Pricing } from '../types'

const BASE_URL = import.meta.env.VITE_API_URL ?? ''

const http = axios.create({
  baseURL: BASE_URL,
  timeout: 8000,
})

export async function searchProducts(params: SearchParams): Promise<SearchResponse> {
  const { data } = await http.get<SearchResponse>('/api/products/search', { params })
  return data
}

export async function getProduct(
  id: string,
  userId?: string,
  couponCode?: string,
): Promise<{ product: Product; pricing: Pricing }> {
  const { data } = await http.get(`/api/products/${id}`, {
    params: { userId, couponCode },
  })
  return data
}

export async function getHealth(): Promise<{ status: string }> {
  const { data } = await http.get('/health')
  return data
}
