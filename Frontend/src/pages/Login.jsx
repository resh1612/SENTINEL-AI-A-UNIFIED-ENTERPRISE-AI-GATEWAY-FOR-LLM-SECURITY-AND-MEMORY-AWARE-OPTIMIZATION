import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ErrorBanner from '../components/ErrorBanner'
import { ShieldIcon } from '../components/Icons'

export default function Login() {
  const { currentUser, login, register, isAuthLoading, authError, setAuthError, getDefaultRoute } =
    useAuth()
  const navigate = useNavigate()

  const [authMode, setAuthMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [role, setRole] = useState('user')

  if (currentUser) {
    return <Navigate to={getDefaultRoute(currentUser.role)} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setAuthError('')

    if (authMode === 'register' && password !== confirmPassword) {
      setAuthError('Passwords do not match.')
      return
    }

    try {
      const user =
        authMode === 'register'
          ? await register({ email, password, confirmPassword, firstName, lastName, role })
          : await login(email, password)
      navigate(getDefaultRoute(user.role), { replace: true })
    } catch {
      // Handled via AuthContext
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo-mark">
            <ShieldIcon size={22} />
          </div>
          <h1>SentinelAI</h1>
          <p>Enterprise AI Security &amp; Governance Gateway</p>
        </div>

        <ErrorBanner message={authError} onDismiss={() => setAuthError('')} />

        <form onSubmit={handleSubmit}>
          {authMode === 'register' && (
            <>
              <div style={{ display: 'flex', gap: '12px' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>First name</label>
                  <input
                    className="form-control"
                    type="text"
                    placeholder="John"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Last name</label>
                  <input
                    className="form-control"
                    type="text"
                    placeholder="Doe"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Organization role</label>
                <select className="form-control" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="admin">Admin (Full Control)</option>
                  <option value="manager">Manager (Apps &amp; Logs)</option>
                  <option value="user">User (Workspace Only)</option>
                </select>
              </div>
            </>
          )}

          <div className="form-group">
            <label>Email address</label>
            <input
              className="form-control"
              type="email"
              placeholder="admin@sentinelai.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              className="form-control"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {authMode === 'register' && (
            <div className="form-group">
              <label>Confirm password</label>
              <input
                className="form-control"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          )}

          <button className="btn btn-primary" type="submit" disabled={isAuthLoading}>
            {isAuthLoading ? 'Connecting...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '13px' }}>
          <button
            type="button"
            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: '500', cursor: 'pointer' }}
            onClick={() => {
              setAuthError('')
              setAuthMode(authMode === 'login' ? 'register' : 'login')
            }}
          >
            {authMode === 'login' ? 'Create an organization account' : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    </div>
  )
}
