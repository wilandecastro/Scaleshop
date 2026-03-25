import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Zap, Shield, Truck, Tag, Star, TrendingUp } from 'lucide-react'
import { searchProducts } from '../api/client'
import ProductCard from '../components/product/ProductCard'

const FEATURES = [
  { icon: Zap,      title: 'Fast Delivery',      desc: 'Orders shipped within 24 hours',    color: 'bg-amber-100 text-amber-600' },
  { icon: Shield,   title: 'Secure Payments',     desc: 'End-to-end encrypted checkout',     color: 'bg-emerald-100 text-emerald-600' },
  { icon: Truck,    title: 'Free Shipping',        desc: 'On orders over $75',                color: 'bg-blue-100 text-blue-600' },
  { icon: Tag,      title: 'Exclusive Coupons',    desc: 'Save up to 20% with coupon codes',  color: 'bg-rose-100 text-rose-600' },
]

const COUPONS = [
  { code: 'SAVE10',  desc: '10% off any order',           color: 'bg-blue-50 border-blue-200 text-blue-800' },
  { code: 'SAVE15',  desc: '15% off orders over $50',     color: 'bg-violet-50 border-violet-200 text-violet-800' },
  { code: 'SAVE20',  desc: '20% off orders over $100',    color: 'bg-rose-50 border-rose-200 text-rose-800' },
  { code: 'WELCOME', desc: '12% off — first time order',  color: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  { code: 'FLAT5',   desc: '$5 off orders over $20',      color: 'bg-amber-50 border-amber-200 text-amber-800' },
  { code: 'FLAT20',  desc: '$20 off orders over $80',     color: 'bg-orange-50 border-orange-200 text-orange-800' },
]

export default function HomePage() {
  const { data: featuredData, isLoading } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => searchProducts({ category: 'electronics', limit: 4 }),
  })

  const { data: furnitureData } = useQuery({
    queryKey: ['products', 'furniture'],
    queryFn: () => searchProducts({ category: 'furniture', limit: 4 }),
  })

  return (
    <div className="animate-fade-in">

      {/* ── Hero ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-800 to-brand-600 px-4 py-20 sm:py-28">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute -top-32 right-0 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/4 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl" />

        <div className="relative mx-auto max-w-4xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 backdrop-blur-sm">
            <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-xs font-medium text-white/90">Deployed on AWS EKS · Auto-scaling · Redis-cached</span>
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
            Your modern workspace,
            <br />
            <span className="text-amber-400">elevated.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-white/70 sm:text-lg">
            Premium electronics and furniture for the way you work today.
            Backed by a cloud-native microservices platform built to scale.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link to="/products" className="btn-primary bg-white text-brand-700 hover:bg-gray-100 shadow-xl text-base px-7 py-3">
              Shop Now
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/products?category=electronics" className="rounded-xl border border-white/30 px-7 py-3 text-base font-semibold text-white backdrop-blur-sm transition hover:bg-white/10">
              Electronics
            </Link>
          </div>

          {/* Stats */}
          <div className="mt-12 grid grid-cols-3 gap-6 border-t border-white/20 pt-8">
            {[
              { value: '8+',   label: 'Products' },
              { value: '6',    label: 'Coupon Codes' },
              { value: '99.9%', label: 'Uptime (EKS)' },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="text-2xl font-bold text-white sm:text-3xl">{stat.value}</p>
                <p className="mt-0.5 text-xs text-white/60">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="card p-4 text-center hover:shadow-card-hover transition-all">
              <div className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl ${f.color}`}>
                <f.icon className="h-5 w-5" />
              </div>
              <p className="font-semibold text-gray-900 text-sm">{f.title}</p>
              <p className="mt-0.5 text-xs text-gray-500">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Electronics ── */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Electronics</h2>
            <p className="text-sm text-gray-500 mt-0.5">Gear up your workspace</p>
          </div>
          <Link to="/products?category=electronics" className="btn-ghost text-brand-600 font-semibold">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="card h-72 animate-pulse bg-gray-100" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featuredData?.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* ── Category Banner ── */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            to="/products?category=electronics"
            className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-violet-700 p-8 hover:shadow-lg transition-all"
          >
            <div className="pointer-events-none absolute right-4 bottom-4 text-8xl opacity-20 group-hover:opacity-30 transition-opacity">🖥️</div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-200">Category</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Electronics</h3>
            <p className="mt-1 text-sm text-brand-200">Keyboards, monitors, headphones & more</p>
            <div className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white">
              Shop now <ArrowRight className="h-4 w-4" />
            </div>
          </Link>

          <Link
            to="/products?category=furniture"
            className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 p-8 hover:shadow-lg transition-all"
          >
            <div className="pointer-events-none absolute right-4 bottom-4 text-8xl opacity-20 group-hover:opacity-30 transition-opacity">🪑</div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-100">Category</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Furniture</h3>
            <p className="mt-1 text-sm text-amber-100">Standing desks, mats, ergonomic stands</p>
            <div className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white">
              Shop now <ArrowRight className="h-4 w-4" />
            </div>
          </Link>
        </div>
      </section>

      {/* ── Furniture ── */}
      {furnitureData && furnitureData.products.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Furniture</h2>
              <p className="text-sm text-gray-500 mt-0.5">Ergonomic workspace essentials</p>
            </div>
            <Link to="/products?category=furniture" className="btn-ghost text-brand-600 font-semibold">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {furnitureData.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* ── Coupon Banner ── */}
      <section className="bg-gradient-to-r from-brand-950 via-brand-900 to-violet-900 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 mb-4">
              <Tag className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs font-semibold text-white">Exclusive Deals</span>
            </div>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">Active Coupon Codes</h2>
            <p className="mt-2 text-sm text-white/60">Apply at checkout to unlock instant savings</p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {COUPONS.map((c) => (
              <div key={c.code} className={`rounded-xl border p-3 text-center ${c.color}`}>
                <p className="font-mono font-bold text-sm tracking-widest">{c.code}</p>
                <p className="mt-1 text-[11px] leading-tight opacity-80">{c.desc}</p>
              </div>
            ))}
          </div>

          <p className="mt-6 text-center text-xs text-white/40">
            Category discounts (5–8%) are applied automatically. VIP users get an additional 5% loyalty discount.
          </p>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 lg:px-8">
        <Star className="mx-auto mb-4 h-8 w-8 text-amber-400" />
        <h2 className="text-3xl font-bold text-gray-900">Ready to upgrade your setup?</h2>
        <p className="mt-3 text-gray-500">
          Browse our full catalog and use a coupon code to save up to 20% on your first order.
        </p>
        <Link to="/products" className="btn-primary mt-6 text-base px-8 py-3 shadow-xl">
          Browse All Products
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  )
}
