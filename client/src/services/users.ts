import { authenticatedRequest, type AuthUser } from './auth'

export interface PaginationInfo {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface SearchUsersResponse {
  success: boolean
  users: AuthUser[]
  pagination: PaginationInfo
}

export interface UpdateProfilePayload {
  name?: string
  bio?: string
  avatarUrl?: string
}

export interface UpdateProfileResponse {
  success: boolean
  message: string
  user: AuthUser
}

export async function searchUsers(
  query: string,
  page = 1,
  limit = 20,
): Promise<SearchUsersResponse> {
  const params = new URLSearchParams({
    q: query,
    page: String(page),
    limit: String(limit),
  })

  return authenticatedRequest<SearchUsersResponse>(
    `/api/users/search?${params.toString()}`,
    { method: 'GET' },
  )
}

export async function updateProfile(
  payload: UpdateProfilePayload,
): Promise<UpdateProfileResponse> {
  return authenticatedRequest<UpdateProfileResponse>('/api/users/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}
