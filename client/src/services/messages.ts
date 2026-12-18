import { authenticatedRequest, type AuthUser } from './auth'

export type MessageDeliveryStatus = 'sent' | 'delivered' | 'read'

export interface MessageItem {
  id: string
  conversationId: string
  sender: AuthUser
  content: string
  createdAt: string
  updatedAt: string
  deliveredAt?: string | null
  readAt?: string | null
  status?: MessageDeliveryStatus | 'sending' | 'failed'
  clientTempId?: string
  error?: string
}

export interface PaginationInfo {
  page: number
  limit: number
  total: number
  totalPages: number
  hasMore: boolean
}

export interface MessagesResponse {
  success: boolean
  messages: MessageItem[]
  pagination: PaginationInfo
}

export interface SendMessageResponse {
  success: boolean
  message: MessageItem
}

export async function getMessages(
  conversationId: string,
  page = 1,
  limit = 30,
): Promise<MessagesResponse> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })

  return authenticatedRequest<MessagesResponse>(
    `/api/messages/${encodeURIComponent(conversationId)}?${params.toString()}`,
    { method: 'GET' },
  )
}

export async function sendMessageRest(
  conversationId: string,
  content: string,
): Promise<SendMessageResponse> {
  return authenticatedRequest<SendMessageResponse>('/api/messages', {
    method: 'POST',
    body: JSON.stringify({ conversationId, content }),
  })
}

export interface MarkReadResponse {
  success: boolean
  conversationId: string
  updatedCount: number
  messageIds: string[]
  readAt: string | null
}

export async function markConversationReadRest(
  conversationId: string,
): Promise<MarkReadResponse> {
  return authenticatedRequest<MarkReadResponse>(
    `/api/messages/${encodeURIComponent(conversationId)}/read`,
    { method: 'PATCH' },
  )
}
