import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, Loader2, PackageX } from 'lucide-react'
import { searchProducts } from '../api/client'
import ProductCard from '../components/product/ProductCard'
import ProductFilters from '../components/product/ProductFilters'
import type { SortOption, Product } from '../types'

const DEFAULT_FILTERS = {
  category: '',
  minPrice: '',
  maxPrice: '',
  sort: 'default' as SortOption,
}

const PAGE_SIZE = 12

function sortProducts(products: Product[], sort: SortOption): Product[] {
  const arr = [...products]
  switch (sort) {
    case 'price-asc':   return arr.sort((a, b) => a.price - b.price)
    case 'price-desc':  return arr.sort((a, b) => b.price - a.price)
    case 'rating-desc': return arr.sort((a, b) => b.rating - a.rating)
    case 'name-asc':    return arr.sort((a, b) => a.name.localeCompare(b.name))
    default:            return arr
  }
}

export default function ProductsPage() {
  const [searchParams] = useSearchParams()
  const [filters, setFilters] = useState({
    category: searchParams.get('category') ?? '',
    minPrice: searchParams.get('minPrice') ?? '',
    maxPrice: searchParams.get('maxPrice') ?? '',
    sort: (searchParams.get('sort') ?? 'default') as SortOption,
  })
  const [query, setQuery] = useState(searchParams.get('query') ?? '')
  const [liveQuery, setLiveQuery] = useState(query)
  const [page, setPage] = useState(1)

  // Sync URL params → filters on first load
  useEffect(() => {
    setFilters({
      category: searchParams.get('category') ?? '',
      minPrice: searchParams.get('minPrice') ?? '',
      maxPrice: searchParams.get('maxPrice') ?? '',
      sort: (searchParams.get('sort') ?? 'default') as SortOption,
    })
    setQuery(searchParams.get('query') ?? '')
    setLiveQuery(searchParams.get('query') ?? '')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Build API query params (no client-side sort yet — sort is applied in-memory)
  const apiParams = useMemo(() => ({
    query: liveQuery || undefined,
    category: filters.category || undefined,
    minPrice: filters.minPrice ? Number(filters.minPrice) : undefined,
    maxPrice: filters.maxPrice ? Number(filters.maxPrice) : undefined,
    limit: 100, // fetch all, paginate client-side
    page: 1,
  }), [liveQuery, filters.category, filters.minPrice, filters.maxPrice])

  const { data, isLoading, isError } = useQuery({
    queryKey: ['products', 'search', apiParams],
    queryFn: () => searchProducts(apiParams),
    placeholderData: (prev) => prev,
  })

  const sorted = useMemo(
    () => sortProducts(data?.products ?? [], filters.sort),
    [data?.products, filters.sort],
  )

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE)
  const paginated  = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function handleFiltersChange(f: typeof filters) {
    setFilters(f)
    setPage(1)
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    setLiveQuery(query)
    setPage(1)
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS)
    setQuery('')
    setLiveQuery('')
    setPage(1)
  }

  const pageTitle =
    filters.category === 'electronics' ? '🖥️ Electronics'
    : filters.category === 'furniture' ? '🪑 Furniture'
    : liveQuery ? `Results for "${liveQuery}"`
    : 'All Products'

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">

      {/* Page heading + search */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">{pageTitle}</h1>

        <form onSubmit={handleSearch} className="mt-4 flex gap-2 max-w-lg">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search products…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input pl-9"
            />
          </div>
          <button type="submit" className="btn-primary">Search</button>
        </form>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Sidebar */}
        <ProductFilters
          filters={filters}
          onChange={handleFiltersChange}
          onReset={resetFilters}
          totalResults={sorted.length}
        />

        {/* Grid */}
        <div className="flex-1">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4 text-gray-400">
              <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
              <p className="text-sm">Loading products…</p>
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-500">
              <PackageX className="h-10 w-10 text-gray-300" />
              <p className="font-medium">Failed to load products</p>
              <p className="text-sm text-gray-400">Check that the API is running on localhost:3000</p>
            </div>
          ) : paginated.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-500">
              <PackageX className="h-10 w-10 text-gray-300" />
              <p className="font-medium">No products found</p>
              <button onClick={resetFilters} className="btn-secondary text-sm">
                Clear Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {paginated.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="btn-secondary px-3 py-2 text-sm"
                  >
                    ← Prev
                  </button>

                  {[...Array(totalPages)].map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setPage(i + 1)}
                      className={`h-9 w-9 rounded-lg text-sm font-medium transition-all ${
                        page === i + 1
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}

                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="btn-secondary px-3 py-2 text-sm"
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
