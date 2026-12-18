import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  clearStoredToken,
  fetchCurrentUser,
  getStoredToken,
  loginUser,
  registerUser,
  setStoredToken,
  type AuthUser,
  type LoginPayload,
  type RegisterPayload,
} from '../services/auth'
import { AuthContext, type AuthContextValue } from './useAuth'
import { connectSocket, disconnectSocket } from '../services/socket'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [token, setToken] = useState<string | null>(() => getStoredToken())
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()))

  useEffect(() => {
    const existingToken = getStoredToken()
    if (!existingToken) {
      return
    }

    let isMounted = true

    const restoreSession = async () => {
      try {
        const response = await fetchCurrentUser(existingToken)
        if (isMounted) {
          setUser(response.user)
          setToken(existingToken)
        }
      } catch {
        clearStoredToken()
        if (isMounted) {
          setUser(null)
          setToken(null)
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    void restoreSession()

    return () => {
      isMounted = false
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload) => {
    const response = await loginUser(payload)
    setStoredToken(response.token)
    setToken(response.token)
    setUser(response.user)
  }, [])

  const register = useCallback(async (payload: RegisterPayload) => {
    return registerUser(payload)
  }, [])

  const updateUser = useCallback((updatedUser: AuthUser) => {
    setUser(updatedUser)
  }, [])

  const logout = useCallback(() => {
    disconnectSocket()
    clearStoredToken()
    setToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    if (user && token) {
      connectSocket(token)
    } else {
      disconnectSocket()
    }
  }, [user, token])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      isLoading,
      login,
      register,
      updateUser,
      logout,
    }),
    [user, token, isLoading, login, register, updateUser, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
