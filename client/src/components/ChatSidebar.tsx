import { useEffect, useState } from 'react'
import { AuthSessionExpiredError, type AuthUser } from '../services/auth'
import type { Conversation } from '../services/conversations'
import { searchUsers } from '../services/users'
import { formatLastSeen } from '../utils/formatPresence'
import Avatar from './Avatar'

interface ChatSidebarProps {
  currentUser: AuthUser
  conversations: Conversation[]
  selectedConversationId: string | null
  isLoadingConversations: boolean
  conversationsError: string | null
  startingChatUserId: string | null
  presenceByUserId?: Record<string, { isOnline: boolean; lastSeen: string | null }>
  onSelectConversation: (conversation: Conversation) => void
  onStartChat: (userId: string) => void
  onRetryConversations: () => void
  onOpenProfile: () => void
  onLogout: () => void
  onSessionExpired: () => void
}

function formatShortTime(dateValue: string | null): string {
  if (!dateValue) return ''
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (isSameDay) {
    return date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    })
  }

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function ChatSidebar({
  currentUser,
  conversations,
  selectedConversationId,
  isLoadingConversations,
  conversationsError,
  startingChatUserId,
  presenceByUserId,
  onSelectConversation,
  onStartChat,
  onRetryConversations,
  onOpenProfile,
  onLogout,
  onSessionExpired,
}: ChatSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<AuthUser[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const trimmedQuery = searchQuery.trim()
  const isSearchMode = trimmedQuery.length > 0
  const totalUnreadCount = conversations.reduce(
    (sum, conv) => sum + (conv.unreadCount ?? 0),
    0,
  )

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    const trimmed = value.trim()
    if (!trimmed) {
      setSearchResults([])
      setSearchError(null)
      setIsSearching(false)
    } else {
      setIsSearching(true)
      setSearchError(null)
    }
  }

  useEffect(() => {
    if (!trimmedQuery) {
      return
    }

    let cancelled = false

    const timer = window.setTimeout(async () => {
      try {
        const response = await searchUsers(trimmedQuery, 1, 20)
        if (!cancelled) {
          setSearchResults(response.users)
        }
      } catch (err) {
        if (err instanceof AuthSessionExpiredError) {
          onSessionExpired()
          return
        }
        if (!cancelled) {
          setSearchError(
            err instanceof Error ? err.message : 'Failed to search users.',
          )
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false)
        }
      }
    }, 300)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [trimmedQuery, onSessionExpired])

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-800 bg-slate-900/75">
      {/* Brand header */}
      <div className="border-b border-slate-800 px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              N
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">
                NexusChat
              </h1>
              <div className="flex items-center gap-2">
                <p className="text-[11px] text-slate-400">Direct Messages</p>
                {totalUnreadCount > 0 && (
                  <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {totalUnreadCount} unread
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* User discovery search */}
        <div className="relative mt-3.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search people by name or email..."
            aria-label="Search users"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-sm text-white placeholder-slate-500 transition outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
          {isSearchMode && (
            <button
              type="button"
              onClick={() => handleSearchChange('')}
              className="mt-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              Clear search
            </button>
          )}
        </div>
      </div>

      {/* Scrollable list: either search results or conversations */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        {isSearchMode ? (
          <div>
            <p className="mb-2 px-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              People
            </p>

            {isSearching && (
              <p className="px-2 py-4 text-sm text-slate-400">
                Searching users...
              </p>
            )}

            {searchError && (
              <div className="mx-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {searchError}
              </div>
            )}

            {!isSearching && !searchError && searchResults.length === 0 && (
              <p className="px-2 py-6 text-center text-sm text-slate-400">
                No users found matching &ldquo;{trimmedQuery}&rdquo;.
              </p>
            )}

            <ul className="space-y-1.5">
              {searchResults.map((person) => {
                const isStarting = startingChatUserId === person.id
                const livePresence = presenceByUserId?.[person.id]
                const isOnline = livePresence
                  ? livePresence.isOnline
                  : person.isOnline
                const lastSeen = livePresence
                  ? livePresence.lastSeen
                  : person.lastSeen

                return (
                  <li
                    key={person.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/40 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar
                        name={person.name}
                        avatarUrl={person.avatarUrl}
                        isOnline={isOnline}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {person.name}
                        </p>
                        <p className="truncate text-xs text-slate-400">
                          {formatLastSeen(isOnline, lastSeen)}
                          {person.bio ? ` • ${person.bio}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isStarting}
                      onClick={() => {
                        onStartChat(person.id)
                        handleSearchChange('')
                      }}
                      className="shrink-0 cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isStarting ? 'Opening...' : 'Start Chat'}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : (
          <div>
            <p className="mb-2 px-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Conversations
            </p>

            {isLoadingConversations && (
              <div className="space-y-2 px-1 py-1" aria-label="Loading conversations">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="flex animate-pulse items-center gap-3 rounded-xl px-3 py-2.5"
                  >
                    <div className="h-11 w-11 shrink-0 rounded-full bg-slate-800" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-3.5 w-2/3 rounded bg-slate-800" />
                      <div className="h-3 w-4/5 rounded bg-slate-800/70" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {conversationsError && (
              <div className="mx-2 space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                <p>{conversationsError}</p>
                <button
                  type="button"
                  onClick={onRetryConversations}
                  className="cursor-pointer font-semibold text-rose-100 underline"
                >
                  Retry
                </button>
              </div>
            )}

            {!isLoadingConversations &&
              !conversationsError &&
              conversations.length === 0 && (
                <div className="px-3 py-8 text-center">
                  <p className="text-sm font-medium text-slate-300">
                    No conversations yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Search for a user above to start your first chat.
                  </p>
                </div>
              )}

            <ul className="space-y-1">
              {conversations.map((conversation) => {
                const other = conversation.otherParticipant
                if (!other) return null
                const isSelected = conversation.id === selectedConversationId
                const unreadCount = conversation.unreadCount ?? 0
                const livePresence = presenceByUserId?.[other.id]
                const isOnline = livePresence
                  ? livePresence.isOnline
                  : other.isOnline

                return (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conversation)}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                        isSelected
                          ? 'border border-indigo-500/40 bg-indigo-600/15'
                          : 'border border-transparent hover:bg-slate-800/60'
                      }`}
                    >
                      <Avatar
                        name={other.name}
                        avatarUrl={other.avatarUrl}
                        isOnline={isOnline}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-white">
                            {other.name}
                          </p>
                          <span className="shrink-0 text-[11px] text-slate-500">
                            {formatShortTime(
                              conversation.lastMessageAt ||
                                conversation.updatedAt,
                            )}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p
                            className={`truncate text-xs ${
                              unreadCount > 0
                                ? 'font-medium text-slate-200'
                                : 'text-slate-400'
                            }`}
                          >
                            {conversation.lastMessage
                              ? conversation.lastMessage.senderId ===
                                currentUser.id
                                ? `You: ${conversation.lastMessage.content}`
                                : conversation.lastMessage.content
                              : 'No messages yet'}
                          </p>
                          {unreadCount > 0 && (
                            <span className="inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Current user profile footer */}
      <div className="border-t border-slate-800 bg-slate-900/90 p-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-slate-800/70"
            title="Edit profile"
          >
            <Avatar
              name={currentUser.name}
              avatarUrl={currentUser.avatarUrl}
              isOnline={true}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {currentUser.name}
              </p>
              <p className="truncate text-xs text-slate-400">
                {currentUser.bio || 'Edit profile'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="shrink-0 cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
          >
            Sign Out
          </button>
        </div>
      </div>
    </aside>
  )
}
