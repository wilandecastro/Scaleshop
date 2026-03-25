import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { X, ShoppingCart, Trash2, Plus, Minus, Tag, ArrowRight } from 'lucide-react'
import { useCartStore } from '../../store/cartStore'
import clsx from 'clsx'

export default function CartDrawer() {
  const { items, isOpen, closeCart, removeItem, updateQuantity, subtotal } = useCartStore()
  const total = subtotal()

  // Lock body scroll when open
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeCart() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeCart])

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="cart-overlay animate-fade-in"
          onClick={closeCart}
          aria-hidden="true"
        />
      )}

      {/* Drawer */}
      <div
        className={clsx(
          'fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-300',
          isOpen ? 'translate-x-0' : 'translate-x-full',
        )}
        aria-label="Shopping cart"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-brand-600" />
            <h2 className="font-semibold text-gray-900">Cart</h2>
            {items.length > 0 && (
              <span className="badge bg-brand-100 text-brand-700">{items.length}</span>
            )}
          </div>
          <button onClick={closeCart} className="btn-ghost p-2">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center gap-4 py-16">
              <div className="h-20 w-20 rounded-full bg-gray-100 flex items-center justify-center">
                <ShoppingCart className="h-8 w-8 text-gray-300" />
              </div>
              <div>
                <p className="font-semibold text-gray-700">Your cart is empty</p>
                <p className="text-sm text-gray-400 mt-1">Add some products to get started</p>
              </div>
              <Link
                to="/products"
                onClick={closeCart}
                className="btn-primary text-sm"
              >
                Browse Products
              </Link>
            </div>
          ) : (
            items.map((item) => {
              const displayPrice = item.pricing?.discountedPrice ?? item.product.price
              const hasDiscount = item.pricing && item.pricing.discountPercent > 0

              return (
                <div
                  key={item.product.id}
                  className="flex gap-4 rounded-xl border border-gray-100 bg-gray-50 p-3 animate-fade-in"
                >
                  {/* Emoji icon */}
                  <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-lg bg-white text-2xl shadow-sm">
                    📦
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <Link
                      to={`/products/${item.product.id}`}
                      onClick={closeCart}
                      className="block font-medium text-sm text-gray-900 hover:text-brand-700 line-clamp-1"
                    >
                      {item.product.name}
                    </Link>

                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="font-bold text-gray-900 text-sm">
                        ${displayPrice.toFixed(2)}
                      </span>
                      {hasDiscount && (
                        <>
                          <span className="text-xs text-gray-400 line-through">
                            ${item.product.price.toFixed(2)}
                          </span>
                          <span className="badge-discount text-[10px]">
                            -{item.pricing!.discountPercent}%
                          </span>
                        </>
                      )}
                    </div>

                    {item.pricing?.appliedRules && item.pricing.appliedRules.length > 0 && (
                      <div className="mt-1 flex items-center gap-1">
                        <Tag className="h-3 w-3 text-brand-500" />
                        <span className="text-[11px] text-brand-600 line-clamp-1">
                          {item.pricing.appliedRules[0]}
                        </span>
                      </div>
                    )}

                    {/* Qty controls */}
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 transition-colors"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-7 text-center text-sm font-semibold">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                          disabled={item.quantity >= item.product.stock}
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        onClick={() => removeItem(item.product.id)}
                        className="p-1 text-gray-400 hover:text-rose-500 transition-colors"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-gray-100 px-5 py-4 space-y-3 bg-white">
            {/* Coupon hint */}
            <div className="flex items-center gap-2 rounded-lg bg-brand-50 px-3 py-2">
              <Tag className="h-4 w-4 text-brand-600 flex-shrink-0" />
              <p className="text-xs text-brand-700">
                Use coupon codes at checkout: <span className="font-mono font-semibold">SAVE10</span>, <span className="font-mono font-semibold">SAVE20</span>, <span className="font-mono font-semibold">WELCOME</span>
              </p>
            </div>

            {/* Subtotal */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Subtotal ({items.reduce((n, i) => n + i.quantity, 0)} items)</span>
              <span className="font-bold text-gray-900 text-base">${total.toFixed(2)}</span>
            </div>

            <Link
              to="/checkout"
              onClick={closeCart}
              className="btn-primary w-full justify-between"
            >
              <span>Checkout</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <button
              onClick={closeCart}
              className="btn-secondary w-full text-sm"
            >
              Continue Shopping
            </button>
          </div>
        )}
      </div>
    </>
  )
}
