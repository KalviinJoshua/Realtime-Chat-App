import { useCallback, useEffect, useRef, useState } from 'react'
import ChatArea from '../components/ChatArea'
import ChatSidebar from '../components/ChatSidebar'
import ConfirmDialog from '../components/ConfirmDialog'
import ProfileModal from '../components/ProfileModal'
import { useAuth } from '../context/useAuth'
import { useToast } from '../context/useToast'
import { AuthSessionExpiredError } from '../services/auth'
import {
  createOrGetConversation,
  getConversations,
  type Conversation,
  type ConversationLastMessage,
} from '../services/conversations'
import { getSocket } from '../services/socket'

export default function Dashboard() {
  const { user, updateUser, logout } = useAuth()
  const { showToast } = useToast()

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null)
  const [isLoadingConversations, setIsLoadingConversations] = useState(true)
  const [conversationsError, setConversationsError] = useState<string | null>(null)
  const [startingChatUserId, setStartingChatUserId] = useState<string | null>(
    null,
  )
  const [actionError, setActionError] = useState<string | null>(null)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false)
  const [presenceByUserId, setPresenceByUserId] = useState<
    Record<string, { isOnline: boolean; lastSeen: string | null }>
  >({})

  const selectedConversationIdRef = useRef<string | null>(null)
  useEffect(() => {
    selectedConversationIdRef.current = selectedConversation?.id ?? null
  }, [selectedConversation?.id])

  const handleSessionExpired = useCallback(() => {
    logout()
  }, [logout])

  const loadConversations = useCallback(async () => {
    setIsLoadingConversations(true)
    setConversationsError(null)
    try {
      const response = await getConversations()
      setConversations(response.conversations)
    } catch (err) {
      if (err instanceof AuthSessionExpiredError) {
        handleSessionExpired()
        return
      }
      setConversationsError(
        err instanceof Error ? err.message : 'Failed to load conversations.',
      )
    } finally {
      setIsLoadingConversations(false)
    }
  }, [handleSessionExpired])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadConversations()
    }, 0)

    return () => {
      window.clearTimeout(timer)
    }
  }, [loadConversations])

  useEffect(() => {
    const socket = getSocket()

    const handleConnect = () => {
      socket.emit('presence:sync')
    }

    const applyPresenceUpdates = (
      updates: Array<{ userId: string; isOnline: boolean; lastSeen: string | null }>,
    ) => {
      if (!updates || updates.length === 0) return

      const updateMap = new Map(updates.map((u) => [u.userId, u]))

      setPresenceByUserId((prev) => {
        const next = { ...prev }
        for (const u of updates) {
          next[u.userId] = { isOnline: u.isOnline, lastSeen: u.lastSeen }
        }
        return next
      })

      setConversations((prev) =>
        prev.map((conv) => {
          const other = conv.otherParticipant
          if (!other) return conv
          const match = updateMap.get(other.id)
          if (!match) return conv
          return {
            ...conv,
            otherParticipant: {
              ...other,
              isOnline: match.isOnline,
              lastSeen: match.lastSeen,
            },
          }
        }),
      )

      setSelectedConversation((prev) => {
        if (!prev?.otherParticipant) return prev
        const match = updateMap.get(prev.otherParticipant.id)
        if (!match) return prev
        return {
          ...prev,
          otherParticipant: {
            ...prev.otherParticipant,
            isOnline: match.isOnline,
            lastSeen: match.lastSeen,
          },
        }
      })
    }

    const handlePresenceSync = (payload: {
      users?: Array<{ userId: string; isOnline: boolean; lastSeen: string | null }>
    }) => {
      if (payload?.users) {
        applyPresenceUpdates(payload.users)
      }
    }

    const handlePresenceUpdate = (payload: {
      userId: string
      isOnline: boolean
      lastSeen: string | null
    }) => {
      if (payload?.userId) {
        applyPresenceUpdates([payload])
      }
    }

    const handleConversationUpdated = (payload: {
      conversationId: string
      lastMessage: ConversationLastMessage
      lastMessageAt: string
    }) => {
      setConversations((prev) => {
        const exists = prev.some((conv) => conv.id === payload.conversationId)
        if (!exists) {
          void loadConversations()
          return prev
        }

        const isIncomingForUnselected =
          payload.lastMessage.senderId !== user?.id &&
          selectedConversationIdRef.current !== payload.conversationId

        const updated = prev.map((conv) =>
          conv.id === payload.conversationId
            ? {
                ...conv,
                lastMessage: payload.lastMessage,
                lastMessageAt: payload.lastMessageAt,
                unreadCount: isIncomingForUnselected
                  ? (conv.unreadCount ?? 0) + 1
                  : conv.unreadCount,
              }
            : conv,
        )

        updated.sort((a, b) => {
          const timeA = new Date(a.lastMessageAt || a.updatedAt).getTime()
          const timeB = new Date(b.lastMessageAt || b.updatedAt).getTime()
          return timeB - timeA
        })

        return updated
      })
    }

    const handleMessagesRead = (payload: {
      conversationId: string
      readerId?: string
    }) => {
      if (!payload?.conversationId) return
      if (payload.readerId && payload.readerId === user?.id) {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === payload.conversationId
              ? { ...conv, unreadCount: 0 }
              : conv,
          ),
        )
      }
    }

    socket.on('connect', handleConnect)
    socket.on('presence:sync', handlePresenceSync)
    socket.on('presence:update', handlePresenceUpdate)
    socket.on('conversation:updated', handleConversationUpdated)
    socket.on('message:read', handleMessagesRead)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('presence:sync', handlePresenceSync)
      socket.off('presence:update', handlePresenceUpdate)
      socket.off('conversation:updated', handleConversationUpdated)
      socket.off('message:read', handleMessagesRead)
    }
  }, [loadConversations, user?.id])

  const handleStartChat = async (targetUserId: string) => {
    setStartingChatUserId(targetUserId)
    setActionError(null)
    try {
      const response = await createOrGetConversation(targetUserId)
      const activeConversation = response.conversation
      setSelectedConversation(activeConversation)
      await loadConversations()
    } catch (err) {
      if (err instanceof AuthSessionExpiredError) {
        handleSessionExpired()
        return
      }
      const msg =
        err instanceof Error ? err.message : 'Unable to start conversation.'
      setActionError(msg)
      showToast(msg, 'error')
    } finally {
      setStartingChatUserId(null)
    }
  }

  if (!user) {
    return null
  }

  const showMobileChat = Boolean(selectedConversation)

  return (
    <div className="flex h-dvh w-full overflow-x-hidden overflow-y-hidden bg-slate-950 text-slate-100">
      {/* Sidebar: full width on mobile when no chat selected, fixed width on md+ */}
      <div
        className={`${
          showMobileChat ? 'hidden md:flex' : 'flex'
        } h-full w-full shrink-0 md:w-80 lg:w-96`}
      >
        <ChatSidebar
          currentUser={user}
          conversations={conversations}
          selectedConversationId={selectedConversation?.id ?? null}
          isLoadingConversations={isLoadingConversations}
          conversationsError={conversationsError}
          startingChatUserId={startingChatUserId}
          presenceByUserId={presenceByUserId}
          onSelectConversation={(conv) => {
            setSelectedConversation(conv)
            setConversations((prev) =>
              prev.map((c) =>
                c.id === conv.id ? { ...c, unreadCount: 0 } : c,
              ),
            )
          }}
          onStartChat={(userId) => {
            void handleStartChat(userId)
          }}
          onRetryConversations={() => {
            void loadConversations()
          }}
          onOpenProfile={() => setIsProfileOpen(true)}
          onLogout={() => setIsLogoutConfirmOpen(true)}
          onSessionExpired={handleSessionExpired}
        />
      </div>

      {/* Main chat area */}
      <div
        className={`${
          showMobileChat ? 'flex' : 'hidden md:flex'
        } h-full min-w-0 flex-1 flex-col`}
      >
        {actionError && (
          <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            {actionError}
          </div>
        )}
        <ChatArea
          key={selectedConversation?.id ?? 'empty'}
          conversation={selectedConversation}
          currentUser={user}
          onBackMobile={() => setSelectedConversation(null)}
          onSessionExpired={handleSessionExpired}
        />
      </div>

      {isProfileOpen && (
        <ProfileModal
          user={user}
          onClose={() => setIsProfileOpen(false)}
          onUpdated={(updatedUser) => {
            updateUser(updatedUser)
            showToast('Profile updated', 'success')
            void loadConversations()
          }}
          onSessionExpired={handleSessionExpired}
        />
      )}

      {isLogoutConfirmOpen && (
        <ConfirmDialog
          title="Sign out of NexusChat?"
          description="You will be disconnected from real-time messaging until you sign back in."
          confirmLabel="Sign Out"
          isDestructive
          onCancel={() => setIsLogoutConfirmOpen(false)}
          onConfirm={() => {
            setIsLogoutConfirmOpen(false)
            logout()
          }}
        />
      )}
    </div>
  )
}
