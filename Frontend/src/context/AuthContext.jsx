import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api, { extractApiError, setLogoutHandler } from '../services/api'
import { useToast } from './ToastContext'

const AuthContext = createContext(null)

const DEMO_USERS = [
  { id: 1, email: 'admin@sentinelai.com', first_name: 'Admin', last_name: 'Sentinel', role: 'admin', organization: 1, organization_name: 'Defenders AI' },
  { id: 2, email: 'user@sentinelai.com', first_name: 'Portal', last_name: 'User', role: 'user', organization: 1, organization_name: 'Defenders AI' },
]

export function AuthProvider({ children }) {
  const { toast } = useToast()
  const [token, setToken] = useState(() => {
    const saved = localStorage.getItem('access_token')
    return saved && saved !== 'mock_access_token' ? saved : null
  })
  const [refreshToken, setRefreshToken] = useState(() => {
    const saved = localStorage.getItem('refresh_token')
    return saved && saved !== 'mock_refresh_token' ? saved : null
  })
  const [currentUser, setCurrentUser] = useState(null)
  const [isSimulatedMode, setIsSimulatedMode] = useState(false)
  const [isAuthLoading, setIsAuthLoading] = useState(Boolean(token))
  const [authError, setAuthError] = useState('')

  const getDefaultRoute = useCallback((role) => {
    return role === 'user' ? '/chat' : '/dashboard'
  }, [])

  const clearSession = useCallback((message = '') => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    setToken(null)
    setRefreshToken(null)
    setCurrentUser(null)
    setIsSimulatedMode(false)
    if (message) {
      setAuthError(message)
      toast.warning(message)
    }
  }, [toast])

  useEffect(() => {
    setLogoutHandler((msg) => clearSession(msg))
  }, [clearSession])

  const loadProfile = useCallback(async () => {
    if (!token || isSimulatedMode) {
      setIsAuthLoading(false)
      return
    }
    // Only block ProtectedRoute with loading state on initial profile fetch
    setCurrentUser((prev) => {
      if (!prev) setIsAuthLoading(true)
      return prev
    })
    try {
      const res = await api.get('/auth/profile/')
      setCurrentUser(res.data)
      setAuthError('')
    } catch (err) {
      const msg = extractApiError(err, 'Session invalid or expired. Please sign in again.')
      clearSession(msg)
    } finally {
      setIsAuthLoading(false)
    }
  }, [token, isSimulatedMode, clearSession])

  useEffect(() => {
    if (token && !isSimulatedMode) {
      loadProfile()
    } else if (!isSimulatedMode) {
      setIsAuthLoading(false)
    }
  }, [token, isSimulatedMode, loadProfile])

  const login = async (email, password) => {
    setIsAuthLoading(true)
    setAuthError('')
    try {
      const res = await api.post('/auth/login/', { email, password })
      const { access, refresh } = res.data
      localStorage.setItem('access_token', access)
      localStorage.setItem('refresh_token', refresh)
      setIsSimulatedMode(false)
      setToken(access)
      setRefreshToken(refresh)
      const profileRes = await api.get('/auth/profile/')
      setCurrentUser(profileRes.data)
      toast.success('Signed in successfully.')
      return profileRes.data
    } catch (err) {
      const msg = extractApiError(err, 'Invalid email or password.')
      setAuthError(msg)
      toast.error(msg)
      throw err
    } finally {
      setIsAuthLoading(false)
    }
  }

  const register = async ({ email, password, confirmPassword, firstName, lastName, role }) => {
    setIsAuthLoading(true)
    setAuthError('')
    try {
      const res = await api.post('/auth/register/', {
        email,
        password,
        confirm_password: confirmPassword,
        first_name: firstName,
        last_name: lastName,
        role,
      })
      const { access, refresh } = res.data
      localStorage.setItem('access_token', access)
      localStorage.setItem('refresh_token', refresh)
      setIsSimulatedMode(false)
      setToken(access)
      setRefreshToken(refresh)
      const profileRes = await api.get('/auth/profile/')
      setCurrentUser(profileRes.data)
      toast.success('Account created successfully.')
      return profileRes.data
    } catch (err) {
      const msg = extractApiError(err, 'Registration failed.')
      setAuthError(msg)
      toast.error(msg)
      throw err
    } finally {
      setIsAuthLoading(false)
    }
  }

  const enterDemoMode = (demoRole = 'admin') => {
    const matched = DEMO_USERS.find((u) => u.role === demoRole) || DEMO_USERS[0]
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    setToken(null)
    setRefreshToken(null)
    setAuthError('')
    setIsSimulatedMode(true)
    setCurrentUser(matched)
    toast.info(`Entered Offline Demo Mode as ${matched.role.toUpperCase()}.`)
    return matched
  }

  const logout = async () => {
    if (!isSimulatedMode && token && refreshToken) {
      try {
        await api.post('/auth/logout/', { refresh: refreshToken })
      } catch {
        // Proceed with local logout even if server blacklist fails
      }
    }
    clearSession()
    toast.info('Logged out.')
  }

  const updateCurrentUser = (updated) => {
    setCurrentUser((prev) => (prev ? { ...prev, ...updated } : updated))
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        refreshToken,
        currentUser,
        isSimulatedMode,
        isAuthLoading,
        authError,
        setAuthError,
        login,
        register,
        logout,
        enterDemoMode,
        loadProfile,
        updateCurrentUser,
        getDefaultRoute,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}

