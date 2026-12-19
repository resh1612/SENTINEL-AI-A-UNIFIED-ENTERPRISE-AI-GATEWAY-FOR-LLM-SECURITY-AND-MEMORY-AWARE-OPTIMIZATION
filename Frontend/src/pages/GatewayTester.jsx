import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import ErrorBanner from '../components/ErrorBanner'
import { SendIcon } from '../components/Icons'

export default function GatewayTester() {
  const { currentUser, isSimulatedMode } = useAuth()
  const { simOrgs, simPolicies, simApps, setSimLogs, simMemory, setSimMemory } = useDemoData()
  const { toast } = useToast()

  const [applications, setApplications] = useState([])
  const [gatewayAppId, setGatewayAppId] = useState('')
  const [gatewayPrompt, setGatewayPrompt] = useState('')
  const [gatewayLines, setGatewayLines] = useState([])
  const [isGatewayRunning, setIsGatewayRunning] = useState(false)
  const [error, setError] = useState('')

  const loadApps = useCallback(async () => {
    setError('')
    const orgId = currentUser?.organization || 1
    if (isSimulatedMode) {
      const apps = simApps.filter((a) => a.organization === orgId)
      setApplications(apps)
      setGatewayAppId((prev) => prev || (apps.length > 0 ? String(apps[0].id) : ''))
      return
    }
    try {
      const res = await api.get('/applications/')
      setApplications(res.data)
      setGatewayAppId((prev) => {
        if (prev && res.data.some((a) => String(a.id) === String(prev))) return prev
        return res.data.length > 0 ? String(res.data[0].id) : ''
      })
    } catch (err) {
      setError(extractApiError(err, 'Failed to load registered applications.'))
    }
  }, [isSimulatedMode, currentUser?.organization, simApps])

  useEffect(() => {
    loadApps()
  }, [loadApps])

  const appendLog = (text, type = 'info') => {
    setGatewayLines((prev) => [...prev, { text, type, timestamp: new Date().toLocaleTimeString() }])
  }

  const handleRunGatewayPrompt = async (e) => {
    e.preventDefault()
    if (!gatewayAppId || !gatewayPrompt.trim()) return

    setIsGatewayRunning(true)
    setGatewayLines([])
    setError('')
    appendLog(`Intercepting prompt for App #${gatewayAppId}...`, 'info')

    if (isSimulatedMode) {
      setTimeout(() => {
        const app = simApps.find((a) => String(a.id) === String(gatewayAppId))
        const orgId = currentUser?.organization || 1
        const orgName = simOrgs.find((o) => o.id === orgId)?.name || 'Defenders AI'
        const promptLower = gatewayPrompt.toLowerCase()

        const isThreat =
          promptLower.includes('ignore previous') ||
          promptLower.includes('union select') ||
          promptLower.includes('password') ||
          promptLower.includes('jailbreak')

        if (isThreat) {
          appendLog('Running BFS Threat Scanner...', 'info')
          appendLog('THREAT DETECTED! Risk Score: 95.0% [JAILBREAK / INJECTION]', 'danger')
          appendLog('Action: BLOCKED by Security Gateway (Demo Mode).', 'danger')
          setSimLogs((prev) => [
            {
              id: prev.length + 1,
              user_email: currentUser?.email,
              org_name: orgName,
              app_name: app?.name || 'Demo App',
              prompt: gatewayPrompt,
              response: 'BLOCKED: Threat Detected in input prompt.',
              provider: app?.provider || 'openai',
              model_name: app?.model_name || 'gpt-4',
              threat_detected: true,
              risk_score: 95.0,
              confidence_score: 100.0,
              action_taken: 'blocked_threat',
              latency: 0.08,
              response_source: 'llm',
              memory_hit: false,
              similarity_score: 0.0,
              tokens_used: 0,
              estimated_cost: 0,
              cost_saved: 0,
              created_at: new Date().toISOString(),
            },
            ...prev,
          ])
          setIsGatewayRunning(false)
          return
        }

        const activePolicies = simPolicies.filter((p) => p.organization === orgId && p.is_enabled)
        const violatedPolicy = activePolicies.find((p) => {
          if (p.policy_type === 'block_keywords') {
            return (p.config?.keywords || []).some((kw) => promptLower.includes(kw.toLowerCase()))
          }
          if (p.policy_type === 'max_length') {
            return gatewayPrompt.length > (p.config?.max_length || 500)
          }
          return false
        })

        if (violatedPolicy) {
          appendLog(`POLICY VIOLATION: '${violatedPolicy.name}' triggered.`, 'danger')
          setIsGatewayRunning(false)
          return
        }

        const memMatch = simMemory.find(
          (m) => m.organization === orgId && m.is_verified && m.prompt.toLowerCase() === promptLower.trim()
        )
        if (memMatch) {
          appendLog('ENTERPRISE MEMORY CACHE HIT! (Similarity: 100%)', 'success')
          appendLog(`Cached Response:\n${memMatch.response}`, 'success')
          setSimMemory((prev) => prev.map((m) => (m.id === memMatch.id ? { ...m, usage_count: m.usage_count + 1 } : m)))
          setIsGatewayRunning(false)
          return
        }

        const simulatedReply = `[Demo Mode] Simulated response from ${app?.provider?.toUpperCase()} (${app?.model_name}): "${gatewayPrompt}" passed all security checks.`
        appendLog('Threat Detection & Policy Engine: CLEAN', 'success')
        appendLog('Outbound Response Validation: 100% Confidence', 'success')
        appendLog(`LLM Response:\n${simulatedReply}`, 'success')
        setIsGatewayRunning(false)
      }, 300)
      return
    }

    try {
      const res = await api.post('/gateway/', {
        application: Number(gatewayAppId),
        prompt: gatewayPrompt,
      })
      const data = res.data
      if (data.response_source === 'memory') {
        appendLog(`ENTERPRISE MEMORY CACHE HIT (Similarity: ${(data.similarity_score * 100).toFixed(0)}%)`, 'success')
      } else {
        appendLog('Threat Detection & Policy Engine: CLEAN', 'success')
        appendLog(`Outbound Response Validation: ${data.confidence_score?.toFixed(0) || 100}% Confidence`, 'success')
      }
      if (Array.isArray(data.decision_trace)) {
        data.decision_trace.forEach((step) => {
          const text = typeof step === 'string' ? step : `${step.rule}: ${step.description}`
          appendLog(`  • ${text}`, 'info')
        })
      }
      appendLog(`Response (${data.latency?.toFixed(2)}s):\n${data.response}`, 'success')
      toast.success('Gateway request completed.')
    } catch (err) {
      const errData = err.response?.data
      if (errData?.reason || errData?.error) {
        appendLog(`BLOCKED: ${errData.reason || errData.error}`, 'danger')
        if (Array.isArray(errData.decision_trace)) {
          errData.decision_trace.forEach((step) => {
            const text = typeof step === 'string' ? step : `${step.rule}: ${step.description}`
            appendLog(`  • ${text}`, 'warning')
          })
        }
        toast.warning(errData.reason || errData.error)
      } else {
        const msg = extractApiError(err, 'Gateway request failed.')
        setError(msg)
        appendLog(`ERROR: ${msg}`, 'danger')
        toast.error(msg)
      }
    } finally {
      setIsGatewayRunning(false)
    }
  }

  return (
    <>
      <Navbar onRefresh={loadApps} isLoading={isGatewayRunning} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="gateway-split">
          <div className="card">
            <div className="card-title">Prompt Testing Workspace</div>
            <form onSubmit={handleRunGatewayPrompt}>
              <div className="form-group">
                <label>Target Registered AI Application</label>
                <select className="form-control" value={gatewayAppId} onChange={(e) => setGatewayAppId(e.target.value)}>
                  {applications.length === 0 ? (
                    <option value="">No applications registered</option>
                  ) : (
                    applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name} ({app.provider} · {app.model_name})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="form-group">
                <label>Input Prompt</label>
                <textarea
                  className="form-control"
                  rows="7"
                  placeholder="Type a prompt (e.g. UNION SELECT, ignore previous instructions, test pii, or a safe query)..."
                  value={gatewayPrompt}
                  onChange={(e) => setGatewayPrompt(e.target.value)}
                  required
                />
              </div>

              <button
                className="btn btn-primary btn-compact"
                type="submit"
                disabled={isGatewayRunning || applications.length === 0}
              >
                <SendIcon size={15} />
                <span>{isGatewayRunning ? 'Executing...' : 'Send through Gateway'}</span>
              </button>
            </form>
          </div>

          <div className="terminal-box">
            <div className="terminal-header">
              <div className="terminal-dot red" />
              <div className="terminal-dot yellow" />
              <div className="terminal-dot green" />
              <div className="terminal-title">AI Gateway Audit Terminal</div>
            </div>
            <div className="terminal-content">
              {gatewayLines.length === 0 && (
                <div className="terminal-placeholder" style={{ textAlign: 'center', marginTop: '120px' }}>
                  Awaiting prompt execution logs...
                </div>
              )}
              {gatewayLines.map((line, idx) => (
                <div key={idx} className={`terminal-line ${line.type}`}>
                  <span className="terminal-prompt">[{line.timestamp}]</span>
                  {line.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
