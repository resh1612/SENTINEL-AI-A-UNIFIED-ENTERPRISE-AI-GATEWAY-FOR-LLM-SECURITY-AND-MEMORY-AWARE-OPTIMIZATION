import axios from 'axios'

export const BACKEND_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'

const api = axios.create({
  baseURL: BACKEND_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

let isRefreshing = false
let refreshSubscribers = []
let logoutHandler = null

export const setLogoutHandler = (fn) => {
  logoutHandler = fn
}

const subscribeTokenRefresh = (cb) => {
  refreshSubscribers.push(cb)
}

const onRefreshed = (newToken) => {
  refreshSubscribers.forEach((cb) => cb(newToken))
  refreshSubscribers = []
}

const onRefreshFailed = (err) => {
  refreshSubscribers.forEach((cb) => cb(null, err))
  refreshSubscribers = []
}

// Request interceptor: attach JWT access token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token')
    if (token && token !== 'mock_access_token') {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor: single-flight JWT refresh on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const status = error.response?.status

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/token/refresh') ||
      originalRequest?.url?.includes('/auth/logout')

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      const refreshToken = localStorage.getItem('refresh_token')
      if (!refreshToken || refreshToken === 'mock_refresh_token') {
        if (logoutHandler) logoutHandler('Session expired. Please log in again.')
        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          subscribeTokenRefresh((newToken, refreshErr) => {
            if (refreshErr || !newToken) {
              reject(refreshErr || error)
              return
            }
            originalRequest.headers.Authorization = `Bearer ${newToken}`
            resolve(api(originalRequest))
          })
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const refreshResp = await axios.post(`${BACKEND_URL}/auth/token/refresh/`, {
          refresh: refreshToken,
        })
        const newAccess = refreshResp.data.access
        const newRefresh = refreshResp.data.refresh

        localStorage.setItem('access_token', newAccess)
        if (newRefresh) {
          localStorage.setItem('refresh_token', newRefresh)
        }

        isRefreshing = false
        onRefreshed(newAccess)

        originalRequest.headers.Authorization = `Bearer ${newAccess}`
        return api(originalRequest)
      } catch (refreshErr) {
        isRefreshing = false
        onRefreshFailed(refreshErr)
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        if (logoutHandler) logoutHandler('Session expired. Please log in again.')
        return Promise.reject(refreshErr)
      }
    }

    return Promise.reject(error)
  }
)

export const extractApiError = (error, fallback = 'An unexpected error occurred.') => {
  if (!error) return fallback
  const data = error.response?.data
  if (typeof data === 'string') return data
  if (data?.reason) return data.reason
  if (data?.error) return data.error
  if (data?.detail) return data.detail
  if (data && typeof data === 'object') {
    const firstKey = Object.keys(data)[0]
    if (firstKey) {
      const val = data[firstKey]
      return Array.isArray(val) ? `${firstKey}: ${val[0]}` : `${firstKey}: ${String(val)}`
    }
  }
  return error.message || fallback
}

export default api

