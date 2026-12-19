import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import Loading from '../components/Loading'
import ErrorBanner from '../components/ErrorBanner'
import { KeyIcon, PlusIcon, TrashIcon } from '../components/Icons'

const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
  claude: 'claude-3-5-sonnet-20241022',
  nvidia: 'meta/llama-3.1-70b-instruct',
}

export default function Applications() {
  const { currentUser, isSimulatedMode } = useAuth()
  const { simApps, setSimApps } = useDemoData()
  const { toast } = useToast()

  const [applications, setApplications] = useState([])
  const [showAppModal, setShowAppModal] = useState(false)
  const [editingApp, setEditingApp] = useState(null)
  const [appName, setAppName] = useState('')
  const [appProvider, setAppProvider] = useState('openai')
  const [appModel, setAppModel] = useState(DEFAULT_MODELS.openai)
  const [appApiKey, setAppApiKey] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const loadApplications = useCallback(async () => {
    setIsLoading(true)
    setError('')
    const orgId = currentUser?.organization || 1

    if (isSimulatedMode) {
      setApplications(simApps.filter((a) => a.organization === orgId))
      setIsLoading(false)
      return
    }

    try {
      const res = await api.get('/applications/')
      setApplications(res.data)
    } catch (err) {
      setError(extractApiError(err, 'Failed to load AI applications.'))
    } finally {
      setIsLoading(false)
    }
  }, [isSimulatedMode, currentUser?.organization, simApps])

  useEffect(() => {
    loadApplications()
  }, [loadApplications])

  const openCreateModal = () => {
    setEditingApp(null)
    setAppName('')
    setAppProvider('openai')
    setAppModel(DEFAULT_MODELS.openai)
    setAppApiKey('')
    setShowAppModal(true)
  }

  const openEditModal = (app) => {
    setEditingApp(app)
    setAppName(app.name)
    setAppProvider(app.provider)
    setAppModel(app.model_name)
    setAppApiKey('')
    setShowAppModal(true)
  }

  const handleProviderChange = (val) => {
    setAppProvider(val)
    if (!editingApp) {
      setAppModel(DEFAULT_MODELS[val] || '')
    }
  }

  const handleSaveApp = async (e) => {
    e.preventDefault()

    if (!editingApp && !currentUser?.organization && !isSimulatedMode) {
      toast.error('You must belong to an organization before adding an AI application. Create one in Policies & Configs.')
      return
    }

    if (isSimulatedMode) {
      const orgId = currentUser?.organization || 1
      const masked = appApiKey
        ? appApiKey.length > 8
          ? `${appApiKey.slice(0, 4)}...${appApiKey.slice(-4)}`
          : 'demo...key'
        : editingApp?.masked_api_key || 'demo...key'

      if (editingApp) {
        setSimApps((prev) =>
          prev.map((a) =>
            a.id === editingApp.id
              ? { ...a, name: appName, provider: appProvider, model_name: appModel, masked_api_key: masked }
              : a
          )
        )
        toast.success('Demo application updated.')
      } else {
        setSimApps((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            name: appName,
            organization: orgId,
            provider: appProvider,
            model_name: appModel,
            masked_api_key: masked,
            is_simulated: true,
          },
        ])
        toast.success('Demo application added.')
      }
      setShowAppModal(false)
      return
    }

    try {
      if (editingApp) {
        const payload = {
          name: appName,
          provider: appProvider,
          model_name: appModel,
        }
        if (appApiKey.trim()) {
          payload.api_key = appApiKey.trim()
        }
        await api.patch(`/applications/${editingApp.id}/`, payload)
        toast.success('Application updated.')
      } else {
        await api.post('/applications/', {
          name: appName,
          organization: currentUser?.organization,
          provider: appProvider,
          model_name: appModel,
          api_key: appApiKey.trim(),
        })
        toast.success('AI Application registered and encrypted.')
      }
      setShowAppModal(false)
      loadApplications()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save application.'))
    }
  }

  const handleDeleteApp = async (appId) => {
    if (isSimulatedMode) {
      setSimApps((prev) => prev.filter((a) => a.id !== appId))
      toast.info('Application deleted (Demo Mode).')
      return
    }

    try {
      await api.delete(`/applications/${appId}/`)
      toast.success('Application deleted.')
      loadApplications()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete application.'))
    }
  }

  return (
    <>
      <Navbar onRefresh={loadApplications} isLoading={isLoading} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '12px' }}>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Manage connected LLM provider credentials. API keys are encrypted at rest with Fernet.
          </p>
          <button className="btn btn-primary btn-compact" onClick={openCreateModal}>
            <PlusIcon size={15} />
            <span>Register Application</span>
          </button>
        </div>

        {isLoading ? (
          <Loading message="Loading applications..." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
            {applications.length === 0 && (
              <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: '32px' }}>
                No applications registered yet. Click Register Application to connect your OpenAI, Gemini, Claude, or NVIDIA API key.
              </div>
            )}
            {applications.map((app) => {
              const keyBroken =
                app.masked_api_key === '[DECRYPTION_UNAVAILABLE]' ||
                app.masked_api_key === '[ROTATION_REQUIRED]' ||
                !app.masked_api_key
              return (
                <div key={app.id} className="card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-manager" style={{ textTransform: 'uppercase' }}>
                      {app.provider}
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {app.model_name}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '16px', fontWeight: 600 }}>{app.name}</h3>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>API Key</span>
                    <code
                      style={{
                        fontFamily: 'var(--font-mono)',
                        color: keyBroken ? '#fca5a5' : '#fcd34d',
                      }}
                    >
                      {app.masked_api_key || 'Not set'}
                    </code>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginTop: '4px', paddingTop: '12px', borderTop: '1px solid var(--glass-border)' }}>
                    <button className="btn btn-secondary btn-compact" style={{ flex: 1 }} onClick={() => openEditModal(app)}>
                      <KeyIcon size={13} />
                      <span>Rotate Key / Edit</span>
                    </button>
                    <button className="btn btn-danger-ghost btn-compact" onClick={() => handleDeleteApp(app.id)}>
                      <TrashIcon size={13} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showAppModal && (
          <div className="log-details-modal">
            <div className="log-details-card" style={{ maxWidth: '460px' }}>
              <button className="modal-close" onClick={() => setShowAppModal(false)}>
                ×
              </button>
              <div className="card-title" style={{ marginBottom: '20px' }}>
                {editingApp ? 'Edit Application & Rotate API Key' : 'Register AI Application'}
              </div>
              <form onSubmit={handleSaveApp}>
                <div className="form-group">
                  <label>Application Name</label>
                  <input
                    className="form-control"
                    type="text"
                    placeholder="My LLM Service"
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>LLM Provider</label>
                  <select className="form-control" value={appProvider} onChange={(e) => handleProviderChange(e.target.value)}>
                    <option value="openai">OpenAI</option>
                    <option value="gemini">Gemini</option>
                    <option value="claude">Claude</option>
                    <option value="nvidia">NVIDIA</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Model Identifier</label>
                  <input
                    className="form-control"
                    type="text"
                    placeholder="gpt-4o-mini"
                    value={appModel}
                    onChange={(e) => setAppModel(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>
                    Provider API Key {editingApp ? '(leave blank to keep existing)' : ''}
                  </label>
                  <input
                    className="form-control"
                    type="password"
                    placeholder="sk-... or provider key"
                    value={appApiKey}
                    onChange={(e) => setAppApiKey(e.target.value)}
                    required={!editingApp}
                  />
                </div>

                <button className="btn btn-primary" type="submit" style={{ marginTop: '8px' }}>
                  {editingApp ? 'Save Changes' : 'Register Application'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
