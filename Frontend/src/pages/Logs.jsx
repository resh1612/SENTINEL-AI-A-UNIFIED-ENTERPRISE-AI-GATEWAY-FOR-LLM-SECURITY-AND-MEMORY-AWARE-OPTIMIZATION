import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import Loading from '../components/Loading'
import ErrorBanner from '../components/ErrorBanner'
import { SearchIcon } from '../components/Icons'

export default function Logs() {
  const [searchParams] = useSearchParams()
  const { currentUser, isSimulatedMode } = useAuth()
  const { simOrgs, simLogs } = useDemoData()

  const [logs, setLogs] = useState([])
  const [logFilterAction, setLogFilterAction] = useState(() => searchParams.get('action') || '')
  const [logFilterRisk, setLogFilterRisk] = useState('')
  const [logFilterSource, setLogFilterSource] = useState('')
  const [logSearch, setLogSearch] = useState('')
  const [logDetailsItem, setLogDetailsItem] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const loadLogs = useCallback(async () => {
    setIsLoading(true)
    setError('')
    const orgId = currentUser?.organization || 1

    if (isSimulatedMode) {
      const orgName = simOrgs.find((o) => o.id === orgId)?.name || 'No Organization'
      let filtered = simLogs.filter((l) => l.org_name === orgName)
      if (logFilterAction) filtered = filtered.filter((l) => l.action_taken === logFilterAction)
      if (logFilterRisk) filtered = filtered.filter((l) => l.risk_score >= Number(logFilterRisk))
      setLogs(filtered)
      setIsLoading(false)
      return
    }

    try {
      const params = {}
      if (logFilterAction) params.action_taken = logFilterAction
      if (logFilterRisk) params.min_risk_score = logFilterRisk
      const res = await api.get('/gateway/logs/', { params })
      setLogs(res.data)
    } catch (err) {
      setError(extractApiError(err, 'Failed to load audit logs.'))
    } finally {
      setIsLoading(false)
    }
  }, [isSimulatedMode, currentUser?.organization, simOrgs, simLogs, logFilterAction, logFilterRisk])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (logFilterSource && log.response_source !== logFilterSource) return false
      if (logSearch.trim()) {
        const q = logSearch.toLowerCase()
        const matchesPrompt = (log.prompt || '').toLowerCase().includes(q)
        const matchesResponse = (log.response || '').toLowerCase().includes(q)
        const matchesUser = (log.user_email || '').toLowerCase().includes(q)
        if (!matchesPrompt && !matchesResponse && !matchesUser) return false
      }
      return true
    })
  }, [logs, logFilterSource, logSearch])

  const summary = useMemo(() => {
    const allowed = filteredLogs.filter((l) => l.action_taken === 'allowed').length
    const blockedThreat = filteredLogs.filter((l) => l.action_taken === 'blocked_threat').length
    const blockedPolicy = filteredLogs.filter((l) => l.action_taken === 'blocked_policy').length
    return { total: filteredLogs.length, allowed, blockedThreat, blockedPolicy }
  }, [filteredLogs])

  const handleExportCsv = () => {
    const headers = ['ID', 'Timestamp', 'User', 'Application', 'Provider', 'Model', 'Action', 'Source', 'RiskScore', 'Confidence', 'Prompt']
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
    const rows = filteredLogs.map((l) =>
      [
        l.id,
        l.created_at,
        l.user_email,
        l.app_name || '',
        l.provider,
        l.model_name,
        l.action_taken,
        l.response_source,
        l.risk_score,
        l.confidence_score,
        l.prompt,
      ]
        .map(escapeCsv)
        .join(',')
    )
    const csv = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `sentinelai-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <Navbar onRefresh={loadLogs} isLoading={isLoading} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="dashboard-grid" style={{ marginBottom: '16px' }}>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Matching Logs</span>
              <span className="stat-value">{summary.total}</span>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Allowed</span>
              <span className="stat-value" style={{ color: 'var(--success)' }}>{summary.allowed}</span>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Blocked (Threat)</span>
              <span className="stat-value" style={{ color: 'var(--danger)' }}>{summary.blockedThreat}</span>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-info">
              <span className="stat-label">Blocked (Policy)</span>
              <span className="stat-value" style={{ color: 'var(--warning)' }}>{summary.blockedPolicy}</span>
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: '14px 18px', display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', flex: 1 }}>
            <input
              type="text"
              className="form-control"
              placeholder="Search prompt, response, or user..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              style={{ maxWidth: '250px' }}
            />
            <select className="form-control" value={logFilterAction} onChange={(e) => setLogFilterAction(e.target.value)} style={{ width: 'auto' }}>
              <option value="">All Actions</option>
              <option value="allowed">Allowed Only</option>
              <option value="blocked_threat">Blocked by Threat Detection</option>
              <option value="blocked_policy">Blocked by Policies</option>
            </select>
            <select className="form-control" value={logFilterSource} onChange={(e) => setLogFilterSource(e.target.value)} style={{ width: 'auto' }}>
              <option value="">All Sources</option>
              <option value="llm">LLM Provider</option>
              <option value="memory">Memory Cache</option>
            </select>
            <select className="form-control" value={logFilterRisk} onChange={(e) => setLogFilterRisk(e.target.value)} style={{ width: 'auto' }}>
              <option value="">All Risk Levels</option>
              <option value="50">Medium/High Risk (≥50%)</option>
              <option value="80">Critical Risk (≥80%)</option>
            </select>
            <button className="btn btn-secondary btn-compact" onClick={loadLogs}>
              <SearchIcon />
              <span>Refresh</span>
            </button>
          </div>
          <button className="btn btn-secondary btn-compact" onClick={handleExportCsv} disabled={filteredLogs.length === 0}>
            Export CSV
          </button>
        </div>

        {isLoading ? (
          <Loading message="Loading audit logs..." />
        ) : (
          <div className="card" style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Prompt</th>
                  <th>Sender</th>
                  <th>Source</th>
                  <th>Action</th>
                  <th>Risk</th>
                  <th>Confidence</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                      No log histories match filter criteria.
                    </td>
                  </tr>
                )}
                {filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(log.created_at).toLocaleString()}</td>
                    <td style={{ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.prompt}>
                      {log.prompt}
                    </td>
                    <td>{log.user_email}</td>
                    <td>
                      <span className={`badge ${log.response_source === 'memory' ? 'badge-manager' : 'badge-neutral'}`}>
                        {log.response_source === 'memory' ? 'Cache' : 'LLM'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${log.action_taken}`}>{log.action_taken.replace('_', ' ')}</span>
                    </td>
                    <td style={{ fontWeight: 600, color: log.risk_score >= 70 ? 'var(--danger)' : 'inherit' }}>
                      {log.risk_score.toFixed(0)}%
                    </td>
                    <td style={{ fontWeight: 600, color: log.confidence_score <= 60 ? 'var(--warning)' : 'inherit' }}>
                      {log.confidence_score.toFixed(0)}%
                    </td>
                    <td>
                      <button className="btn-action-small" onClick={() => setLogDetailsItem(log)}>
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {logDetailsItem && (
          <div className="log-details-modal">
            <div className="log-details-card">
              <button className="modal-close" onClick={() => setLogDetailsItem(null)}>
                ×
              </button>
              <div className="card-title">Transaction Log #{logDetailsItem.id}</div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '18px', fontSize: '13px' }}>
                <div>
                  <strong>Caller Email:</strong> {logDetailsItem.user_email}
                </div>
                <div>
                  <strong>App Name:</strong> {logDetailsItem.app_name || 'N/A'}
                </div>
                <div>
                  <strong>LLM Model:</strong> {logDetailsItem.provider.toUpperCase()} ({logDetailsItem.model_name})
                </div>
                <div>
                  <strong>Action Taken:</strong>{' '}
                  <span className={`badge badge-${logDetailsItem.action_taken}`}>{logDetailsItem.action_taken.replace('_', ' ')}</span>
                </div>
                <div>
                  <strong>Response Source:</strong> {logDetailsItem.response_source === 'memory' ? `Memory Cache (${(logDetailsItem.similarity_score * 100).toFixed(0)}%)` : 'LLM Provider'}
                </div>
                <div>
                  <strong>Prompt Risk / Confidence:</strong> {logDetailsItem.risk_score.toFixed(0)}% / {logDetailsItem.confidence_score.toFixed(0)}%
                </div>
                <div>
                  <strong>Tokens / Cost Saved:</strong> {logDetailsItem.tokens_used || 0} / ${Number(logDetailsItem.cost_saved || 0).toFixed(4)}
                </div>
                <div>
                  <strong>Latency:</strong> {logDetailsItem.latency.toFixed(2)}s
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <strong style={{ fontSize: '13px' }}>User Input Prompt</strong>
                <div className="pre-block">{logDetailsItem.prompt}</div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <strong style={{ fontSize: '13px' }}>AI / Gateway Response</strong>
                <div className="pre-block">{logDetailsItem.response}</div>
              </div>

              {logDetailsItem.threat_detected && (
                <div style={{ marginBottom: '14px' }}>
                  <strong style={{ color: 'var(--danger)', fontSize: '13px' }}>Threat Detection Flag Details</strong>
                  <div className="pre-block">{JSON.stringify(logDetailsItem.threat_details, null, 2)}</div>
                </div>
              )}

              {!logDetailsItem.response_valid && (
                <div style={{ marginBottom: '14px' }}>
                  <strong style={{ color: 'var(--warning)', fontSize: '13px' }}>Response Validation Flag Details</strong>
                  <div className="pre-block">{JSON.stringify(logDetailsItem.response_validation_details, null, 2)}</div>
                </div>
              )}

              {Array.isArray(logDetailsItem.decision_metadata?.decision_trace) && logDetailsItem.decision_metadata.decision_trace.length > 0 && (
                <div>
                  <strong style={{ fontSize: '13px' }}>Decision Engine Trace</strong>
                  <div className="pre-block">
                    {logDetailsItem.decision_metadata.decision_trace
                      .map((step) => (typeof step === 'string' ? step : `${step.rule}: ${step.description}`))
                      .join('\n')}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
