import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  BookmarkIcon,
  BuildingIcon,
  CpuIcon,
  DashboardIcon,
  DatabaseIcon,
  FileTextIcon,
  FolderIcon,
  ListIcon,
  LogOutIcon,
  MessageIcon,
  ShieldIcon,
  TerminalIcon,
  UserIcon,
} from './Icons'

export default function Sidebar() {
  const { currentUser, logout } = useAuth()
  const navigate = useNavigate()
  const isManagerOrAdmin = currentUser?.role === 'admin' || currentUser?.role === 'manager'

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">
          <ShieldIcon size={17} />
        </div>
        <h2>SentinelAI</h2>
      </div>

      <nav className="nav-links">
        {isManagerOrAdmin && (
          <>
            <div className="nav-section-label">Governance</div>
            <NavLink to="/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <DashboardIcon />
              <span>Dashboard</span>
            </NavLink>
            <NavLink to="/organizations" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <BuildingIcon />
              <span>Policies &amp; Configs</span>
            </NavLink>
            <NavLink to="/applications" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <CpuIcon />
              <span>AI Applications</span>
            </NavLink>
            <NavLink to="/memory" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <DatabaseIcon />
              <span>Enterprise Memory</span>
            </NavLink>
            <NavLink to="/gateway" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <TerminalIcon />
              <span>Gateway Tester</span>
            </NavLink>
            <NavLink to="/logs" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <ListIcon />
              <span>Audit Logs</span>
            </NavLink>
          </>
        )}

        <div className="nav-section-label">Workspace</div>
        <NavLink to="/chat" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <MessageIcon />
          <span>AI Assistants</span>
        </NavLink>
        <NavLink to="/document-generator" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FileTextIcon />
          <span>Doc Generator</span>
        </NavLink>
        <NavLink to="/documents" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <FolderIcon />
          <span>My Documents</span>
        </NavLink>
        <NavLink to="/saved-responses" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <BookmarkIcon />
          <span>Saved Responses</span>
        </NavLink>
        <NavLink to="/profile-settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <UserIcon />
          <span>Profile Settings</span>
        </NavLink>
      </nav>

      <div className="sidebar-footer">
        <div className="user-info">
          <span className="user-email">{currentUser?.email}</span>
          <span className="user-role">
            {currentUser?.role} · {currentUser?.organization_name || 'No organization'}
          </span>
        </div>
        <button className="btn btn-secondary btn-compact" style={{ width: '100%' }} onClick={handleLogout}>
          <LogOutIcon />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  )
}
