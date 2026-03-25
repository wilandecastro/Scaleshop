import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ShoppingCart, CheckCircle, ArrowRight,
  Truck, Shield, ChevronRight, Loader2,
} from 'lucide-react'
import { useCartStore } from '../store/cartStore'

interface FormData {
  firstName: string
  lastName: string
  email: string
  address: string
  city: string
  zip: string
  country: string
  couponCode: string
}

const COUNTRIES = ['United States', 'Canada', 'United Kingdom', 'Germany', 'France', 'Australia']

export default function CheckoutPage() {
  const navigate = useNavigate()
  const { items, clearCart, subtotal } = useCartStore()
  const [form, setForm] = useState<FormData>({
    firstName: '', lastName: '', email: '',
    address: '', city: '', zip: '', country: 'United States',
    couponCode: '',
  })
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [couponStatus, setCouponStatus] = useState<'idle' | 'applied' | 'invalid'>('idle')
  const [submitting, setSubmitting] = useState(false)

  const itemTotal = subtotal()
  const shipping  = itemTotal >= 75 ? 0 : 9.99
  const tax       = itemTotal * 0.08
  const total     = itemTotal + shipping + tax

  function handleField(field: keyof FormData, value: string) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault()
    const code = form.couponCode.trim().toUpperCase()
    if (!code) return
    setAppliedCoupon(code)
    // Optimistic: check if any item reflects this coupon
    setCouponStatus('applied')
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    // Simulate order processing
    setTimeout(() => {
      clearCart()
      navigate('/order-success')
    }, 1500)
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <ShoppingCart className="mx-auto h-12 w-12 text-gray-300 mb-4" />
        <h1 className="text-xl font-bold text-gray-900">Your cart is empty</h1>
        <p className="text-gray-500 mt-2">Add some products before checking out.</p>
        <Link to="/products" className="btn-primary mt-6">Browse Products</Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">

      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-1 text-sm text-gray-400">
        <Link to="/" className="hover:text-brand-600">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/products" className="hover:text-brand-600">Products</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-gray-600 font-medium">Checkout</span>
      </nav>

      <h1 className="text-3xl font-bold text-gray-900 mb-8">Checkout</h1>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">

          {/* Left — shipping form */}
          <div className="lg:col-span-3 space-y-6">

            {/* Shipping */}
            <div className="card p-6">
              <div className="flex items-center gap-2 mb-5">
                <Truck className="h-5 w-5 text-brand-600" />
                <h2 className="font-semibold text-gray-900">Shipping Information</h2>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                  <input
                    required
                    type="text"
                    value={form.firstName}
                    onChange={(e) => handleField('firstName', e.target.value)}
                    className="input"
                    placeholder="John"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
                  <input
                    required
                    type="text"
                    value={form.lastName}
                    onChange={(e) => handleField('lastName', e.target.value)}
                    className="input"
                    placeholder="Doe"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => handleField('email', e.target.value)}
                    className="input"
                    placeholder="john@example.com"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Street Address *</label>
                  <input
                    required
                    type="text"
                    value={form.address}
                    onChange={(e) => handleField('address', e.target.value)}
                    className="input"
                    placeholder="123 Main St"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City *</label>
                  <input
                    required
                    type="text"
                    value={form.city}
                    onChange={(e) => handleField('city', e.target.value)}
                    className="input"
                    placeholder="New York"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ZIP Code *</label>
                  <input
                    required
                    type="text"
                    value={form.zip}
                    onChange={(e) => handleField('zip', e.target.value)}
                    className="input"
                    placeholder="10001"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Country *</label>
                  <select
                    value={form.country}
                    onChange={(e) => handleField('country', e.target.value)}
                    className="input"
                  >
                    {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Payment (demo) */}
            <div className="card p-6">
              <div className="flex items-center gap-2 mb-5">
                <Shield className="h-5 w-5 text-brand-600" />
                <h2 className="font-semibold text-gray-900">Payment</h2>
                <span className="badge bg-emerald-100 text-emerald-700 ml-auto">Demo Mode</span>
              </div>

              <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 p-6 text-center">
                <p className="text-sm text-gray-500">
                  This is a demo. No real payment is processed.
                </p>
                <div className="mt-3 flex items-center justify-center gap-3">
                  {['💳 Visa', '💳 Mastercard', '🍎 Apple Pay', '🤖 Google Pay'].map((m) => (
                    <span key={m} className="text-xs text-gray-400 bg-white border border-gray-200 rounded px-2 py-1">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right — order summary */}
          <div className="lg:col-span-2 space-y-4">

            {/* Cart items */}
            <div className="card p-5">
              <h2 className="font-semibold text-gray-900 mb-4">
                Order Summary ({items.length} item{items.length !== 1 ? 's' : ''})
              </h2>

              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {items.map((item) => {
                  const price = item.pricing?.discountedPrice ?? item.product.price
                  return (
                    <div key={item.product.id} className="flex items-start gap-3">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-gray-100 text-lg">
                        📦
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 line-clamp-1">{item.product.name}</p>
                        <p className="text-xs text-gray-400">Qty: {item.quantity}</p>
                        {item.pricing && item.pricing.discountPercent > 0 && (
                          <span className="text-[10px] text-emerald-600 font-medium">
                            -{item.pricing.discountPercent}% applied
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-semibold text-gray-900 flex-shrink-0">
                        ${(price * item.quantity).toFixed(2)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Coupon */}
            <div className="card p-5">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Coupon Code
              </label>
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  placeholder="SAVE15…"
                  value={form.couponCode}
                  onChange={(e) => handleField('couponCode', e.target.value.toUpperCase())}
                  className="input flex-1 font-mono uppercase text-sm"
                  maxLength={10}
                />
                <button type="submit" className="btn-secondary text-sm px-3">Apply</button>
              </form>

              {couponStatus === 'applied' && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                  <CheckCircle className="h-3.5 w-3.5" />
                  Coupon <span className="font-mono">{appliedCoupon}</span> applied!
                </p>
              )}

              <p className="mt-2 text-xs text-gray-400">
                Try: SAVE10 · SAVE15 · SAVE20 · WELCOME · FLAT5 · FLAT20
              </p>
            </div>

            {/* Totals */}
            <div className="card p-5 space-y-2.5">
              <div className="flex justify-between text-sm text-gray-600">
                <span>Subtotal</span>
                <span>${itemTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm text-gray-600">
                <span>Shipping</span>
                <span className={shipping === 0 ? 'text-emerald-600 font-medium' : ''}>
                  {shipping === 0 ? 'FREE' : `$${shipping.toFixed(2)}`}
                </span>
              </div>
              {shipping === 0 && (
                <p className="text-xs text-emerald-600">Free shipping on orders over $75!</p>
              )}
              <div className="flex justify-between text-sm text-gray-600">
                <span>Tax (8%)</span>
                <span>${tax.toFixed(2)}</span>
              </div>
              <div className="border-t border-gray-100 pt-2.5 flex justify-between">
                <span className="font-bold text-gray-900">Total</span>
                <span className="text-xl font-bold text-gray-900">${total.toFixed(2)}</span>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-3 text-base justify-center"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Processing…
                </>
              ) : (
                <>
                  Place Order · ${total.toFixed(2)}
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>

            <p className="text-center text-xs text-gray-400">
              🔒 Secured by TLS. No real charges for this demo.
            </p>
          </div>
        </div>
      </form>
    </div>
  )
}
