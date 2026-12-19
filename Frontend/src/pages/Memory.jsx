import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import Loading from '../components/Loading'
import ErrorBanner from '../components/ErrorBanner'
import { PlusIcon, SearchIcon, TrashIcon } from '../components/Icons'

export default function Memory() {
  const { currentUser, isSimulatedMode } = useAuth()
  const { simApps, simMemory, setSimMemory } = useDemoData()
  const { toast } = useToast()

  const [memoryList, setMemoryList] = useState([])
  const [applications, setApplications] = useState([])
  const [memorySearch, setMemorySearch] = useState('')
  const [showMemoryModal, setShowMemoryModal] = useState(false)
  const [manualPrompt, setManualPrompt] = useState('')
  const [manualResponse, setManualResponse] = useState('')
  const [manualAppId, setManualAppId] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const loadMemory = useCallback(async () => {
    setIsLoading(true)
    setError('')
    const orgId = currentUser?.organization || 1

    if (isSimulatedMode) {
      let filtered = simMemory.filter((m) => m.organization === orgId)
      if (memorySearch) {
        filtered = filtered.filter((m) => m.prompt.toLowerCase().includes(memorySearch.toLowerCase()))
      }
      setMemoryList(filtered)
      setApplications(simApps.filter((a) => a.organization === orgId))
      setIsLoading(false)
      return
    }

    try {
      const [memRes, appsRes] = await Promise.all([
        api.get('/gateway/memory/', { params: memorySearch ? { search: memorySearch } : {} }),
        api.get('/applications/'),
      ])
      setMemoryList(memRes.data)
      setApplications(appsRes.data)
    } catch (err) {
      setError(extractApiError(err, 'Failed to load enterprise memory.'))
    } finally {
      setIsLoading(false)
    }
  }, [isSimulatedMode, currentUser?.organization, simMemory, simApps, memorySearch])

  useEffect(() => {
    loadMemory()
  }, [loadMemory])

  const handleCreateMemory = async (e) => {
    e.preventDefault()
    if (!manualPrompt.trim() || !manualResponse.trim()) return

    if (isSimulatedMode) {
      const orgId = currentUser?.organization || 1
      const appObj = simApps.find((a) => String(a.id) === String(manualAppId))
      const newEntry = {
        id: simMemory.length + 1,
        organization: orgId,
        application: manualAppId ? Number(manualAppId) : null,
        app_name: appObj ? appObj.name : 'All Applications',
        prompt: manualPrompt,
        response: manualResponse,
        is_verified: true,
        tokens_used: Math.ceil((manualPrompt.length + manualResponse.length) / 4),
        estimated_cost: 0.0025,
        usage_count: 0,
        created_by_email: currentUser?.email,
        created_at: new Date().toISOString(),
      }
      setSimMemory([newEntry, ...simMemory])
      setManualPrompt('')
      setManualResponse('')
      setManualAppId('')
      setShowMemoryModal(false)
      toast.success('Memory entry added (Demo Mode).')
      return
    }

    try {
      await api.post('/gateway/memory/', {
        prompt: manualPrompt,
        response: manualResponse,
        application: manualAppId || null,
        is_verified: true,
      })
      setManualPrompt('')
      setManualResponse('')
      setManualAppId('')
      setShowMemoryModal(false)
      toast.success('Verified entry added to Enterprise Memory.')
      loadMemory()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to add memory entry.'))
    }
  }

  const handleDeleteMemory = async (memoryId) => {
    if (isSimulatedMode) {
      setSimMemory(simMemory.filter((m) => m.id !== memoryId))
      toast.info('Memory entry deleted (Demo Mode).')
      return
    }

    try {
      await api.delete(`/gateway/memory/${memoryId}/`)
      toast.success('Memory entry deleted.')
      loadMemory()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete memory entry.'))
    }
  }

  const handleToggleVerification = async (memoryId, currentStatus) => {
    if (isSimulatedMode) {
      setSimMemory(simMemory.map((m) => (m.id === memoryId ? { ...m, is_verified: !currentStatus } : m)))
      toast.success('Verification status updated (Demo Mode).')
      return
    }

    try {
      await api.patch(`/gateway/memory/${memoryId}/`, { is_verified: !currentStatus })
      toast.success('Verification status updated.')
      loadMemory()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update verification status.'))
    }
  }

  return (
    <>
      <Navbar onRefresh={loadMemory} isLoading={isLoading} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '8px', flex: 1, maxWidth: '460px' }}>
            <input
              className="form-control"
              type="text"
              placeholder="Search cached prompts"
              value={memorySearch}
              onChange={(e) => setMemorySearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadMemory()}
            />
            <button className="btn btn-secondary btn-compact" onClick={loadMemory}>
              <SearchIcon />
              <span>Search</span>
            </button>
          </div>
          <button className="btn btn-primary btn-compact" onClick={() => setShowMemoryModal(true)}>
            <PlusIcon size={15} />
            <span>Seed Cache Prompt</span>
          </button>
        </div>

        {isLoading ? (
          <Loading message="Loading enterprise memory..." />
        ) : (
          <div className="card" style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Prompt Query</th>
                  <th>Cached Response</th>
                  <th>Scope App</th>
                  <th>Tokens</th>
                  <th>Saved Cost</th>
                  <th>Hits</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {memoryList.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                      No verified prompt cache entries found.
                    </td>
                  </tr>
                )}
                {memoryList.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 500, maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.prompt}>
                      {item.prompt}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.response}>
                      {item.response}
                    </td>
                    <td>{item.app_name || 'All Applications'}</td>
                    <td>{item.tokens_used}</td>
                    <td style={{ color: 'var(--success)', fontWeight: 600 }}>${item.estimated_cost?.toFixed(4)}</td>
                    <td>
                      <span className="badge badge-neutral">{item.usage_count}</span>
                    </td>
                    <td>
                      <button
                        className={`badge badge-${item.is_verified ? 'allowed' : 'blocked_threat'}`}
                        style={{ border: 'none', cursor: 'pointer' }}
                        onClick={() => handleToggleVerification(item.id, item.is_verified)}
                      >
                        {item.is_verified ? 'Verified' : 'Unverified'}
                      </button>
                    </td>
                    <td>
                      <button className="btn btn-danger-ghost btn-compact" onClick={() => handleDeleteMemory(item.id)}>
                        <TrashIcon size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {showMemoryModal && (
          <div className="log-details-modal">
            <div className="log-details-card" style={{ maxWidth: '500px' }}>
              <button className="modal-close" onClick={() => setShowMemoryModal(false)}>
                ×
              </button>
              <div className="card-title">Seed Enterprise Memory Cache</div>
              <form onSubmit={handleCreateMemory}>
                <div className="form-group">
                  <label>Target Application (Optional)</label>
                  <select className="form-control" value={manualAppId} onChange={(e) => setManualAppId(e.target.value)}>
                    <option value="">Apply to all applications</option>
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name} ({app.provider})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Verified Prompt Query</label>
                  <textarea
                    className="form-control"
                    rows="3"
                    placeholder="e.g. What is our refund policy?"
                    value={manualPrompt}
                    onChange={(e) => setManualPrompt(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Standard Verified Response</label>
                  <textarea
                    className="form-control"
                    rows="4"
                    placeholder="e.g. Our standard refund window is 30 days..."
                    value={manualResponse}
                    onChange={(e) => setManualResponse(e.target.value)}
                    required
                  />
                </div>

                <button className="btn btn-primary" type="submit">
                  Add Verified Entry
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
