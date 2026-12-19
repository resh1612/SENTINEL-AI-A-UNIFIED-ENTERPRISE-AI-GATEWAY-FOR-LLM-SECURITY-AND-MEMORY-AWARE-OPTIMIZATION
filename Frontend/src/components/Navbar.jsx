import { useLocation } from 'react-router-dom'
import { RefreshIcon } from './Icons'

const ROUTE_TITLES = {
  '/dashboard': 'Dashboard Analytics',
  '/organizations': 'Policies & Organization',
  '/applications': 'AI Applications',
  '/memory': 'Enterprise Memory',
  '/gateway': 'AI Gateway Tester',
  '/logs': 'Audit Logs',
  '/chat': 'AI Assistants',
  '/document-generator': 'Document Generator',
  '/documents': 'My Documents',
  '/saved-responses': 'Saved Responses',
  '/profile-settings': 'Profile Settings',
}

export default function Navbar({ onRefresh, isLoading }) {
  const { pathname } = useLocation()
  const title = ROUTE_TITLES[pathname] || 'SentinelAI Console'

  return (
    <header className="header">
      <h3>{title}</h3>

      {onRefresh && (
        <button className="btn btn-secondary btn-compact" onClick={onRefresh} disabled={isLoading}>
          <RefreshIcon />
          <span>{isLoading ? 'Syncing...' : 'Refresh'}</span>
        </button>
      )}
    </header>
  )
}
