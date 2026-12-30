import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  MessageCircle,
  X,
  Send,
  Sparkles,
  ArrowUpRight,
  Mic,
  MicOff,
  Volume2,
  Square,
  Trash2,
} from 'lucide-react'
import { api } from '../services/api'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'

const BOT_UI = {
  en: {
    title: 'NayanaBot — AI Welfare Assistant',
    sub: 'West Godavari Guidance • Bilingual Telugu & English',
    placeholder: 'Ask about schemes, ration card, status...',
    thinking: 'Thinking...',
    clearTitle: 'Clear conversation',
    closeTitle: 'Close NayanaBot',
    micStart: 'Speak (English / Telugu)',
    micStop: 'Stop listening',
    listening: 'Listening... speak now',
    readAloud: 'Read aloud',
    stopVoice: 'Stop voice',
    voiceUnsupported: 'Speech recognition is not supported in this browser.',
    ttsNoTelugu: 'Telugu voice is not installed in this browser/OS. Try Chrome/Edge with Telugu speech pack.',
    ttsUnsupported: 'Text-to-speech is not supported in this browser.',
    errorMsg: 'Sorry, I could not reach NayanaBot right now. Please try again shortly.',
    detectedBadge: 'Detected',
    autoLabel: 'Auto',
    welcome:
      'Namaste! I am **NayanaBot**, the NyayaSetu AI Welfare Assistant for West Godavari District, Andhra Pradesh.\n\n' +
      'I can converse naturally in both **English** and **తెలుగు (Telugu)** to help with family registration, ' +
      'ration card & optional income certificate details, PwBD & UDID, medical certificates, welfare schemes, and tracking.',
    suggestions: [
      'How do I register my ration card?',
      'How do I check my subsidy eligibility?',
      'Explain PwBD categories & UDID',
      'How are medical certificates verified?',
    ],
  },
  te: {
    title: 'నయనబాట్ (NayanaBot) — AI సంక్షేమ సహాయకుడు',
    sub: 'పశ్చిమ గోదావరి మార్గదర్శకం • తెలుగు & English',
    placeholder: 'పథకాలు, రేషన్ కార్డు, స్థితి గురించి అడగండి...',
    thinking: 'ఆలోచిస్తోంది...',
    clearTitle: 'సంభాషణను క్లియర్ చేయండి',
    closeTitle: 'నయనబాట్ మూసివేయండి',
    micStart: 'మాట్లాడండి (తెలుగు / English)',
    micStop: 'వినడం ఆపండి',
    listening: 'వింటోంది... ఇప్పుడు మాట్లాడండి',
    readAloud: 'వినండి',
    stopVoice: 'వాయిస్ ఆపండి',
    voiceUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ (Speech-to-Text) అందుబాటులో లేదు.',
    ttsNoTelugu: 'ఈ బ్రౌజర్/పరికరంలో తెలుగు వాయిస్ ప్యాక్ ఇన్‌స్టాల్ కాలేదు. Chrome/Edge సెట్టింగ్స్‌లో Telugu వాయిస్ జోడించండి.',
    ttsUnsupported: 'ఈ బ్రౌజర్‌లో Text-to-Speech అందుబాటులో లేదు.',
    errorMsg: 'క్షమించండి, ప్రస్తుతం నయనబాట్ సేవ అందుబాటులో లేదు. దయచేసి కాసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.',
    detectedBadge: 'గుర్తించిన భాష',
    autoLabel: 'ఆటో',
    welcome:
      'నమస్కారం! నేను **నయనబాట్ (NayanaBot)** — పశ్చిమ గోదావరి జిల్లా, ఆంధ్రప్రదేశ్ న్యాయసేతు AI సంక్షేమ సహాయకుడిని.\n\n' +
      'కుటుంబ నమోదు, రేషన్ కార్డు & ఐచ్ఛిక ఆదాయ సర్టిఫికేట్, PwBD & UDID, వైద్య ధృవీకరణ పత్రాలు, ' +
      'సంక్షేమ పథకాలు మరియు దరఖాస్తు స్థితి తెలుసుకోవడంలో నేను మీకు **తెలుగులో** మరియు **English** లో సహాయం చేస్తాను.',
    suggestions: [
      'నేను సబ్సిడీకి అర్హుడినా?',
      'నా రేషన్ కార్డు నంబర్ ఎలా వెరిఫై చేయాలి?',
      'నా subsidy application status ఎలా check చేయాలి?',
      'వైద్య ధృవీకరణ పత్రం ఎలా అప్‌లోడ్ చేయాలి?',
    ],
  },
}

