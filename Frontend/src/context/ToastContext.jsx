import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import ToastContainer from '../components/Toast'

const ToastContext = createContext(null)

let nextToastId = 1

function ToastOverlay({ subscribe }) {
  const [toasts, setToasts] = useState([])

  useEffect(() => {
    return subscribe((action) => {
      if (action.type === 'ADD') {
        setToasts((prev) => [...prev, action.toast])
      } else if (action.type === 'REMOVE') {
        setToasts((prev) => prev.filter((t) => t.id !== action.id))
      }
    })
  }, [subscribe])

  const handleDismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return <ToastContainer toasts={toasts} onDismiss={handleDismiss} />
}

export function ToastProvider({ children }) {
  const listenersRef = useRef(new Set())

  const subscribe = useCallback((listener) => {
    listenersRef.current.add(listener)
    return () => {
      listenersRef.current.delete(listener)
    }
  }, [])

  const emit = useCallback((action) => {
    listenersRef.current.forEach((fn) => fn(action))
  }, [])

  const removeToast = useCallback(
    (id) => {
      emit({ type: 'REMOVE', id })
    },
    [emit]
  )

  const addToast = useCallback(
    (message, type = 'info', duration = 3500) => {
      const id = nextToastId++
      emit({ type: 'ADD', toast: { id, message, type } })
      if (duration > 0) {
        setTimeout(() => {
          emit({ type: 'REMOVE', id })
        }, duration)
      }
      return id
    },
    [emit]
  )

  const contextValue = useMemo(() => {
    const toast = {
      success: (msg, duration) => addToast(msg, 'success', duration),
      error: (msg, duration) => addToast(msg, 'error', duration),
      warning: (msg, duration) => addToast(msg, 'warning', duration),
      info: (msg, duration) => addToast(msg, 'info', duration),
    }
    return { toast, addToast, removeToast }
  }, [addToast, removeToast])

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastOverlay subscribe={subscribe} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}
