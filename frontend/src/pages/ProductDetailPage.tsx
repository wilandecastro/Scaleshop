import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ShoppingCart, ArrowLeft, Tag, CheckCircle, XCircle,
  Loader2, Star, Package, Zap, ChevronRight,
} from 'lucide-react'
import { getProduct } from '../api/client'
import { useCartStore } from '../store/cartStore'
import StarRating from '../components/product/StarRating'
import clsx from 'clsx'

const CATEGORY_EMOJI: Record<string, string> = {
  keyboard:   '⌨️',
  mouse:      '🖱️',
  monitor:    '🖥️',
  headphones: '🎧',
  webcam:     '📷',
  hub:        '🔌',
  desk:       '🪑',
  laptop:     '💻',
  stand:      '📐',
  mat:        '🟫',
}

const CATEGORY_GRADIENT: Record<string, string> = {
  electronics: 'from-blue-50 via-indigo-50 to-violet-100',
  furniture:   'from-amber-50 via-orange-50 to-yellow-100',
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [qty, setQty] = useState(1)
  const { addItem, openCart, userId } = useCartStore()

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['product', id, userId, appliedCoupon],
    queryFn: () => getProduct(id!, userId || undefined, appliedCoupon || undefined),
    enabled: !!id,
  })

  function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault()
    setAppliedCoupon(couponInput.trim().toUpperCase())
    refetch()
  }

  function handleAddToCart() {
    if (!data) return
    for (let i = 0; i < qty; i++) {
      addItem(data.product, data.pricing)
    }
    openCart()
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32 gap-3 text-gray-400">
        <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        <span>Loading product…</span>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <XCircle className="mx-auto h-12 w-12 text-rose-400 mb-4" />
        <h1 className="text-xl font-bold text-gray-900">Product not found</h1>
        <p className="text-gray-500 mt-2">This product doesn't exist or the API is unavailable.</p>
        <Link to="/products" className="btn-primary mt-6">
          ← Back to Products
        </Link>
      </div>
    )
  }

  const { product, pricing } = data
  const hasDiscount = pricing.discountPercent > 0
  const inStock     = product.stock > 0

  const productEmoji =
    CATEGORY_EMOJI[product.tags[0]?.toLowerCase() ?? ''] ??
    (product.category === 'electronics' ? '🖥️' : '🪑')

  const stockLabel =
    product.stock === 0 ? 'Out of stock'
    : product.stock <= 5 ? `Only ${product.stock} left`
    : `${product.stock} in stock`

  const stockColor =
    product.stock === 0 ? 'text-rose-600'
    : product.stock <= 5 ? 'text-amber-600'
    : 'text-emerald-600'

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">

      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-1 text-sm text-gray-400">
        <Link to="/" className="hover:text-brand-600 transition-colors">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/products" className="hover:text-brand-600 transition-colors">Products</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-gray-600 font-medium line-clamp-1">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">

        {/* Left — product image */}
        <div className="space-y-4">
          <div
            className={clsx(
              'flex h-80 items-center justify-center rounded-2xl bg-gradient-to-br sm:h-96',
              CATEGORY_GRADIENT[product.category],
            )}
          >
            <span className="text-8xl select-none">{productEmoji}</span>
          </div>

          {/* Tags */}
          <div className="flex flex-wrap gap-2">
            {product.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-600 capitalize"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Right — details */}
        <div className="flex flex-col">
          {/* Category + stock */}
          <div className="flex items-center gap-3 mb-3">
            <span className={clsx(
              'badge',
              product.category === 'electronics' ? 'badge-electronics' : 'badge-furniture',
            )}>
              {product.category}
            </span>
            <span className={clsx('flex items-center gap-1 text-sm font-medium', stockColor)}>
              {product.stock > 0 ? <CheckCircle className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              {stockLabel}
            </span>
          </div>

          <h1 className="text-3xl font-bold text-gray-900 leading-snug">{product.name}</h1>

          <div className="mt-2">
            <StarRating rating={product.rating} size="md" />
          </div>

          {/* Price block */}
          <div className="mt-6 rounded-2xl border border-gray-100 bg-gray-50 p-5">
            <div className="flex items-end gap-3">
              <span className="text-4xl font-extrabold text-gray-900">
                ${pricing.discountedPrice.toFixed(2)}
              </span>
              {hasDiscount && (
                <>
                  <span className="mb-1 text-lg text-gray-400 line-through">
                    ${pricing.originalPrice.toFixed(2)}
                  </span>
                  <span className="mb-1 badge-discount text-sm px-2 py-1">
                    -{pricing.discountPercent}% off
                  </span>
                </>
              )}
            </div>

            {hasDiscount && (
              <p className="mt-1 text-sm text-emerald-600 font-medium">
                You save ${pricing.discountAmount.toFixed(2)}
              </p>
            )}

            {/* Applied rules */}
            {pricing.appliedRules.length > 0 && (
              <div className="mt-3 space-y-1">
                {pricing.appliedRules.map((rule, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-gray-600">
                    <Tag className="h-3 w-3 text-brand-500 flex-shrink-0" />
                    {rule}
                  </div>
                ))}
              </div>
            )}

            {pricing.fallback && (
              <p className="mt-2 text-xs text-amber-600 flex items-center gap-1">
                <Zap className="h-3 w-3" />
                Pricing service temporarily unavailable — showing base price
              </p>
            )}
          </div>

          {/* Coupon input */}
          <div className="mt-5">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Apply Coupon Code
            </label>
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. SAVE15, WELCOME…"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                className="input flex-1 font-mono uppercase"
                maxLength={10}
              />
              <button type="submit" className="btn-secondary">Apply</button>
            </form>

            {appliedCoupon && pricing.couponApplied && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-emerald-600 font-medium">
                <CheckCircle className="h-4 w-4" />
                Coupon <span className="font-mono">{appliedCoupon}</span> applied!
              </p>
            )}
            {appliedCoupon && !pricing.couponApplied && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-500">
                <XCircle className="h-4 w-4" />
                Coupon not valid or minimum order not met
              </p>
            )}

            <p className="mt-2 text-xs text-gray-400">
              Available: SAVE10 · SAVE15 · SAVE20 · FLAT5 · FLAT20 · WELCOME
            </p>
          </div>

          {/* Qty + Add to cart */}
          <div className="mt-5 flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1">
              <button
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 transition-colors font-bold"
              >
                −
              </button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums">{qty}</span>
              <button
                onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
                disabled={qty >= product.stock}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 transition-colors font-bold disabled:opacity-40"
              >
                +
              </button>
            </div>

            <button
              onClick={handleAddToCart}
              disabled={!inStock}
              className="btn-primary flex-1 py-3 text-base justify-center"
            >
              <ShoppingCart className="h-5 w-5" />
              {inStock ? `Add ${qty > 1 ? `${qty} ×` : ''} to Cart` : 'Out of Stock'}
            </button>
          </div>

          {/* Product info */}
          <div className="mt-6 grid grid-cols-2 gap-3">
            {[
              { icon: Package, label: 'Product ID', value: `#${product.id}` },
              { icon: Star,    label: 'Rating',     value: `${product.rating}/5` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-gray-100 bg-white p-3 flex items-center gap-3">
                <item.icon className="h-4 w-4 text-brand-500 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-400">{item.label}</p>
                  <p className="text-sm font-semibold text-gray-900">{item.value}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Back link */}
          <Link to="/products" className="mt-6 btn-ghost text-sm text-gray-500 self-start">
            <ArrowLeft className="h-4 w-4" />
            Back to Products
          </Link>
        </div>
      </div>
    </div>
  )
}
