import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import ErrorBanner from '../components/ErrorBanner'
import MarkdownRenderer from '../components/MarkdownRenderer'
import { BookmarkIcon, CopyIcon, MessageIcon, PlusIcon, SendIcon, ShieldIcon } from '../components/Icons'
import { copyToClipboard } from '../utils/clipboard'

const ASSISTANTS = [
  { key: 'general', name: 'General AI Assistant', desc: 'General knowledge, research, programming, writing, and brainstorming.' },
  { key: 'finance', name: 'Finance Assistant', desc: 'Financial reports, invoice generation, budgets, expenses, and cost estimation.' },
  { key: 'legal', name: 'Legal Assistant', desc: 'Contract drafting, legal document reviews, compliance guidance, and clauses.' },
  { key: 'hr', name: 'HR Assistant', desc: 'Offer letters, leave policies, job descriptions, and employee communications.' },
  { key: 'support', name: 'Customer Support Assistant', desc: 'Support emails, ticket replies, complaint handling, and FAQs.' },
  { key: 'technical', name: 'Technical Assistant', desc: 'Programming, debugging, SQL queries, API design, and system architecture.' },
]

export default function Chat() {
  const messagesEndRef = useRef(null)
  const { currentUser, isSimulatedMode } = useAuth()
  const {
    simApps,
    simChatSessions,
    setSimChatSessions,
    simChatMessages,
    setSimChatMessages,
    simSavedResponses,
    setSimSavedResponses,
  } = useDemoData()
  const { toast } = useToast()

  const [activeAssistant, setActiveAssistant] = useState('general')
  const [applications, setApplications] = useState([])
  const [gatewayAppId, setGatewayAppId] = useState('')
  const [chatSessions, setChatSessions] = useState([])
  const [activeSession, setActiveSession] = useState(null)
  const [chatSearch, setChatSearch] = useState('')
  const [chatInput, setChatInput] = useState('')
  const [isSendingMessage, setIsSendingMessage] = useState(false)
  const [chatTerminalLines, setChatTerminalLines] = useState([])
  const [error, setError] = useState('')

  const appendTerminal = (text, type = 'info') => {
    setChatTerminalLines((prev) => [...prev, { text, type, timestamp: new Date().toLocaleTimeString() }])
  }

  // Load sessions & applications without resetting activeSession on state updates
  const loadChatData = useCallback(async (assistantKey) => {
    setError('')
    const orgId = currentUser?.organization || 1
    if (isSimulatedMode) {
      const apps = simApps.filter((a) => a.organization === orgId)
      setApplications(apps)
      setGatewayAppId((prev) => prev || (apps.length > 0 ? String(apps[0].id) : ''))
      setChatSessions(simChatSessions.filter((s) => s.assistant === assistantKey))
      return
    }

    try {
      const [sessRes, appsRes] = await Promise.all([
        api.get('/portal/chats/', { params: { assistant: assistantKey } }),
        api.get('/applications/'),
      ])
      setChatSessions(sessRes.data)
      setApplications(appsRes.data)
      setGatewayAppId((prev) => {
        if (prev && appsRes.data.some((a) => String(a.id) === String(prev))) return prev
        return appsRes.data.length > 0 ? String(appsRes.data[0].id) : ''
      })
    } catch (err) {
      setError(extractApiError(err, 'Failed to load chat workspace.'))
    }
  }, [isSimulatedMode, currentUser?.organization]) // intentionally omit simChatSessions/gatewayAppId so creating/sending never resets the open chat

  // Reset active session ONLY when switching assistant tabs
  useEffect(() => {
    setActiveSession(null)
    loadChatData(activeAssistant)
  }, [activeAssistant, loadChatData])

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [activeSession?.messages, isSendingMessage])

  const handleSelectSession = async (session) => {
    if (isSimulatedMode) {
      const msgs = simChatMessages.filter((m) => m.session === session.id)
      setActiveSession({ ...session, messages: msgs })
      return
    }
    try {
      const res = await api.get(`/portal/chats/${session.id}/`)
      setActiveSession(res.data)
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load chat messages.'))
    }
  }

  const handleCreateSession = async () => {
    if (isSimulatedMode) {
      const nextId = simChatSessions.reduce((max, s) => Math.max(max, s.id), 0) + 1
      const newSess = {
        id: nextId,
        assistant: activeAssistant,
        title: 'New Chat',
        created_at: new Date().toISOString(),
        messages: [],
      }
      setSimChatSessions((prev) => [newSess, ...prev])
      setChatSessions((prev) => [newSess, ...prev])
      setActiveSession(newSess)
      return
    }
    try {
      const res = await api.post('/portal/chats/', { assistant: activeAssistant, title: 'New Chat' })
      const created = { ...res.data, messages: res.data.messages || [] }
      setChatSessions((prev) => [created, ...prev])
      setActiveSession(created)
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to create chat session.'))
    }
  }

  const handleDeleteSession = async (sessionId, e) => {
    e.stopPropagation()
    if (isSimulatedMode) {
      setSimChatSessions((prev) => prev.filter((s) => s.id !== sessionId))
      setChatSessions((prev) => prev.filter((s) => s.id !== sessionId))
      if (activeSession?.id === sessionId) setActiveSession(null)
      return
    }
    try {
      await api.delete(`/portal/chats/${sessionId}/`)
      setChatSessions((prev) => prev.filter((s) => s.id !== sessionId))
      if (activeSession?.id === sessionId) setActiveSession(null)
      toast.info('Conversation deleted.')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete conversation.'))
    }
  }

  const handleSaveResponse = async (promptText, responseText) => {
    if (isSimulatedMode) {
      setSimSavedResponses([
        {
          id: simSavedResponses.length + 1,
          prompt: promptText,
          response: responseText,
          created_at: new Date().toISOString(),
        },
        ...simSavedResponses,
      ])
      toast.success('Response bookmarked (Demo Mode).')
      return
    }
    try {
      await api.post('/portal/saved-responses/', { prompt: promptText, response: responseText })
      toast.success('Response bookmarked.')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to bookmark response.'))
    }
  }

  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!chatInput.trim() || !activeSession) return
    if (!gatewayAppId) {
      toast.warning('No AI application selected. Register an AI Application with an API key first.')
      return
    }

    const promptText = chatInput.trim()
    const targetSessionId = activeSession.id
    setChatInput('')
    setIsSendingMessage(true)

    const userMsg = { sender: 'user', text: promptText, created_at: new Date().toISOString() }
    setActiveSession((prev) =>
      prev
        ? {
            ...prev,
            title: prev.title === 'New Chat' ? promptText.slice(0, 40) : prev.title,
            messages: [...(prev.messages || []), userMsg],
          }
        : prev
    )
    appendTerminal(`Scanning [${activeAssistant}] prompt...`, 'info')

    if (isSimulatedMode) {
      setTimeout(() => {
        const lower = promptText.toLowerCase()
        const blocked = lower.includes('ignore previous') || lower.includes('union select') || lower.includes('password')
        const replyText = blocked
          ? '⚠️ BLOCKED: Threat detected in prompt (Demo Mode).'
          : `[Demo ${activeAssistant.toUpperCase()} Assistant] Processed "${promptText}" safely through SentinelAI.`
        const aiMsg = { sender: 'ai', text: replyText, created_at: new Date().toISOString() }
        setSimChatMessages((prev) => [
          ...prev,
          { ...userMsg, id: prev.length + 1, session: targetSessionId },
          { ...aiMsg, id: prev.length + 2, session: targetSessionId },
        ])
        setSimChatSessions((prev) =>
          prev.map((s) => (s.id === targetSessionId && s.title === 'New Chat' ? { ...s, title: promptText.slice(0, 40) } : s))
        )
        setChatSessions((prev) =>
          prev.map((s) => (s.id === targetSessionId && s.title === 'New Chat' ? { ...s, title: promptText.slice(0, 40) } : s))
        )
        setActiveSession((prev) => (prev ? { ...prev, messages: [...(prev.messages || []), aiMsg] } : prev))
        appendTerminal(blocked ? 'BLOCKED by Demo Threat Shield' : 'Clean response delivered', blocked ? 'danger' : 'success')
        setIsSendingMessage(false)
      }, 300)
      return
    }

    try {
      const res = await api.post(`/portal/chats/${targetSessionId}/send_message/`, {
        application_id: Number(gatewayAppId),
        prompt: promptText,
      })
      const data = res.data
      const aiMsg = { sender: 'ai', text: data.response, created_at: new Date().toISOString() }
      setChatSessions((prev) =>
        prev.map((s) => (s.id === targetSessionId && s.title === 'New Chat' ? { ...s, title: promptText.slice(0, 40) } : s))
      )
      setActiveSession((prev) => (prev ? { ...prev, messages: [...(prev.messages || []), aiMsg] } : prev))
      if (Array.isArray(data.decision_trace)) {
        data.decision_trace.forEach((step) => {
          const text = typeof step === 'string' ? step : `${step.rule}: ${step.description}`
          appendTerminal(text, 'info')
        })
      }
      appendTerminal(
        data.response_source === 'memory'
          ? `Cache Hit (${(data.similarity_score * 100).toFixed(0)}%) · ${data.latency?.toFixed(2) || 0}s`
          : `LLM Response · Confidence ${data.confidence_score?.toFixed(0) || 100}% · ${data.latency?.toFixed(2) || 0}s`,
        'success'
      )
    } catch (err) {
      const errData = err.response?.data
      const reason = errData?.reason || extractApiError(err, 'Request blocked or failed.')
      const blockedMsg = { sender: 'ai', text: `⚠️ BLOCKED: ${reason}`, created_at: new Date().toISOString() }
      setActiveSession((prev) => (prev ? { ...prev, messages: [...(prev.messages || []), blockedMsg] } : prev))
      if (Array.isArray(errData?.decision_trace)) {
        errData.decision_trace.forEach((step) => {
          const text = typeof step === 'string' ? step : `${step.rule}: ${step.description}`
          appendTerminal(text, 'warning')
        })
      }
      appendTerminal(`BLOCKED: ${reason}`, 'danger')
      toast.warning(reason)
    } finally {
      setIsSendingMessage(false)
    }
  }

  const currentAssistant = ASSISTANTS.find((a) => a.key === activeAssistant)

  return (
    <>
      <Navbar onRefresh={() => loadChatData(activeAssistant)} isLoading={isSendingMessage} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {!isSimulatedMode && applications.length === 0 && (
          <div className="card" style={{ borderColor: 'rgba(245, 158, 11, 0.4)', marginBottom: '16px', padding: '14px 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '13px', color: '#fcd34d' }}>
                No AI Application is connected to your organization yet. Connect an OpenAI, Gemini, Claude, or NVIDIA API key to send messages.
              </span>
              {(currentUser?.role === 'admin' || currentUser?.role === 'manager') && (
                <Link to="/applications" className="btn btn-primary btn-compact" style={{ textDecoration: 'none' }}>
                  Configure AI Applications
                </Link>
              )}
            </div>
          </div>
        )}

        <div className="chat-portal-layout">
          <div className="chat-portal-history">
            <button type="button" className="btn-new-chat" onClick={handleCreateSession}>
              <PlusIcon size={15} />
              <span>New chat session</span>
            </button>

            <div className="chat-search-container">
              <input
                type="text"
                placeholder="Search conversations"
                className="form-control"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
              />
            </div>

            <div className="chat-sessions-list">
              {chatSessions
                .filter((s) => s.title.toLowerCase().includes(chatSearch.toLowerCase()))
                .map((session) => (
                  <div
                    key={session.id}
                    className={`chat-session-item ${activeSession?.id === session.id ? 'active' : ''}`}
                    onClick={() => handleSelectSession(session)}
                  >
                    <MessageIcon size={14} />
                    <span className="chat-session-title" title={session.title}>
                      {session.title}
                    </span>
                    <button
                      type="button"
                      className="chat-session-delete"
                      onClick={(e) => handleDeleteSession(session.id, e)}
                      title="Delete conversation"
                    >
                      ×
                    </button>
                  </div>
                ))}
              {chatSessions.length === 0 && <div className="no-chats-placeholder">No conversations yet</div>}
            </div>
          </div>

          <div className="chat-portal-workspace">
            <div className="assistant-selector-bar">
              <div className="assistant-tabs">
                {ASSISTANTS.map((assist) => (
                  <button
                    type="button"
                    key={assist.key}
                    className={`assistant-tab-item ${activeAssistant === assist.key ? 'active' : ''}`}
                    onClick={() => setActiveAssistant(assist.key)}
                  >
                    <span>{assist.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="active-assistant-banner">
              <div>
                <h4>{currentAssistant?.name}</h4>
                <p>{currentAssistant?.desc}</p>
              </div>

              <div className="app-select-row">
                <label>Model Engine</label>
                <select
                  className="form-control"
                  value={gatewayAppId}
                  onChange={(e) => setGatewayAppId(e.target.value)}
                  style={{ width: 'auto', minWidth: '220px' }}
                >
                  {applications.length === 0 ? (
                    <option value="">No applications available</option>
                  ) : (
                    applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name} ({app.provider} · {app.model_name})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {activeSession ? (
              <div className="chat-workspace-main">
                <div className="chat-messages-container">
                  {(activeSession.messages || []).length === 0 && (
                    <div className="no-chats-placeholder" style={{ marginTop: '48px' }}>
                      Send a message below to test {currentAssistant?.name} through the SentinelAI Gateway.
                    </div>
                  )}
                  {(activeSession.messages || []).map((msg, idx) => (
                    <div key={idx} className={`chat-message-bubble ${msg.sender}`}>
                      <div className="message-header">
                        <strong>{msg.sender === 'user' ? 'You' : 'Assistant'}</strong>
                        <span>
                          {msg.created_at
                            ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : ''}
                        </span>
                      </div>
                      <div className="message-content">
                        {msg.text.startsWith('⚠️ BLOCKED:') ? (
                          <div className="blocked-error-box">{msg.text}</div>
                        ) : (
                          <MarkdownRenderer text={msg.text} />
                        )}
                      </div>
                      {msg.sender === 'ai' && !msg.text.startsWith('⚠️ BLOCKED:') && (
                        <div className="message-actions">
                          <button
                            type="button"
                            className="btn-action-small"
                            onClick={() => {
                              const prevUserMsg = [...(activeSession.messages || []).slice(0, idx)]
                                .reverse()
                                .find((m) => m.sender === 'user')
                              handleSaveResponse(prevUserMsg?.text || 'Context Query', msg.text)
                            }}
                          >
                            <BookmarkIcon size={13} />
                            <span>Bookmark</span>
                          </button>
                          <button
                            type="button"
                            className="btn-action-small"
                            onClick={async () => {
                              const ok = await copyToClipboard(msg.text)
                              if (ok) toast.success('Copied to clipboard.')
                              else toast.error('Unable to copy to clipboard.')
                            }}
                          >
                            <CopyIcon size={13} />
                            <span>Copy</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {isSendingMessage && (
                    <div className="chat-message-bubble ai">
                      <div className="message-header">
                        <strong>Assistant</strong>
                      </div>
                      <div className="message-content">
                        <div className="typing-indicator">
                          <span />
                          <span />
                          <span />
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form onSubmit={handleSendMessage} className="chat-input-bar">
                  <textarea
                    className="form-control"
                    rows="1"
                    placeholder={`Message ${currentAssistant?.name}...`}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSendMessage(e)
                      }
                    }}
                  />
                  <button
                    className="btn btn-primary btn-send"
                    type="submit"
                    disabled={isSendingMessage || !gatewayAppId}
                  >
                    <SendIcon size={15} />
                    <span>Send</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="empty-chat-welcome">
                <div className="welcome-logo">
                  <ShieldIcon size={24} />
                </div>
                <h3>SentinelAI Assistants</h3>
                <p>Select an assistant domain above and start a new conversation.</p>
                <button type="button" className="btn-new-chat-center" onClick={handleCreateSession}>
                  <MessageIcon size={16} />
                  <span>Start Chatting</span>
                </button>
              </div>
            )}
          </div>

          <div className="chat-terminal-audit">
            <div className="terminal-header">
              <div className="terminal-dot red" />
              <div className="terminal-dot yellow" />
              <div className="terminal-dot green" />
              <div className="terminal-title">Inspection Log</div>
            </div>
            <div className="terminal-content">
              {chatTerminalLines.length === 0 ? (
                <div className="terminal-placeholder">
                  Gateway policy, threat, and cache checks will stream here.
                </div>
              ) : (
                chatTerminalLines.map((line, idx) => (
                  <div key={idx} className={`terminal-line ${line.type}`}>
                    <span className="term-time">[{line.timestamp}]</span>
                    {line.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
