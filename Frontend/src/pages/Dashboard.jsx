import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import Loading from '../components/Loading'
import ErrorBanner from '../components/ErrorBanner'
import { CpuIcon, DashboardIcon, DatabaseIcon, ShieldIcon } from '../components/Icons'

export default function Dashboard() {
  const { currentUser, isSimulatedMode } = useAuth()
  const { simOrgs, simLogs, simMemory } = useDemoData()
  const [analytics, setAnalytics] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true)
    setError('')

    if (isSimulatedMode) {
      const orgId = currentUser?.organization || 1
      const orgName = simOrgs.find((o) => o.id === orgId)?.name || 'No Organization'
      const baseLogs = simLogs.filter((l) => l.org_name === orgName)
      const total = baseLogs.length
      const safe = baseLogs.filter((l) => l.action_taken === 'allowed').length
      const blocked = baseLogs.filter((l) => l.action_taken !== 'allowed').length
      const highRisk = baseLogs.filter((l) => l.risk_score >= 70.0).length

      const threat_categories = { SQL_INJECTION: 0, PROMPT_INJECTION: 0, JAILBREAK: 0, SENSITIVE_REQUEST: 0 }
      baseLogs.forEach((l) => {
        if (l.threat_detected && l.threat_details?.classification) {
          const cls = l.threat_details.classification
          if (cls in threat_categories) threat_categories[cls]++
        }
      })

      const userCounts = {}
      baseLogs.forEach((l) => {
        userCounts[l.user_email] = (userCounts[l.user_email] || 0) + 1
      })
      const top_users = Object.entries(userCounts)
        .map(([email, count]) => ({ email, count }))
        .sort((a, b) => b.count - a.count)

      const usageCounts = {}
      baseLogs.forEach((l) => {
        const key = `${l.provider}/${l.model_name}`
        usageCounts[key] = (usageCounts[key] || 0) + 1
      })
      const model_usage = Object.entries(usageCounts)
        .map(([key, count]) => {
          const [provider, model_name] = key.split('/')
          return { provider, model_name, count }
        })
        .sort((a, b) => b.count - a.count)

      const daily_activity = [
        { date: new Date(Date.now() - 3600000 * 48).toISOString().split('T')[0], count: 3 },
        { date: new Date(Date.now() - 3600000 * 24).toISOString().split('T')[0], count: 5 },
        { date: new Date().toISOString().split('T')[0], count: baseLogs.length },
      ]

      const memory_hits = baseLogs.filter((l) => l.memory_hit).length
      const llm_api_calls = baseLogs.filter((l) => l.response_source === 'llm' && l.action_taken === 'allowed').length
      const cache_hit_rate = total > 0 ? parseFloat(((memory_hits / total) * 100).toFixed(2)) : 0.0

      let estimated_api_cost = 0.0
      let cost_saved = 0.0
      let token_usage = 0
      baseLogs.forEach((l) => {
        estimated_api_cost += l.estimated_cost || 0.0
        cost_saved += l.cost_saved || 0.0
        token_usage += l.tokens_used || 0
      })

      const orgMemories = simMemory.filter((m) => m.organization === orgId)
      const top_reused_prompts = orgMemories
        .map((m) => ({ prompt: m.prompt, response: m.response, count: m.usage_count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)

      setAnalytics({
        total_requests: total,
        safe_requests: safe,
        blocked_requests: blocked,
        high_risk_prompts: highRisk,
        daily_activity,
        threat_categories,
        top_users,
        model_usage,
        llm_api_calls,
        api_calls_saved: memory_hits,
        memory_hits,
        memory_misses: baseLogs.filter((l) => !l.memory_hit).length,
        cache_hit_rate,
        token_usage,
        estimated_api_cost: parseFloat(estimated_api_cost.toFixed(4)),
        cost_saved: parseFloat(cost_saved.toFixed(4)),
        top_reused_prompts,
        response_source_distribution: {
          memory: memory_hits,
          llm: baseLogs.filter((l) => l.response_source === 'llm').length,
        },
      })
      setIsLoading(false)
      return
    }

    try {
      const res = await api.get('/dashboard/analytics/')
      setAnalytics(res.data)
    } catch (err) {
      setError(extractApiError(err, 'Failed to load dashboard analytics.'))
    } finally {
      setIsLoading(false)
    }
  }, [isSimulatedMode, currentUser?.organization, simOrgs, simLogs, simMemory])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  return (
    <>
      <Navbar onRefresh={loadAnalytics} isLoading={isLoading} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {isLoading && !analytics ? (
          <Loading message="Loading dashboard analytics..." />
        ) : (
          analytics && (
            <div>
              <div className="dashboard-grid">
                <div className="stat-card">
                  <div className="stat-icon">
                    <DashboardIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Total Requests</span>
                    <span className="stat-value">{analytics.total_requests}</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon" style={{ color: 'var(--success)' }}>
                    <ShieldIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Safe Requests</span>
                    <span className="stat-value">{analytics.safe_requests}</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon" style={{ color: 'var(--danger)' }}>
                    <ShieldIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Blocked Requests</span>
                    <span className="stat-value">{analytics.blocked_requests}</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon" style={{ color: 'var(--warning)' }}>
                    <ShieldIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">High-Risk Prompts</span>
                    <span className="stat-value">{analytics.high_risk_prompts}</span>
                  </div>
                </div>
              </div>

              <div className="dashboard-grid" style={{ marginTop: '16px' }}>
                <div className="stat-card">
                  <div className="stat-icon" style={{ color: 'var(--primary)' }}>
                    <DatabaseIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Cache Hit Rate</span>
                    <span className="stat-value">{analytics.cache_hit_rate || 0.0}%</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon" style={{ color: 'var(--success)' }}>
                    <DatabaseIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Cost Saved</span>
                    <span className="stat-value">${analytics.cost_saved || 0.0}</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon">
                    <CpuIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">LLM API Calls</span>
                    <span className="stat-value">{analytics.llm_api_calls || 0}</span>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon">
                    <CpuIcon size={18} />
                  </div>
                  <div className="stat-info">
                    <span className="stat-label">Total Tokens</span>
                    <span className="stat-value">{analytics.token_usage || 0}</span>
                  </div>
                </div>
              </div>

              <div className="chart-container">
                <div className="svg-chart">
                  <div className="card-title">Daily Traffic Activity</div>
                  <svg width="100%" height="210" viewBox="0 0 500 210" style={{ overflow: 'visible' }}>
                    <line x1="40" y1="170" x2="480" y2="170" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                    <line x1="40" y1="30" x2="40" y2="170" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

                    {(analytics.daily_activity || []).map((item, idx) => {
                      const count = analytics.daily_activity.length
                      const barWidth = 36
                      const startX = 64
                      const endX = 436
                      const spacing = count > 1 ? (endX - startX) / (count - 1) : 0
                      const x = startX + idx * spacing
                      const height = Math.max(16, Math.min(125, item.count * 15))
                      const y = 170 - height
                      return (
                        <g key={idx}>
                          <rect x={x} y={y} width={barWidth} height={height} rx="4" fill="var(--primary)" />
                          <text x={x + barWidth / 2} y="192" fill="var(--text-muted)" fontSize="11" textAnchor="middle">
                            {item.date}
                          </text>
                          <text x={x + barWidth / 2} y={y - 8} fill="var(--text-primary)" fontSize="11" fontWeight="600" textAnchor="middle">
                            {item.count}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                </div>

                <div className="svg-chart">
                  <div className="card-title">Model Providers</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {(analytics.model_usage || []).length === 0 && (
                      <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>No model calls recorded yet.</p>
                    )}
                    {(analytics.model_usage || []).map((model, idx) => (
                      <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                          <span>
                            {model.provider.toUpperCase()} ({model.model_name})
                          </span>
                          <span style={{ fontWeight: 600 }}>{model.count} calls</span>
                        </div>
                        <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.min(100, (model.count / (analytics.total_requests || 1)) * 100)}%`,
                              height: '100%',
                              background: 'var(--primary)',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="list-table-grid">
                <div className="card" style={{ marginBottom: 0 }}>
                  <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Threat Category Overview</span>
                    <Link to="/logs?action=blocked_threat" className="btn-action-small" style={{ textDecoration: 'none' }}>
                      View Blocked Logs
                    </Link>
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Threat Class</th>
                        <th>Occurrences</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(analytics.threat_categories || {}).map(([category, count]) => (
                        <tr key={category}>
                          <td style={{ fontWeight: 500 }}>{category.replace('_', ' ')}</td>
                          <td>
                            <span className={`badge ${count > 0 ? 'badge-blocked_threat' : 'badge-allowed'}`}>
                              {count} incidents
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="card" style={{ marginBottom: 0 }}>
                  <div className="card-title">Top Active Users</div>
                  <table>
                    <thead>
                      <tr>
                        <th>Email Address</th>
                        <th>Total Calls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(analytics.top_users || []).length === 0 && (
                        <tr>
                          <td colSpan="2" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                            No user activity yet.
                          </td>
                        </tr>
                      )}
                      {(analytics.top_users || []).map((user, idx) => (
                        <tr key={idx}>
                          <td>{user.email}</td>
                          <td style={{ fontWeight: 600 }}>{user.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="list-table-grid" style={{ marginTop: '16px' }}>
                <div className="card" style={{ marginBottom: 0 }}>
                  <div className="card-title">Top Reused Prompts</div>
                  <table>
                    <thead>
                      <tr>
                        <th>Prompt Query</th>
                        <th>Cached Response</th>
                        <th>Hits</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!analytics.top_reused_prompts || analytics.top_reused_prompts.length === 0) && (
                        <tr>
                          <td colSpan="3" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                            No cached prompt reuse recorded yet.
                          </td>
                        </tr>
                      )}
                      {(analytics.top_reused_prompts || []).map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 500, maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.prompt}>
                            {item.prompt}
                          </td>
                          <td style={{ color: 'var(--text-muted)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.response}>
                            {item.response}
                          </td>
                          <td>
                            <span className="badge badge-allowed">{item.count} reuse(s)</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="card" style={{ marginBottom: 0 }}>
                  <div className="card-title">Response Source Distribution</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px' }}>
                      <span>
                        Memory hits: <strong>{analytics.response_source_distribution?.memory || 0}</strong>
                      </span>
                      <span>
                        LLM calls: <strong>{analytics.response_source_distribution?.llm || 0}</strong>
                      </span>
                    </div>

                    <div style={{ display: 'flex', height: '24px', borderRadius: '6px', overflow: 'hidden', background: 'rgba(255,255,255,0.06)' }}>
                      {(() => {
                        const total =
                          (analytics.response_source_distribution?.memory || 0) +
                          (analytics.response_source_distribution?.llm || 0)
                        if (total === 0) {
                          return (
                            <div style={{ width: '100%', textAlign: 'center', fontSize: '12px', lineHeight: '24px', color: 'var(--text-muted)' }}>
                              No request data available
                            </div>
                          )
                        }
                        const memoryPct = ((analytics.response_source_distribution?.memory || 0) / total) * 100
                        const llmPct = 100 - memoryPct
                        return (
                          <>
                            {memoryPct > 0 && (
                              <div style={{ width: `${memoryPct}%`, background: 'var(--primary)', color: '#fff', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                Memory ({memoryPct.toFixed(0)}%)
                              </div>
                            )}
                            {llmPct > 0 && (
                              <div style={{ width: `${llmPct}%`, background: 'var(--surface-raised)', color: 'var(--text-primary)', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                LLM ({llmPct.toFixed(0)}%)
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )
        )}
      </div>
    </>
  )
}
