import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import ErrorBanner from '../components/ErrorBanner'

export default function Profile() {
  const { currentUser, isSimulatedMode, updateCurrentUser } = useAuth()
  const { toast } = useToast()

  const [userProfileData, setUserProfileData] = useState({
    first_name: currentUser?.first_name || '',
    last_name: currentUser?.last_name || '',
    email: currentUser?.email || '',
  })
  const [passwordChange, setPasswordChange] = useState({ current: '', new: '', confirm: '' })
  const [profileSummary, setProfileSummary] = useState(null)
  const [isProfileSaving, setIsProfileSaving] = useState(false)
  const [error, setError] = useState('')

  const loadSummary = useCallback(async () => {
    setError('')
    if (isSimulatedMode) {
      setProfileSummary({
        total_requests: 12,
        allowed_requests: 10,
        blocked_requests: 2,
        cost_saved: 0.042,
        avg_latency: 0.45,
        tokens_used: 1850,
      })
      return
    }
    try {
      const res = await api.get('/portal/summary/')
      setProfileSummary(res.data)
    } catch (err) {
      setError(extractApiError(err, 'Failed to load usage summary.'))
    }
  }, [isSimulatedMode])

  useEffect(() => {
    if (currentUser) {
      setUserProfileData({
        first_name: currentUser.first_name || '',
        last_name: currentUser.last_name || '',
        email: currentUser.email || '',
      })
    }
    loadSummary()
  }, [currentUser, loadSummary])

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setIsProfileSaving(true)

    if (isSimulatedMode) {
      updateCurrentUser({ first_name: userProfileData.first_name, last_name: userProfileData.last_name })
      toast.success('Profile updated (Demo Mode).')
      setIsProfileSaving(false)
      return
    }

    try {
      const res = await api.patch('/auth/profile/', {
        first_name: userProfileData.first_name,
        last_name: userProfileData.last_name,
      })
      updateCurrentUser(res.data)
      toast.success('Profile details updated.')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update profile.'))
    } finally {
      setIsProfileSaving(false)
    }
  }

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault()
    if (passwordChange.new !== passwordChange.confirm) {
      toast.error('New passwords do not match.')
      return
    }
    setIsProfileSaving(true)

    if (isSimulatedMode) {
      toast.info('Password change is disabled in Offline Demo Mode.')
      setPasswordChange({ current: '', new: '', confirm: '' })
      setIsProfileSaving(false)
      return
    }

    try {
      await api.patch('/auth/profile/', {
        password: passwordChange.new,
      })
      toast.success('Password updated successfully.')
      setPasswordChange({ current: '', new: '', confirm: '' })
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to change password.'))
    } finally {
      setIsProfileSaving(false)
    }
  }

  return (
    <>
      <Navbar onRefresh={loadSummary} isLoading={isProfileSaving} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="gateway-split">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-title">Account Details</div>
              <form onSubmit={handleSaveProfile}>
                <div className="form-group">
                  <label>First Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={userProfileData.first_name}
                    onChange={(e) => setUserProfileData({ ...userProfileData, first_name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Last Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={userProfileData.last_name}
                    onChange={(e) => setUserProfileData({ ...userProfileData, last_name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Email Address (Read Only)</label>
                  <input
                    type="text"
                    className="form-control"
                    value={userProfileData.email}
                    disabled
                    style={{ opacity: 0.65 }}
                  />
                </div>

                <button className="btn btn-primary btn-compact" type="submit" disabled={isProfileSaving}>
                  {isProfileSaving ? 'Saving...' : 'Update Details'}
                </button>
              </form>
            </div>

            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-title">Change Password</div>
              <form onSubmit={handleChangePasswordSubmit}>
                <div className="form-group">
                  <label>Current Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={passwordChange.current}
                    onChange={(e) => setPasswordChange({ ...passwordChange, current: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>New Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={passwordChange.new}
                    onChange={(e) => setPasswordChange({ ...passwordChange, new: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Confirm New Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={passwordChange.confirm}
                    onChange={(e) => setPasswordChange({ ...passwordChange, confirm: e.target.value })}
                    required
                  />
                </div>

                <button className="btn btn-primary btn-compact" type="submit" disabled={isProfileSaving}>
                  {isProfileSaving ? 'Updating...' : 'Change Password'}
                </button>
              </form>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-title">Organization Workspace</div>
              <h3 style={{ fontSize: '16px', fontWeight: 600 }}>{currentUser?.organization_name || 'No Organization Assigned'}</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '6px' }}>
                Role: <strong style={{ textTransform: 'capitalize' }}>{currentUser?.role}</strong>. Connected to the SentinelAI Security Gateway.
              </p>
            </div>

            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-title">Personal AI Usage Summary</div>
              {profileSummary ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px' }}>
                  <div className="stat-card" style={{ padding: '14px' }}>
                    <div className="stat-info">
                      <span className="stat-label">Total Prompts Sent</span>
                      <span className="stat-value">{profileSummary.total_requests}</span>
                    </div>
                  </div>

                  <div className="stat-card" style={{ padding: '14px' }}>
                    <div className="stat-info">
                      <span className="stat-label">Safe &amp; Allowed</span>
                      <span className="stat-value" style={{ color: 'var(--success)' }}>
                        {profileSummary.allowed_requests}
                      </span>
                    </div>
                  </div>

                  <div className="stat-card" style={{ padding: '14px' }}>
                    <div className="stat-info">
                      <span className="stat-label">Blocked</span>
                      <span className="stat-value" style={{ color: 'var(--danger)' }}>
                        {profileSummary.blocked_requests}
                      </span>
                    </div>
                  </div>

                  <div className="stat-card" style={{ padding: '14px' }}>
                    <div className="stat-info">
                      <span className="stat-label">Estimated Savings</span>
                      <span className="stat-value" style={{ color: 'var(--primary)' }}>
                        ${profileSummary.cost_saved}
                      </span>
                    </div>
                  </div>

                  <div className="stat-card" style={{ padding: '14px', gridColumn: 'span 2', justifyContent: 'space-between' }}>
                    <div className="stat-info">
                      <span className="stat-label">Avg Latency</span>
                      <span className="stat-value">{profileSummary.avg_latency}s</span>
                    </div>
                    <div className="stat-info" style={{ textAlign: 'right' }}>
                      <span className="stat-label">Tokens Consumed</span>
                      <span className="stat-value" style={{ fontSize: '18px', color: 'var(--text-secondary)' }}>
                        {profileSummary.tokens_used}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Loading AI usage metrics...</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
