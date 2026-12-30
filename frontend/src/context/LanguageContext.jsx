import { createContext, useContext, useState } from 'react'
import { translations } from '../i18n/translations'
import { api } from '../services/api'

const LanguageContext = createContext(null)

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem('nyayasetu_lang')
      return saved === 'te' ? 'te' : 'en'
    } catch {
      return 'en'
    }
  })

  const setLang = (next, syncServer = true) => {
    const normalized = next === 'te' ? 'te' : 'en'
    setLangState(normalized)
    try {
      localStorage.setItem('nyayasetu_lang', normalized)
    } catch {
      // ignore storage errors
    }
    if (syncServer) {
      const token = (() => {
        try {
          return localStorage.getItem('nyayasetu_token')
        } catch {
          return null
        }
      })()
      if (token) {
        api.put('/auth/language', { language: normalized }).catch(() => {})
      }
    }
  }

  const t = translations[lang] || translations.en

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider')
  return ctx
}
