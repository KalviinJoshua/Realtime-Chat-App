import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthSessionExpiredError, type AuthUser } from '../services/auth'
import type { Conversation } from '../services/conversations'
import {
  getMessages,
  markConversationReadRest,
  sendMessageRest,
  type MessageItem,
} from '../services/messages'
import { getSocket } from '../services/socket'
import { formatLastSeen } from '../utils/formatPresence'
import Avatar from './Avatar'

interface ChatAreaProps {
  conversation: Conversation | null
  currentUser: AuthUser
  onBackMobile: () => void
  onSessionExpired: () => void
}

const MAX_MESSAGE_LENGTH = 5000
const PAGE_SIZE = 30
const TYPING_INACTIVITY_MS = 2500
const TYPING_SAFETY_CLEAR_MS = 7000

const STATUS_RANK: Record<string, number> = {
  failed: -1,
  sending: 0,
  sent: 1,
  delivered: 2,
  read: 3,
}

function canAdvanceStatus(
  currentStatus: MessageItem['status'],
  nextStatus: MessageItem['status'],
): boolean {
  const currentRank = STATUS_RANK[currentStatus || 'sent'] ?? 1
  const nextRank = STATUS_RANK[nextStatus || 'sent'] ?? 1
  return nextRank > currentRank
}

