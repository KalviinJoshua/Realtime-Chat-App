export function formatLastSeen(
  isOnline?: boolean,
  lastSeen?: string | null,
): string {
  if (isOnline) {
    return 'Online'
  }

  if (!lastSeen) {
    return 'Offline'
  }

  const date = new Date(lastSeen)
  if (Number.isNaN(date.getTime())) {
    return 'Offline'
  }

  const now = new Date()
  const diffMs = now.getTime() - date.getTime()

  if (diffMs < 60_000) {
    return 'Last seen just now'
  }

  const diffMinutes = Math.floor(diffMs / 60_000)
  if (diffMinutes < 60) {
    return `Last seen ${diffMinutes} ${diffMinutes === 1 ? 'minute' : 'minutes'} ago`
  }

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (isSameDay) {
    const timeStr = date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    })
    return `Last seen today at ${timeStr}`
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()

  if (isYesterday) {
    return 'Last seen yesterday'
  }

  const dateStr = date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
  return `Last seen ${dateStr}`
}
