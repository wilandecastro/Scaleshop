import { SlidersHorizontal, X } from 'lucide-react'
import clsx from 'clsx'
import type { SortOption } from '../../types'

interface Filters {
  category: string
  minPrice: string
  maxPrice: string
  sort: SortOption
}

interface Props {
  filters: Filters
  onChange: (filters: Filters) => void
  onReset: () => void
  totalResults: number
}

const CATEGORIES = [
  { value: '',            label: 'All Categories' },
  { value: 'electronics', label: '🖥️ Electronics' },
  { value: 'furniture',   label: '🪑 Furniture' },
]

const PRICE_RANGES = [
  { min: '',  max: '',   label: 'Any Price' },
  { min: '0', max: '50',  label: 'Under $50' },
  { min: '50', max: '100', label: '$50 – $100' },
  { min: '100', max: '250', label: '$100 – $250' },
  { min: '250', max: '',   label: '$250+' },
]

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'default',     label: 'Featured' },
  { value: 'price-asc',   label: 'Price: Low → High' },
  { value: 'price-desc',  label: 'Price: High → Low' },
  { value: 'rating-desc', label: 'Top Rated' },
  { value: 'name-asc',    label: 'Name A–Z' },
]

export default function ProductFilters({ filters, onChange, onReset, totalResults }: Props) {
  const hasActiveFilters =
    filters.category !== '' ||
    filters.minPrice !== '' ||
    filters.maxPrice !== '' ||
    filters.sort !== 'default'

  return (
    <aside className="w-full lg:w-60 flex-shrink-0">
      <div className="card p-4 sticky top-20">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-brand-600" />
            <span className="font-semibold text-gray-900 text-sm">Filters</span>
          </div>
          {hasActiveFilters && (
            <button
              onClick={onReset}
              className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-800 font-medium"
            >
              <X className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <p className="text-xs text-gray-400 mb-4">{totalResults} product{totalResults !== 1 ? 's' : ''}</p>

        {/* Sort */}
        <div className="mb-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
            Sort By
          </label>
          <select
            value={filters.sort}
            onChange={(e) => onChange({ ...filters, sort: e.target.value as SortOption })}
            className="input text-sm py-2"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        {/* Category */}
        <div className="mb-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
            Category
          </label>
          <div className="flex flex-col gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                onClick={() => onChange({ ...filters, category: cat.value })}
                className={clsx(
                  'rounded-lg px-3 py-2 text-sm text-left transition-all',
                  filters.category === cat.value
                    ? 'bg-brand-600 text-white font-semibold'
                    : 'text-gray-700 hover:bg-gray-100',
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Price Range */}
        <div className="mb-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
            Price Range
          </label>
          <div className="flex flex-col gap-1.5">
            {PRICE_RANGES.map((range) => {
              const active = filters.minPrice === range.min && filters.maxPrice === range.max
              return (
                <button
                  key={range.label}
                  onClick={() => onChange({ ...filters, minPrice: range.min, maxPrice: range.max })}
                  className={clsx(
                    'rounded-lg px-3 py-2 text-sm text-left transition-all',
                    active
                      ? 'bg-brand-600 text-white font-semibold'
                      : 'text-gray-700 hover:bg-gray-100',
                  )}
                >
                  {range.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Custom price inputs */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
            Custom Price
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              placeholder="Min"
              value={filters.minPrice}
              onChange={(e) => onChange({ ...filters, minPrice: e.target.value })}
              className="input text-sm py-1.5 w-1/2"
              min={0}
            />
            <input
              type="number"
              placeholder="Max"
              value={filters.maxPrice}
              onChange={(e) => onChange({ ...filters, maxPrice: e.target.value })}
              className="input text-sm py-1.5 w-1/2"
              min={0}
            />
          </div>
        </div>
      </div>
    </aside>
  )
}
