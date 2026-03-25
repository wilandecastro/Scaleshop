import { Link } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import type { Product } from '../../types'
import StarRating from './StarRating'
import { useCartStore } from '../../store/cartStore'
import clsx from 'clsx'

// Category emoji map
const CATEGORY_IMAGES: Record<string, string> = {
  electronics: '🖥️',
  furniture:   '🪑',
}

const TAG_ICON: Record<string, string> = {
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

function getProductEmoji(product: Product): string {
  for (const tag of product.tags) {
    if (TAG_ICON[tag.toLowerCase()]) return TAG_ICON[tag.toLowerCase()]
  }
  return CATEGORY_IMAGES[product.category] ?? '📦'
}

const CATEGORY_GRADIENTS: Record<string, string> = {
  electronics: 'from-blue-50 via-indigo-50 to-violet-50',
  furniture:   'from-amber-50 via-orange-50 to-yellow-50',
}

interface Props {
  product: Product
  featured?: boolean
}

export default function ProductCard({ product, featured = false }: Props) {
  const { addItem, openCart } = useCartStore()

  const stockText =
    product.stock === 0
      ? 'Out of stock'
      : product.stock <= 5
      ? `Only ${product.stock} left`
      : 'In stock'

  const stockClass =
    product.stock === 0
      ? 'badge-outstock'
      : product.stock <= 5
      ? 'badge-lowstock'
      : 'badge-instock'

  function handleAddToCart(e: React.MouseEvent) {
    e.preventDefault()
    if (product.stock === 0) return
    addItem(product)
    openCart()
  }

  return (
    <Link
      to={`/products/${product.id}`}
      className={clsx(
        'card group flex flex-col overflow-hidden hover:shadow-card-hover hover:-translate-y-0.5',
        featured && 'ring-2 ring-brand-500/20',
      )}
    >
      {/* Image placeholder */}
      <div
        className={clsx(
          'relative flex h-44 items-center justify-center bg-gradient-to-br',
          CATEGORY_GRADIENTS[product.category],
        )}
      >
        <span className="text-6xl transition-transform duration-300 group-hover:scale-110 select-none">
          {getProductEmoji(product)}
        </span>

        {/* Category badge */}
        <span
          className={clsx(
            'absolute left-3 top-3',
            product.category === 'electronics' ? 'badge-electronics' : 'badge-furniture',
          )}
        >
          {product.category}
        </span>

        {/* Stock badge */}
        <span className={clsx('absolute right-3 top-3', stockClass)}>{stockText}</span>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semibold text-gray-900 line-clamp-2 group-hover:text-brand-700 transition-colors">
          {product.name}
        </h3>

        <div className="mt-1.5">
          <StarRating rating={product.rating} />
        </div>

        {/* Tags */}
        <div className="mt-2 flex flex-wrap gap-1">
          {product.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500 capitalize"
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Price + CTA */}
        <div className="mt-auto flex items-center justify-between pt-3">
          <div>
            <span className="text-xl font-bold text-gray-900">
              ${product.price.toFixed(2)}
            </span>
            <p className="text-xs text-gray-400">+5–8% cat. discount available</p>
          </div>

          <button
            onClick={handleAddToCart}
            disabled={product.stock === 0}
            className={clsx(
              'flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-200',
              product.stock === 0
                ? 'cursor-not-allowed bg-gray-100 text-gray-400'
                : 'bg-brand-600 text-white hover:bg-brand-700 active:scale-95 shadow-sm',
            )}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            {product.stock === 0 ? 'Sold out' : 'Add'}
          </button>
        </div>
      </div>
    </Link>
  )
}
