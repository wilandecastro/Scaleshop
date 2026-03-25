import { Link } from 'react-router-dom'
import { Zap, Github, Twitter, Mail } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="border-t border-gray-100 bg-white mt-16">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">

          {/* Brand */}
          <div className="col-span-1 sm:col-span-2 lg:col-span-1">
            <Link to="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
                <Zap className="h-4 w-4 text-white" strokeWidth={2.5} />
              </div>
              <span className="text-lg font-bold text-gray-900">
                Scale<span className="text-brand-600">Shop</span>
              </span>
            </Link>
            <p className="mt-3 text-sm text-gray-500 leading-relaxed">
              Premium tech and furniture for the modern workspace. Built on a scalable microservices architecture.
            </p>
            <div className="mt-4 flex gap-3">
              {[Github, Twitter, Mail].map((Icon, i) => (
                <button key={i} className="btn-ghost p-2 text-gray-400 hover:text-gray-600">
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          {/* Shop */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Shop</h3>
            <ul className="mt-3 space-y-2">
              {[
                { to: '/products',                      label: 'All Products' },
                { to: '/products?category=electronics', label: 'Electronics' },
                { to: '/products?category=furniture',   label: 'Furniture' },
                { to: '/products?minPrice=0&maxPrice=50', label: 'Under $50' },
              ].map((item) => (
                <li key={item.label}>
                  <Link to={item.to} className="text-sm text-gray-600 hover:text-brand-600 transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Coupons */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Coupon Codes</h3>
            <ul className="mt-3 space-y-2">
              {['SAVE10', 'SAVE15', 'SAVE20', 'FLAT5', 'FLAT20', 'WELCOME'].map((code) => (
                <li key={code}>
                  <span className="inline-block rounded bg-brand-50 px-2 py-0.5 font-mono text-xs font-semibold text-brand-700">
                    {code}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Support */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Support</h3>
            <ul className="mt-3 space-y-2">
              {['Help Center', 'Shipping Policy', 'Returns', 'Contact Us', 'Privacy Policy'].map((label) => (
                <li key={label}>
                  <span className="text-sm text-gray-600 cursor-pointer hover:text-brand-600 transition-colors">
                    {label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-gray-100 pt-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-gray-400">© {new Date().getFullYear()} ScaleShop. All rights reserved.</p>
          <p className="text-xs text-gray-400">Deployed on AWS EKS · Node.js + PHP microservices · Redis caching</p>
        </div>
      </div>
    </footer>
  )
}
