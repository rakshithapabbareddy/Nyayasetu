import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('nyayasetu_user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('nyayasetu_token')
    if (!token) {
      setLoading(false)
      return
    }
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data)
        localStorage.setItem('nyayasetu_user', JSON.stringify(res.data))
      })
      .catch(() => {
        setUser(null)
        localStorage.removeItem('nyayasetu_token')
        localStorage.removeItem('nyayasetu_user')
      })
      .finally(() => setLoading(false))
  }, [])

  const saveSession = (token, userData) => {
    localStorage.setItem('nyayasetu_token', token)
    localStorage.setItem('nyayasetu_user', JSON.stringify(userData))
    setUser(userData)
  }

  const logout = () => {
    localStorage.removeItem('nyayasetu_token')
    localStorage.removeItem('nyayasetu_user')
    setUser(null)
  }

  const refreshUser = async () => {
    const res = await api.get('/auth/me')
    setUser(res.data)
    localStorage.setItem('nyayasetu_user', JSON.stringify(res.data))
    return res.data
  }

  return (
    <AuthContext.Provider value={{ user, loading, saveSession, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
