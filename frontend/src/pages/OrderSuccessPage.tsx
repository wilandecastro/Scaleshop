import { Link } from 'react-router-dom'
import { CheckCircle, Package, ArrowRight, Home } from 'lucide-react'

export default function OrderSuccessPage() {
  const orderNumber = `SS-${Date.now().toString(36).toUpperCase()}`

  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center animate-fade-in">
      <div className="flex justify-center mb-6">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 animate-bounce-in">
          <CheckCircle className="h-10 w-10 text-emerald-500" strokeWidth={1.5} />
        </div>
      </div>

      <h1 className="text-3xl font-bold text-gray-900">Order Confirmed!</h1>
      <p className="mt-3 text-gray-500 text-lg">
        Thank you for your purchase. Your order is being processed.
      </p>

      <div className="mt-8 card p-6 text-left space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-500">Order Number</span>
          <span className="font-mono font-semibold text-gray-900">{orderNumber}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-500">Status</span>
          <span className="badge-instock">Confirmed</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-500">Estimated Delivery</span>
          <span className="text-sm font-medium text-gray-900">3–5 business days</span>
        </div>
      </div>

      <div className="mt-6 rounded-xl bg-brand-50 border border-brand-100 p-4">
        <div className="flex items-center gap-2 text-brand-700">
          <Package className="h-4 w-4" />
          <p className="text-sm font-medium">
            A confirmation email would be sent in a real implementation.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
        <Link to="/products" className="btn-primary">
          Continue Shopping
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link to="/" className="btn-secondary">
          <Home className="h-4 w-4" />
          Back to Home
        </Link>
      </div>
    </div>
  )
}
