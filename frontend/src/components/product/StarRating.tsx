import { Star } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  rating: number
  size?: 'sm' | 'md'
  showValue?: boolean
}

export default function StarRating({ rating, size = 'sm', showValue = true }: Props) {
  const starSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'

  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={clsx(
              starSize,
              star <= Math.round(rating)
                ? 'fill-amber-400 text-amber-400'
                : 'fill-gray-200 text-gray-200',
            )}
          />
        ))}
      </div>
      {showValue && (
        <span className="text-xs text-gray-500 tabular-nums">{rating.toFixed(1)}</span>
      )}
    </div>
  )
}
