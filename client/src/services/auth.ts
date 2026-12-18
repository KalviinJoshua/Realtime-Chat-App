import { getApiBaseUrl } from './api'

export interface AuthUser {
  id: string
  name: string
  email: string
  avatarUrl: string
  bio: string
  isOnline: boolean
  lastSeen: string | null
  createdAt: string
  updatedAt: string
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterResponse {
  success: boolean
  message: string
  user: AuthUser
}

export interface LoginResponse {
  success: boolean
  message: string
  token: string
  user: AuthUser
}

export interface MeResponse {
  success: boolean
  user: AuthUser
}

export class AuthSessionExpiredError extends Error {
  constructor(message = 'Your session has expired. Please sign in again.') {
    super(message)
    this.name = 'AuthSessionExpiredError'
  }
}

/**
 * Centralized Bearer token storage for the MVP.
 * Note: For production deployments, consider migrating to secure HttpOnly
 * cookie-based authentication to mitigate XSS token exposure.
 */
const TOKEN_STORAGE_KEY = 'nexuschat_token'

export function getStoredToken(): string | null {
  return window.localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token: string): void {
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function clearStoredToken(): void {
  window.localStorage.removeItem(TOKEN_STORAGE_KEY)
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { message?: string }

  if (response.status === 401) {
    throw new AuthSessionExpiredError(data.message)
  }

  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}`)
  }

  return data
}

export async function authenticatedRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken()
  if (!token) {
    throw new AuthSessionExpiredError('Not authenticated. Please sign in.')
  }

  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  headers.set('Authorization', `Bearer ${token}`)

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
  })

  return parseJsonResponse<T>(response)
}

export async function registerUser(
  payload: RegisterPayload,
): Promise<RegisterResponse> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  })

  const data = (await response.json()) as RegisterResponse & { message?: string }
  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}`)
  }
  return data
}

export async function loginUser(payload: LoginPayload): Promise<LoginResponse> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  })

  const data = (await response.json()) as LoginResponse & { message?: string }
  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}`)
  }
  return data
}

export async function fetchCurrentUser(token: string): Promise<MeResponse> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })

  return parseJsonResponse<MeResponse>(response)
}
