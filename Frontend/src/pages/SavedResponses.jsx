import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import Loading from '../components/Loading'
import ErrorBanner from '../components/ErrorBanner'
import { CopyIcon, TrashIcon } from '../components/Icons'
import { copyToClipboard } from '../utils/clipboard'

export default function SavedResponses() {
  const { isSimulatedMode } = useAuth()
  const { simSavedResponses, setSimSavedResponses } = useDemoData()
  const { toast } = useToast()

  const [savedResponses, setSavedResponses] = useState([])
  const [savedSearch, setSavedSearch] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const loadSaved = useCallback(async () => {
    setIsLoading(true)
    setError('')
    if (isSimulatedMode) {
      setSavedResponses(simSavedResponses)
      setIsLoading(false)
      return
    }
    try {
      const res = await api.get('/portal/saved-responses/')
      setSavedResponses(res.data)
    } catch (err) {
      setError(extractApiError(err, 'Failed to load saved responses.'))
    } finally {
      setIsLoading(false)
    }
  }, [isSimulatedMode, simSavedResponses])

  useEffect(() => {
    loadSaved()
  }, [loadSaved])

  const handleDeleteSavedResponse = async (id) => {
    if (isSimulatedMode) {
      setSimSavedResponses(simSavedResponses.filter((r) => r.id !== id))
      toast.info('Bookmark removed (Demo Mode).')
      return
    }
    try {
      await api.delete(`/portal/saved-responses/${id}/`)
      setSavedResponses(savedResponses.filter((r) => r.id !== id))
      toast.success('Bookmark removed.')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete saved response.'))
    }
  }

  return (
    <>
      <Navbar onRefresh={loadSaved} isLoading={isLoading} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="card" style={{ padding: '14px 18px', marginBottom: '20px' }}>
          <div style={{ maxWidth: '400px' }}>
            <input
              type="text"
              placeholder="Search bookmarked responses"
              className="form-control"
              value={savedSearch}
              onChange={(e) => setSavedSearch(e.target.value)}
            />
          </div>
        </div>

        {isLoading ? (
          <Loading message="Loading saved responses..." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: '16px' }}>
            {savedResponses
              .filter(
                (r) =>
                  r.prompt.toLowerCase().includes(savedSearch.toLowerCase()) ||
                  r.response.toLowerCase().includes(savedSearch.toLowerCase())
              )
              .map((response) => (
                <div key={response.id} className="card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>
                    <strong style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>Prompt Query</strong>
                    <p
                      style={{
                        color: 'var(--text-primary)',
                        fontSize: '13.5px',
                        marginTop: '4px',
                      }}
                    >
                      "{response.prompt}"
                    </p>
                  </div>

                  <div>
                    <strong style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>Saved Response</strong>
                    <div
                      style={{
                        background: '#09090b',
                        border: '1px solid var(--glass-border)',
                        padding: '12px',
                        borderRadius: '6px',
                        fontSize: '13px',
                        marginTop: '6px',
                        whiteSpace: 'pre-wrap',
                        maxHeight: '200px',
                        overflowY: 'auto',
                      }}
                    >
                      {response.response}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '8px' }}>
                    <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      {response.created_at ? new Date(response.created_at).toLocaleDateString() : 'Demo'}
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn-action-small"
                        onClick={async () => {
                          const ok = await copyToClipboard(response.response)
                          if (ok) toast.success('Copied response.')
                          else toast.error('Unable to copy response.')
                        }}
                      >
                        <CopyIcon size={13} />
                        <span>Copy</span>
                      </button>
                      <button
                        className="btn btn-danger-ghost btn-compact"
                        onClick={() => handleDeleteSavedResponse(response.id)}
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            {savedResponses.length === 0 && (
              <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: '40px' }}>
                No saved responses bookmarked yet.
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
