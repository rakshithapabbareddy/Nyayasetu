import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LoadingState } from './UI'

export function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth()
  if (loading) return <LoadingState message="Verifying secure session..." />
  if (!user) {
    const target = allowedRoles?.includes('citizen') ? '/login/citizen' : '/login/officer'
    return <Navigate to={target} replace />
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={user.role === 'citizen' ? '/citizen/dashboard' : '/officer/dashboard'} replace />
  }
  return children
}
