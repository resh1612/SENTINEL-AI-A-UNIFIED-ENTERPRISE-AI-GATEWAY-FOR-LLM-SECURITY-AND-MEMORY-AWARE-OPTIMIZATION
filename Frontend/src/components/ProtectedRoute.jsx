import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Loading from './Loading'

export default function ProtectedRoute({ children, allowedRoles }) {
  const { currentUser, isAuthLoading, getDefaultRoute } = useAuth()

  if (isAuthLoading) {
    return <Loading message="Verifying session..." />
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />
  }

  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    return <Navigate to={getDefaultRoute(currentUser.role)} replace />
  }

  return children
}

