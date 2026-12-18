import { useState } from 'react'

interface AvatarProps {
  name: string
  avatarUrl?: string
  isOnline?: boolean
  size?: 'sm' | 'md' | 'lg'
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function Avatar({
  name,
  avatarUrl,
  isOnline,
  size = 'md',
}: AvatarProps) {
  const [imageFailed, setImageFailed] = useState(false)

  const sizeClasses =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-14 w-14 text-base'
        : 'h-11 w-11 text-sm'

  const dotSizeClasses =
    size === 'sm'
      ? 'h-2.5 w-2.5'
      : size === 'lg'
        ? 'h-3.5 w-3.5'
        : 'h-3 w-3'

  const showImage = Boolean(avatarUrl?.trim()) && !imageFailed

  return (
    <div className="relative shrink-0">
      {showImage ? (
        <img
          src={avatarUrl}
          alt={name}
          onError={() => setImageFailed(true)}
          className={`${sizeClasses} rounded-full border border-slate-700 object-cover`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${sizeClasses} flex items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-600/25 font-semibold text-indigo-200`}
        >
          {getInitials(name)}
        </div>
      )}

      {typeof isOnline === 'boolean' && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`${dotSizeClasses} absolute right-0 bottom-0 rounded-full ring-2 ring-slate-900 ${
            isOnline ? 'bg-emerald-400' : 'bg-slate-500'
          }`}
        />
      )}
    </div>
  )
}
