import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MessageCircle, X, Send, Sparkles, ArrowUpRight } from 'lucide-react'
import { api } from '../services/api'

const INITIAL_MSG = {
  role: 'assistant',
  text:
    'Namaste! I am the **NyayaSetu AI Welfare Assistant** for West Godavari District, Andhra Pradesh.\n\n' +
    'I can help you register your family, understand ration cards & income certificates, ' +
    'enter PwBD & UDID details, upload medical certificates, discover welfare schemes, and track verification status.',
  suggestions: [
    'How do I register my family?',
    'Which schemes may suit my family?',
    'Explain ration card vs income certificate',
    'Explain PwBD categories & UDID',
  ],
  links: [],
}

function renderFormattedText(text) {
  return String(text || '').split('\n').map((line, i) => {
    const parts = line.split(/(\*\*.*?\*\*)/g)
    return (
      <p key={i} className={i > 0 ? 'mt-1.5' : ''}>
        {parts.map((p, idx) =>
          p.startsWith('**') && p.endsWith('**') ? (
            <strong key={idx} className="font-semibold text-brand-ink">{p.slice(2, -2)}</strong>
          ) : (
            <span key={idx}>{p.replaceAll('*', '')}</span>
          )
        )}
      </p>
    )
  })
}

export function FloatingAssistant() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([INITIAL_MSG])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const location = useLocation()
  const bottomRef = useRef(null)

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if (!text || sending) return
    setInput('')
    setMessages((prev) => [...prev, { role: 'user', text }])
    setSending(true)
    try {
      const res = await api.post('/assistant/chat', {
        message: text,
        current_page: location.pathname,
      })
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.data.reply,
          suggestions: res.data.suggestions || [],
          links: res.data.links || [],
        },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Sorry, I could not reach the assistant service right now. Please try again in a moment.',
          suggestions: ['How do I register my family?', 'Browse schemes'],
          links: [{ label: 'Browse Schemes', to: '/schemes' }],
        },
      ])
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {/* Compact Popup Window */}
      {open && (
        <div
          role="dialog"
          aria-label="NyayaSetu AI Welfare Assistant"
          className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[370px] h-[490px] max-h-[75vh] rounded-2xl border border-amber-300 bg-brand-cream shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-3 flex items-center justify-between text-white">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-full bg-white/95 flex items-center justify-center shadow-sm">
                <Sparkles className="h-4 w-4 text-amber-600" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight text-white">NyayaSetu AI Welfare Assistant</p>
                <p className="text-[10px] text-amber-50">West Godavari Guidance &bull; Does not approve schemes</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Assistant"
              className="rounded-lg p-1 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-sm ${
                    m.role === 'user'
                      ? 'bg-amber-500 text-white rounded-br-sm'
                      : 'bg-white text-brand-ink border border-amber-200 rounded-bl-sm'
                  }`}
                >
                  {m.role === 'user' ? m.text : renderFormattedText(m.text)}
                </div>

                {m.links?.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.links.map((lk, i) => (
                      <Link
                        key={i}
                        to={lk.to}
                        onClick={() => setOpen(false)}
                        className="inline-flex items-center gap-1 rounded-full bg-brand-peach border border-amber-300 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-200"
                      >
                        {lk.label} <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    ))}
                  </div>
                )}

                {m.role === 'assistant' && idx === messages.length - 1 && m.suggestions?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.suggestions.map((sg, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => sendMessage(sg)}
                        className="rounded-full bg-white border border-amber-300 px-2.5 py-1 text-[11px] font-medium text-brand-ink hover:bg-brand-peach transition"
                      >
                        {sg}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="text-[11px] text-amber-700 font-medium px-2">Thinking...</div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="border-t border-amber-200 bg-white p-2.5 flex items-center gap-2"
          >
            <input
              type="text"
              aria-label="Ask NyayaSetu AI Welfare Assistant"
              placeholder="Ask about schemes, UDID, ration card..."
              className="flex-1 rounded-xl border border-amber-200 bg-brand-cream px-3 py-2 text-xs text-brand-ink focus:border-amber-500 focus:outline-none"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center hover:bg-amber-600 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Persistent Circular Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Minimize AI Welfare Assistant' : 'Open NyayaSetu AI Welfare Assistant'}
        className="h-14 w-14 rounded-full bg-amber-500 text-white shadow-xl border-2 border-white flex items-center justify-center hover:bg-amber-600 hover:scale-105 transition"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  )
}
