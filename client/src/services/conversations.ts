import { authenticatedRequest, type AuthUser } from './auth'

export interface ConversationLastMessage {
  id: string
  content: string
  senderId: string
  createdAt: string
}

export interface Conversation {
  id: string
  participants: AuthUser[]
  otherParticipant: AuthUser | null
  lastMessage: ConversationLastMessage | null
  lastMessageAt: string | null
  unreadCount?: number
  createdAt: string
  updatedAt: string
}

export interface ConversationsListResponse {
  success: boolean
  totalUnreadCount?: number
  conversations: Conversation[]
}

export interface ConversationResponse {
  success: boolean
  created?: boolean
  conversation: Conversation
}

export async function getConversations(): Promise<ConversationsListResponse> {
  return authenticatedRequest<ConversationsListResponse>('/api/conversations', {
    method: 'GET',
  })
}

export async function getConversationById(
  conversationId: string,
): Promise<ConversationResponse> {
  return authenticatedRequest<ConversationResponse>(
    `/api/conversations/${encodeURIComponent(conversationId)}`,
    { method: 'GET' },
  )
}

export async function createOrGetConversation(
  participantId: string,
): Promise<ConversationResponse> {
  return authenticatedRequest<ConversationResponse>('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ participantId }),
  })
}
