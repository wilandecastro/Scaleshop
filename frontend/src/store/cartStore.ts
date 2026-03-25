import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { CartItem, Product, Pricing } from '../types'

interface CartState {
  items: CartItem[]
  isOpen: boolean
  userId: string

  // actions
  addItem: (product: Product, pricing?: Pricing) => void
  removeItem: (productId: string) => void
  updateQuantity: (productId: string, qty: number) => void
  clearCart: () => void
  toggleCart: () => void
  openCart: () => void
  closeCart: () => void
  setUserId: (id: string) => void
  totalItems: () => number
  subtotal: () => number
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      userId: '',

      addItem: (product, pricing) => {
        set((state) => {
          const existing = state.items.find((i) => i.product.id === product.id)
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.product.id === product.id
                  ? { ...i, quantity: i.quantity + 1 }
                  : i,
              ),
            }
          }
          return { items: [...state.items, { product, quantity: 1, pricing }] }
        })
      },

      removeItem: (productId) =>
        set((state) => ({
          items: state.items.filter((i) => i.product.id !== productId),
        })),

      updateQuantity: (productId, qty) =>
        set((state) => ({
          items:
            qty <= 0
              ? state.items.filter((i) => i.product.id !== productId)
              : state.items.map((i) =>
                  i.product.id === productId ? { ...i, quantity: qty } : i,
                ),
        })),

      clearCart: () => set({ items: [] }),

      toggleCart: () => set((s) => ({ isOpen: !s.isOpen })),
      openCart:   () => set({ isOpen: true }),
      closeCart:  () => set({ isOpen: false }),

      setUserId: (id) => set({ userId: id }),

      totalItems: () => get().items.reduce((n, i) => n + i.quantity, 0),

      subtotal: () =>
        get().items.reduce((sum, i) => {
          const price = i.pricing?.discountedPrice ?? i.product.price
          return sum + price * i.quantity
        }, 0),
    }),
    { name: 'scaleshop-cart' },
  ),
)
