export interface Product {
  id: string
  name: string
  category: 'electronics' | 'furniture'
  price: number
  stock: number
  rating: number
  tags: string[]
}

export interface Pricing {
  originalPrice: number
  discountedPrice: number
  discountPercent: number
  discountAmount: number
  couponApplied: boolean
  appliedRules: string[]
  fallback: boolean
}

export interface ProductWithPricing extends Product {
  pricing: Pricing
}

export interface SearchParams {
  query?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  page?: number
  limit?: number
}

export interface SearchResponse {
  products: Product[]
  total: number
  page: number
  limit: number
  cached: boolean
}

export interface CartItem {
  product: Product
  quantity: number
  couponCode?: string
  pricing?: Pricing
}

export type SortOption = 'default' | 'price-asc' | 'price-desc' | 'rating-desc' | 'name-asc'