function formatMessageTime(dateValue: string): string {
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatDeliveryLabel(status?: MessageItem['status']): string {
  switch (status) {
    case 'sending':
      return 'Sending...'
    case 'delivered':
      return 'Delivered'
    case 'read':
      return 'Read'
    case 'sent':
      return 'Sent'
    default:
      return ''
  }
}

export default function ChatArea({
  conversation,
  currentUser,
  onBackMobile,
  onSessionExpired,
}: ChatAreaProps) {
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState<string | null>(null)
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({})

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null)
  const isNearBottomRef = useRef(true)
  const isTypingActiveRef = useRef(false)
  const lastTypingEmitRef = useRef(0)
  const typingStopTimerRef = useRef<number | null>(null)
  const remoteTypingTimersRef = useRef<Record<string, number>>({})

  const conversationId = conversation?.id ?? null

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    window.requestAnimationFrame(() => {
      bottomAnchorRef.current?.scrollIntoView({ behavior, block: 'end' })
    })
  }, [])

  const emitReadReceipt = useCallback((activeConvId: string) => {
    const socket = getSocket()
    if (socket.connected) {
      socket.emit('message:read', { conversationId: activeConvId })
    } else {
      void markConversationReadRest(activeConvId).catch(() => {
        // Ignore transient REST read errors
      })
    }
  }, [])

  const stopLocalTyping = useCallback((activeConvId: string | null) => {
    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current)
      typingStopTimerRef.current = null
    }
    if (isTypingActiveRef.current && activeConvId) {
      isTypingActiveRef.current = false
      const socket = getSocket()
      if (socket.connected) {
        socket.emit('typing:stop', { conversationId: activeConvId })
      }
    }
  }, [])

  // Load initial message history when active conversation changes
  const loadInitialMessages = useCallback(
    async (activeConversationId: string) => {
      setIsLoadingHistory(true)
      setHistoryError(null)
      try {
        const response = await getMessages(activeConversationId, 1, PAGE_SIZE)
        setMessages(response.messages)
        setPage(response.pagination.page)
        setHasMore(response.pagination.hasMore)
        isNearBottomRef.current = true
        scrollToBottom('auto')

        const hasUnreadIncoming = response.messages.some(
          (m) => m.sender.id !== currentUser.id && m.status !== 'read',
        )
        if (hasUnreadIncoming) {
          emitReadReceipt(activeConversationId)
        }
      } catch (err) {
        if (err instanceof AuthSessionExpiredError) {
          onSessionExpired()
          return
        }
        setHistoryError(
          err instanceof Error ? err.message : 'Failed to load messages.',
        )
      } finally {
        setIsLoadingHistory(false)
      }
    },
    [currentUser.id, emitReadReceipt, onSessionExpired, scrollToBottom],
  )

  useEffect(() => {
    if (!conversationId) {
      return
    }

    let cancelled = false
    const timer = window.setTimeout(async () => {
      setIsLoadingHistory(true)
      setHistoryError(null)
      try {
        const response = await getMessages(conversationId, 1, PAGE_SIZE)
        if (cancelled) return
        setMessages(response.messages)
        setPage(response.pagination.page)
        setHasMore(response.pagination.hasMore)
        isNearBottomRef.current = true
        scrollToBottom('auto')

        const hasUnreadIncoming = response.messages.some(
          (m) => m.sender.id !== currentUser.id && m.status !== 'read',
        )
        if (hasUnreadIncoming) {
          emitReadReceipt(conversationId)
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof AuthSessionExpiredError) {
          onSessionExpired()
          return
        }
        setHistoryError(
          err instanceof Error ? err.message : 'Failed to load messages.',
        )
      } finally {
        if (!cancelled) {
          setIsLoadingHistory(false)
        }
      }
    }, 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [conversationId, currentUser.id, emitReadReceipt, onSessionExpired, scrollToBottom])

  // Join conversation room and subscribe to real-time messages, typing, and receipts
  useEffect(() => {
    if (!conversationId) {
      return
    }

    const socket = getSocket()

    const joinRoom = () => {
      socket.emit('conversation:join', { conversationId })
    }

    if (socket.connected) {
      joinRoom()
    }

    const handleNewMessage = (payload: {
      message: MessageItem
      clientTempId?: string
    }) => {
      const incoming = payload?.message
      if (!incoming || incoming.conversationId !== conversationId) {
        return
      }

      setMessages((prev) => {
        if (payload.clientTempId) {
          const tempIdx = prev.findIndex(
            (m) => m.clientTempId === payload.clientTempId,
          )
          if (tempIdx !== -1) {
            const next = [...prev]
            next[tempIdx] = incoming
            return next
          }
        }

        if (prev.some((m) => m.id === incoming.id)) {
          return prev
        }

        return [...prev, incoming]
      })

      if (incoming.sender.id !== currentUser.id) {
        // Clear typing indicator for sender and mark incoming message read
        setTypingUsers((prev) => {
          if (!prev[incoming.sender.id]) return prev
          const next = { ...prev }
          delete next[incoming.sender.id]
          return next
        })
        emitReadReceipt(conversationId)
      }

      if (incoming.sender.id === currentUser.id || isNearBottomRef.current) {
        scrollToBottom('smooth')
      }
    }

    const handleMessageStatus = (payload: {
      conversationId: string
      messageIds: string[]
      status: 'delivered' | 'read'
      deliveredAt?: string
    }) => {
      if (!payload || payload.conversationId !== conversationId) return
      const idSet = new Set(payload.messageIds)

      setMessages((prev) =>
        prev.map((m) => {
          if (!idSet.has(m.id)) return m
          if (!canAdvanceStatus(m.status, payload.status)) return m
          return {
            ...m,
            status: payload.status,
            deliveredAt: payload.deliveredAt ?? m.deliveredAt,
          }
        }),
      )
    }

    const handleMessagesRead = (payload: {
      conversationId: string
      messageIds: string[]
      readAt?: string
    }) => {
      if (!payload || payload.conversationId !== conversationId) return
      const idSet = new Set(payload.messageIds)

      setMessages((prev) =>
        prev.map((m) => {
          if (!idSet.has(m.id)) return m
          if (!canAdvanceStatus(m.status, 'read')) return m
          return {
            ...m,
            status: 'read',
            readAt: payload.readAt ?? m.readAt,
          }
        }),
      )
    }

    const handleTypingUpdate = (payload: {
      conversationId: string
      userId: string
      userName: string
      isTyping: boolean
    }) => {
      if (
        !payload ||
        payload.conversationId !== conversationId ||
        payload.userId === currentUser.id
      ) {
        return
      }

      const existingTimer = remoteTypingTimersRef.current[payload.userId]
      if (existingTimer) {
        window.clearTimeout(existingTimer)
        delete remoteTypingTimersRef.current[payload.userId]
      }

      if (payload.isTyping) {
        setTypingUsers((prev) => ({
          ...prev,
          [payload.userId]: payload.userName,
        }))

        remoteTypingTimersRef.current[payload.userId] = window.setTimeout(() => {
          setTypingUsers((prev) => {
            if (!prev[payload.userId]) return prev
            const next = { ...prev }
            delete next[payload.userId]
            return next
          })
          delete remoteTypingTimersRef.current[payload.userId]
        }, TYPING_SAFETY_CLEAR_MS)
      } else {
        setTypingUsers((prev) => {
          if (!prev[payload.userId]) return prev
          const next = { ...prev }
          delete next[payload.userId]
          return next
        })
      }
    }

    socket.on('connect', joinRoom)
    socket.on('message:new', handleNewMessage)
    socket.on('message:status', handleMessageStatus)
    socket.on('message:read', handleMessagesRead)
    socket.on('typing:update', handleTypingUpdate)

    const remoteTimers = remoteTypingTimersRef.current

    return () => {
      stopLocalTyping(conversationId)
      for (const timerId of Object.values(remoteTimers)) {
        window.clearTimeout(timerId)
      }

      socket.off('connect', joinRoom)
      socket.off('message:new', handleNewMessage)
      socket.off('message:status', handleMessageStatus)
      socket.off('message:read', handleMessagesRead)
      socket.off('typing:update', handleTypingUpdate)

      if (socket.connected) {
        socket.emit('conversation:leave', { conversationId })
      }
    }
  }, [
    conversationId,
    currentUser.id,
    emitReadReceipt,
    scrollToBottom,
    stopLocalTyping,
  ])

  // Load older messages when scrolling upward
  const loadOlderMessages = useCallback(async () => {
    if (!conversationId || !hasMore || isLoadingOlder || isLoadingHistory) {
      return
    }

    const container = scrollContainerRef.current
    const prevScrollHeight = container?.scrollHeight ?? 0
    const prevScrollTop = container?.scrollTop ?? 0

    setIsLoadingOlder(true)
    try {
      const nextPage = page + 1
      const response = await getMessages(conversationId, nextPage, PAGE_SIZE)

      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id))
        const older = response.messages.filter((m) => !existingIds.has(m.id))
        return [...older, ...prev]
      })
      setPage(response.pagination.page)
      setHasMore(response.pagination.hasMore)

      window.requestAnimationFrame(() => {
        if (container) {
          const newScrollHeight = container.scrollHeight
          container.scrollTop = newScrollHeight - prevScrollHeight + prevScrollTop
        }
      })
    } catch (err) {
      if (err instanceof AuthSessionExpiredError) {
        onSessionExpired()
        return
      }
      setSendError(
        err instanceof Error ? err.message : 'Failed to load older messages.',
      )
    } finally {
      setIsLoadingOlder(false)
    }
  }, [
    conversationId,
    hasMore,
    isLoadingOlder,
    isLoadingHistory,
    page,
    onSessionExpired,
  ])

  const handleScroll = () => {
    const container = scrollContainerRef.current
    if (!container) return

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight
    isNearBottomRef.current = distanceFromBottom < 100

    if (container.scrollTop < 60 && hasMore && !isLoadingOlder && !isLoadingHistory) {
      void loadOlderMessages()
    }
  }

  const handleDraftChange = (value: string) => {
    setDraft(value)

    if (!conversationId) return
    const socket = getSocket()
    if (!socket.connected) return

    if (!value.trim()) {
      stopLocalTyping(conversationId)
      return
    }

    const now = Date.now()
    if (!isTypingActiveRef.current || now - lastTypingEmitRef.current > 2000) {
      isTypingActiveRef.current = true
      lastTypingEmitRef.current = now
      socket.emit('typing:start', { conversationId })
    }

    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current)
    }
    typingStopTimerRef.current = window.setTimeout(() => {
      stopLocalTyping(conversationId)
    }, TYPING_INACTIVITY_MS)
  }

  const dispatchMessage = useCallback(
    async (trimmedContent: string, existingTempId?: string) => {
      if (!conversationId) return

      const clientTempId =
        existingTempId ||
        `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const nowIso = new Date().toISOString()

      const optimisticMessage: MessageItem = {
        id: clientTempId,
        clientTempId,
        conversationId,
        sender: currentUser,
        content: trimmedContent,
        createdAt: nowIso,
        updatedAt: nowIso,
        status: 'sending',
      }

      setSendError(null)
      setMessages((prev) => {
        if (existingTempId) {
          return prev.map((m) =>
            m.clientTempId === existingTempId ? optimisticMessage : m,
          )
        }
        return [...prev, optimisticMessage]
      })
      scrollToBottom('smooth')

      const socket = getSocket()
      if (socket.connected) {
        socket.emit(
          'message:send',
          { conversationId, content: trimmedContent, clientTempId },
          (ack?: { ok: boolean; message?: MessageItem; messageText?: string }) => {
            if (ack?.ok && ack.message) {
              const saved = ack.message
              setMessages((prev) => {
                const tempIdx = prev.findIndex(
                  (m) => m.clientTempId === clientTempId,
                )
                if (tempIdx !== -1) {
                  const next = [...prev]
                  next[tempIdx] = saved
                  return next
                }
                if (prev.some((m) => m.id === saved.id)) {
                  return prev
                }
                return [...prev, saved]
              })
            } else if (ack && !ack.ok) {
              const errMsg =
                (ack as { message?: string }).message ||
                'Failed to send message.'
              setSendError(errMsg)
              setMessages((prev) =>
                prev.map((m) =>
                  m.clientTempId === clientTempId
                    ? { ...m, status: 'failed', error: errMsg }
                    : m,
                ),
              )
            }
          },
        )
        return
      }

      // Fallback to REST when socket is disconnected
      try {
        const response = await sendMessageRest(conversationId, trimmedContent)
        const saved = response.message
        setMessages((prev) => {
          const tempIdx = prev.findIndex((m) => m.clientTempId === clientTempId)
          if (tempIdx !== -1) {
            const next = [...prev]
            next[tempIdx] = saved
            return next
          }
          if (prev.some((m) => m.id === saved.id)) {
            return prev
          }
          return [...prev, saved]
        })
      } catch (err) {
        if (err instanceof AuthSessionExpiredError) {
          onSessionExpired()
          return
        }
        const errMsg =
          err instanceof Error ? err.message : 'Failed to send message.'
        setSendError(errMsg)
        setMessages((prev) =>
          prev.map((m) =>
            m.clientTempId === clientTempId
              ? { ...m, status: 'failed', error: errMsg }
              : m,
          ),
        )
      }
    },
    [conversationId, currentUser, onSessionExpired, scrollToBottom],
  )

  const handleSend = () => {
    const trimmed = draft.trim()
    if (!trimmed) return

    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setSendError(`Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`)
      return
    }

    stopLocalTyping(conversationId)
    setDraft('')
    void dispatchMessage(trimmed)
  }

  const handleDismissFailed = (clientTempId: string) => {
    setMessages((prev) => prev.filter((m) => m.clientTempId !== clientTempId))
  }

  const handleComposerKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  if (!conversation || !conversation.otherParticipant) {
    return (
      <section className="flex h-full flex-1 flex-col items-center justify-center bg-slate-950 px-6 text-center">
        <div className="max-w-md rounded-2xl border border-slate-800/90 bg-slate-900/50 p-8 shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600/20 text-2xl font-bold text-indigo-300">
            N
          </div>
          <h2 className="text-xl font-bold text-white">Welcome to NexusChat</h2>
          <p className="mt-2 text-sm text-slate-400">
            Select an existing conversation from the sidebar or search for
            people to start a new direct chat.
          </p>
        </div>
      </section>
    )
  }

  const participant = conversation.otherParticipant
  const trimmedDraft = draft.trim()
  const isSendDisabled =
    trimmedDraft.length === 0 || trimmedDraft.length > MAX_MESSAGE_LENGTH

  const typingNames = Object.values(typingUsers)
  const typingLabel =
    typingNames.length === 1
      ? `${typingNames[0]} is typing...`
      : typingNames.length > 1
        ? `${typingNames[0]} and others are typing...`
        : ''

  return (
    <section className="flex h-full flex-1 flex-col bg-slate-950">
      {/* Conversation Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/50 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            className="cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 md:hidden"
          >
            Back
          </button>
          <Avatar
            name={participant.name}
            avatarUrl={participant.avatarUrl}
            isOnline={participant.isOnline}
          />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-white sm:text-base">
              {participant.name}
            </h2>
            <p className="truncate text-xs text-slate-400">
              <span
                className={
                  participant.isOnline ? 'font-medium text-emerald-400' : ''
                }
              >
                {formatLastSeen(participant.isOnline, participant.lastSeen)}
              </span>
              {participant.bio ? ` • ${participant.bio}` : ''}
            </p>
          </div>
        </div>
      </header>

      {/* Scrollable Message History */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 sm:px-6"
      >
        {hasMore && !isLoadingHistory && (
          <div className="mb-4 flex justify-center">
            <button
              type="button"
              disabled={isLoadingOlder}
              onClick={() => {
                void loadOlderMessages()
              }}
              className="cursor-pointer rounded-full border border-slate-700 bg-slate-900 px-3.5 py-1 text-xs font-medium text-slate-300 transition hover:border-indigo-500/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoadingOlder ? 'Loading older messages...' : 'Load older messages'}
            </button>
          </div>
        )}

        {isLoadingHistory && (
          <div className="space-y-4 py-4" aria-label="Loading messages">
            {[false, true, false, true].map((isOwnSkeleton, idx) => (
              <div
                key={idx}
                className={`flex animate-pulse ${isOwnSkeleton ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`h-14 rounded-2xl ${
                    isOwnSkeleton
                      ? 'w-52 bg-indigo-900/40'
                      : 'w-60 bg-slate-800/70'
                  }`}
                />
              </div>
            ))}
          </div>
        )}

        {!isLoadingHistory && historyError && (
          <div className="mx-auto my-8 max-w-md rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-center text-sm text-rose-200">
            <p>{historyError}</p>
            <button
              type="button"
              onClick={() => {
                void loadInitialMessages(conversation.id)
              }}
              className="mt-2 cursor-pointer text-xs font-semibold text-rose-100 underline"
            >
              Retry
            </button>
          </div>
        )}

        {!isLoadingHistory && !historyError && messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <div className="max-w-sm rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
              <p className="text-sm font-semibold text-white">
                Say hello to {participant.name}
              </p>
              <p className="mt-1.5 text-xs text-slate-400">
                No messages here yet. Send a message below to start the
                conversation.
              </p>
            </div>
          </div>
        )}

        {!isLoadingHistory && !historyError && messages.length > 0 && (
          <div className="space-y-3">
            {messages.map((msg) => {
              const isOwn = msg.sender.id === currentUser.id
              const isFailed = msg.status === 'failed'
              const isSending = msg.status === 'sending'
              const deliveryLabel = isOwn
                ? formatDeliveryLabel(msg.status || 'sent')
                : ''

              return (
                <div
                  key={msg.clientTempId || msg.id}
                  className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${
                      isOwn
                        ? isFailed
                          ? 'rounded-br-sm border border-rose-500/50 bg-rose-950/60 text-rose-100'
                          : 'rounded-br-sm bg-indigo-600 text-white'
                        : 'rounded-bl-sm border border-slate-800 bg-slate-900 text-slate-100'
                    } ${isSending ? 'opacity-75' : ''}`}
                  >
                    {!isOwn && (
                      <p className="mb-0.5 text-[11px] font-semibold text-indigo-300">
                        {msg.sender.name}
                      </p>
                    )}
                    <p className="wrap-break-word whitespace-pre-wrap leading-relaxed">
                      {msg.content}
                    </p>
                    <div
                      className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                        isOwn ? 'text-indigo-200/80' : 'text-slate-400'
                      }`}
                    >
                      <span>{formatMessageTime(msg.createdAt)}</span>
                      {isOwn && deliveryLabel && (
                        <span
                          className={
                            msg.status === 'read'
                              ? 'font-semibold text-sky-200'
                              : ''
                          }
                        >
                          {deliveryLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {isFailed && msg.clientTempId && (
                    <div className="mt-1 flex items-center gap-2 text-xs text-rose-300">
                      <span>{msg.error || 'Failed to send'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void dispatchMessage(msg.content, msg.clientTempId)
                        }}
                        className="cursor-pointer font-semibold underline hover:text-rose-200"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismissFailed(msg.clientTempId!)}
                        className="cursor-pointer text-slate-400 hover:text-slate-200"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div ref={bottomAnchorRef} />
      </div>

      {/* Typing Indicator */}
      {typingLabel && (
        <div className="flex items-center gap-2 border-t border-slate-800/60 bg-slate-950/90 px-4 py-1.5 text-xs text-slate-400 sm:px-6">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.3s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.15s]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-400" />
          </span>
          <span>{typingLabel}</span>
        </div>
      )}

      {/* Composer */}
      <footer className="shrink-0 border-t border-slate-800 bg-slate-900/60 px-4 py-3 sm:px-6">
        {sendError && (
          <div className="mb-2 flex items-center justify-between rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">
            <span>{sendError}</span>
            <button
              type="button"
              onClick={() => setSendError(null)}
              className="ml-3 cursor-pointer font-semibold text-rose-100 hover:underline"
            >
              Close
            </button>
          </div>
        )}

        <div className="flex items-end gap-2.5">
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={`Message ${participant.name}...`}
            aria-label="Message input"
            className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
          <button
            type="button"
            disabled={isSendDisabled}
            onClick={handleSend}
            className="h-[42px] shrink-0 cursor-pointer rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send
          </button>
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>Enter to send • Shift+Enter for new line</span>
          {trimmedDraft.length > MAX_MESSAGE_LENGTH - 500 && (
            <span
              className={
                trimmedDraft.length > MAX_MESSAGE_LENGTH
                  ? 'text-rose-400'
                  : 'text-slate-400'
              }
            >
              {trimmedDraft.length}/{MAX_MESSAGE_LENGTH}
            </span>
          )}
        </div>
      </footer>
    </section>
  )
}