function getInitialMessage(mode) {
  const effective = mode === 'te' ? 'te' : 'en'
  const copy = BOT_UI[effective]
  return {
    role: 'assistant',
    lang: effective,
    text: copy.welcome,
    suggestions: copy.suggestions,
    links: [],
  }
}

function stripMarkdown(text) {
  return String(text || '').replace(/\*\*/g, '').replace(/\*/g, '').replace(/•/g, ', ')
}

function renderFormattedText(text) {
  return String(text || '').split('\n').map((line, i) => {
    const parts = line.split(/(\*\*.*?\*\*)/g)
    return (
      <p key={i} className={i > 0 ? 'mt-1.5' : ''}>
        {parts.map((p, idx) =>
          p.startsWith('**') && p.endsWith('**') ? (
            <strong key={idx} className="font-semibold text-navy-900">{p.slice(2, -2)}</strong>
          ) : (
            <span key={idx}>{p.replaceAll('*', '')}</span>
          )
        )}
      </p>
    )
  })
}

export function FloatingAssistant() {
  const { lang: siteLang, setLang: setSiteLang } = useLanguage()
  const { user } = useAuth()
  const location = useLocation()
  const bottomRef = useRef(null)
  const recognitionRef = useRef(null)

  const [open, setOpen] = useState(false)
  const [chatLang, setChatLang] = useState(() => {
    try {
      const saved = localStorage.getItem('nayanabot_lang')
      if (saved === 'te' || saved === 'en' || saved === 'auto') return saved
      return siteLang === 'te' ? 'te' : 'en'
    } catch {
      return siteLang === 'te' ? 'te' : 'en'
    }
  })
  const [messages, setMessages] = useState(() => [getInitialMessage(chatLang)])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [listening, setListening] = useState(false)
  const [speakingIdx, setSpeakingIdx] = useState(null)
  const [voiceNote, setVoiceNote] = useState('')

  // Sync persisted user preference when citizen logs in
  useEffect(() => {
    if (user?.preferred_language && ['en', 'te', 'auto'].includes(user.preferred_language)) {
      setChatLang(user.preferred_language)
      try {
        localStorage.setItem('nayanabot_lang', user.preferred_language)
      } catch {
        // ignore
      }
      if (user.preferred_language === 'te' || user.preferred_language === 'en') {
        setSiteLang(user.preferred_language, false)
      }
    }
  }, [user?.id, user?.preferred_language])

  // When the website language toggle switches between EN/TE, sync NayanaBot immediately
  useEffect(() => {
    if (chatLang !== 'auto' && siteLang !== chatLang) {
      setChatLang(siteLang)
      try {
        localStorage.setItem('nayanabot_lang', siteLang)
      } catch {
        // ignore
      }
      setMessages((prev) => (prev.length === 1 && prev[0].role === 'assistant' ? [getInitialMessage(siteLang)] : prev))
    }
  }, [siteLang])

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  // Cleanup speech on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop()
        window.speechSynthesis?.cancel()
      } catch {
        // ignore
      }
    }
  }, [])

  const uiLang = chatLang === 'te' ? 'te' : (chatLang === 'auto' ? siteLang : 'en')
  const ui = BOT_UI[uiLang] || BOT_UI.en

  const handleSelectChatLang = (next) => {
    setChatLang(next)
    setVoiceNote('')
    try {
      localStorage.setItem('nayanabot_lang', next)
    } catch {
      // ignore
    }
    if (next === 'te' || next === 'en') {
      setSiteLang(next, true)
    } else if (user) {
      api.put('/auth/language', { language: 'auto' }).catch(() => {})
    }
    if (messages.length === 1 && messages[0].role === 'assistant') {
      setMessages([getInitialMessage(next === 'auto' ? siteLang : next)])
    }
  }

  const clearConversation = () => {
    stopVoice()
    setVoiceNote('')
    setMessages([getInitialMessage(chatLang === 'auto' ? siteLang : chatLang)])
  }

  const stopVoice = () => {
    try {
      window.speechSynthesis?.cancel()
    } catch {
      // ignore
    }
    setSpeakingIdx(null)
  }

  const speakMessage = (text, msgLang, idx) => {
    setVoiceNote('')
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceNote(ui.ttsUnsupported)
      return
    }
    if (speakingIdx === idx) {
      stopVoice()
      return
    }
    stopVoice()

    const voices = window.speechSynthesis.getVoices() || []
    const isTelugu = msgLang === 'te' || /[\u0C00-\u0C7F]/.test(text)
    const targetPrefix = isTelugu ? 'te' : 'en'
    const matchingVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith(isTelugu ? 'te-in' : 'en-in')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix))

    if (isTelugu && !matchingVoice) {
      setVoiceNote(ui.ttsNoTelugu)
      return
    }

    const utter = new SpeechSynthesisUtterance(stripMarkdown(text))
    utter.lang = isTelugu ? 'te-IN' : 'en-IN'
    if (matchingVoice) utter.voice = matchingVoice
    utter.rate = 0.96
    utter.onend = () => setSpeakingIdx(null)
    utter.onerror = () => setSpeakingIdx(null)
    setSpeakingIdx(idx)
    window.speechSynthesis.speak(utter)
  }

  const toggleMic = () => {
    setVoiceNote('')
    if (listening) {
      try {
        recognitionRef.current?.stop()
      } catch {
        // ignore
      }
      setListening(false)
      return
    }

    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
    if (!SR) {
      setVoiceNote(ui.voiceUnsupported)
      return
    }

    try {
      const recog = new SR()
      recog.lang = uiLang === 'te' ? 'te-IN' : 'en-IN'
      recog.interimResults = false
      recog.maxAlternatives = 1
      recog.onstart = () => setListening(true)
      recog.onend = () => setListening(false)
      recog.onerror = (ev) => {
        setListening(false)
        if (ev.error === 'language-not-supported') {
          setVoiceNote(ui.ttsNoTelugu)
        } else {
          setVoiceNote(`${ui.voiceUnsupported} (${ev.error})`)
        }
      }
      recog.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || ''
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
        }
      }
      recognitionRef.current = recog
      recog.start()
    } catch {
      setListening(false)
      setVoiceNote(ui.voiceUnsupported)
    }
  }

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if (!text || sending) return
    setInput('')
    setVoiceNote('')
    const historyPayload = messages
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }))

    setMessages((prev) => [...prev, { role: 'user', text }])
    setSending(true)
    try {
      const res = await api.post('/assistant/chat', {
        message: text,
        current_page: location.pathname,
        language: chatLang,
        history: historyPayload,
      })
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          lang: res.data.language || uiLang,
          detected_language: res.data.detected_language,
          provider: res.data.provider,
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
          lang: uiLang,
          text: ui.errorMsg,
          suggestions: ui.suggestions.slice(0, 2),
          links: [{ label: uiLang === 'te' ? 'పథకాలు చూడండి' : 'Browse Schemes', to: '/schemes' }],
        },
      ])
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div
          role="dialog"
          aria-label="NayanaBot AI Welfare Assistant"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[400px] h-[540px] max-h-[80vh] rounded-2xl border border-amber-300 bg-[#FFFDF8] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-navy-900 to-navy-800 px-3.5 py-2.5 text-white space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-8 w-8 rounded-full bg-amber-500 flex items-center justify-center shrink-0 shadow-sm">
                  <Sparkles className="h-4 w-4 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold leading-tight text-white truncate">{ui.title}</p>
                  <p className="text-[10px] text-amber-200 truncate">{ui.sub}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={clearConversation}
                  title={ui.clearTitle}
                  aria-label={ui.clearTitle}
                  className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 hover:text-white"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => { stopVoice(); setOpen(false) }}
                  aria-label={ui.closeTitle}
                  className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Bilingual Language Toggle + Auto Detection */}
            <div className="flex items-center gap-1 bg-white/10 rounded-lg p-0.5 text-[11px] font-semibold">
              {[
                { key: 'te', label: 'తెలుగు' },
                { key: 'en', label: 'English' },
                { key: 'auto', label: `${ui.autoLabel} (Auto)` },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectChatLang(opt.key)}
                  className={`flex-1 rounded-md py-1 px-2 transition ${
                    chatLang === opt.key
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'text-slate-100 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs bg-[#FFFBF2]">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-sm ${
                    m.role === 'user'
                      ? 'bg-amber-600 text-white rounded-br-sm'
                      : 'bg-white text-navy-900 border border-amber-200 rounded-bl-sm'
                  }`}
                >
                  {m.role === 'user' ? m.text : renderFormattedText(m.text)}

                  {m.role === 'assistant' && (
                    <div className="mt-2 pt-1.5 border-t border-amber-100 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                      <span className="uppercase font-semibold">
                        {m.lang === 'te' ? 'తెలుగు' : 'EN'}
                        {chatLang === 'auto' && m.detected_language ? ` • ${ui.detectedBadge}: ${m.detected_language}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakMessage(m.text, m.lang, idx)}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-navy-800 hover:bg-amber-100"
                        title={speakingIdx === idx ? ui.stopVoice : ui.readAloud}
                      >
                        {speakingIdx === idx ? (
                          <>
                            <Square className="h-3 w-3 text-rose-600 fill-rose-600" /> {ui.stopVoice}
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5 text-amber-700" /> {ui.readAloud}
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {m.links?.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.links.map((lk, i) => (
                      <Link
                        key={i}
                        to={lk.to}
                        onClick={() => setOpen(false)}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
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
                        className="rounded-full bg-white border border-amber-300 px-2.5 py-1 text-[11px] font-medium text-navy-900 hover:bg-amber-100 transition text-left"
                      >
                        {sg}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="inline-flex items-center gap-2 rounded-full bg-white border border-amber-200 px-3 py-1.5 text-[11px] text-amber-800 font-semibold shadow-sm">
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                {ui.thinking}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {voiceNote && (
            <div className="px-3 py-1.5 bg-amber-50 border-t border-amber-200 text-[11px] text-amber-900">
              {voiceNote}
            </div>
          )}

          {listening && (
            <div className="px-3 py-1.5 bg-rose-50 border-t border-rose-200 text-[11px] font-semibold text-rose-700 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-600 animate-pulse" />
              {ui.listening} ({uiLang === 'te' ? 'te-IN' : 'en-IN'})
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="border-t border-amber-200 bg-white p-2.5 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? ui.micStop : ui.micStart}
              title={listening ? ui.micStop : ui.micStart}
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition border ${
                listening
                  ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              aria-label="Ask NayanaBot"
              placeholder={ui.placeholder}
              className="flex-1 rounded-xl border border-amber-200 bg-[#FFFBF2] px-3 py-2 text-xs text-navy-900 focus:border-amber-500 focus:outline-none"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="h-9 w-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 hover:bg-amber-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Persistent Floating Toggle */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? ui.closeTitle : 'Open NayanaBot AI Welfare Assistant'}
        className="h-14 w-14 rounded-full bg-amber-500 text-white shadow-xl border-2 border-white flex items-center justify-center hover:bg-amber-600 hover:scale-105 transition"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  )
}
