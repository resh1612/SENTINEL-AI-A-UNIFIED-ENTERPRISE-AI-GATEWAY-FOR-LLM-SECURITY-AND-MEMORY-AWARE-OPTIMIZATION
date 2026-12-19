import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import './App.css'
import { ToastProvider } from './context/ToastContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DemoDataProvider } from './context/DemoDataContext'
import Sidebar from './components/Sidebar'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Organizations from './pages/Organizations'
import Applications from './pages/Applications'
import Memory from './pages/Memory'
import GatewayTester from './pages/GatewayTester'
import Logs from './pages/Logs'
import Chat from './pages/Chat'
import DocumentGenerator from './pages/DocumentGenerator'
import Documents from './pages/Documents'
import SavedResponses from './pages/SavedResponses'
import Profile from './pages/Profile'

function AppLayout() {
  return (
    <>
      <Sidebar />
      <div className="main-panel">
        <Outlet />
      </div>
    </>
  )
}

function RootRedirect() {
  const { currentUser, getDefaultRoute } = useAuth()
  if (!currentUser) {
    return <Navigate to="/login" replace />
  }
  return <Navigate to={getDefaultRoute(currentUser.role)} replace />
}

function App() {
  return (
    <div className="app-container">
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <DemoDataProvider>
              <Routes>
                <Route path="/login" element={<Login />} />

                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  {/* Manager & Admin Routes */}
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'manager']}>
                        <Dashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/organizations"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'manager']}>
                        <Organizations />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/applications"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'manager']}>
                        <Applications />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/memory"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'manager']}>
                        <Memory />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/gateway"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'manager']}>
                        <GatewayTester />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/logs"
                    element={
                      <ProtectedRoute allowedRoles={['admin', 'manager']}>
                        <Logs />
                      </ProtectedRoute>
                    }
                  />

                  {/* Standard User Portal Routes */}
                  <Route
                    path="/chat"
                    element={
                      <ProtectedRoute allowedRoles={['user', 'manager', 'admin']}>
                        <Chat />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/document-generator"
                    element={
                      <ProtectedRoute allowedRoles={['user', 'manager', 'admin']}>
                        <DocumentGenerator />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/documents"
                    element={
                      <ProtectedRoute allowedRoles={['user', 'manager', 'admin']}>
                        <Documents />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/saved-responses"
                    element={
                      <ProtectedRoute allowedRoles={['user', 'manager', 'admin']}>
                        <SavedResponses />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile-settings"
                    element={
                      <ProtectedRoute allowedRoles={['user', 'manager', 'admin']}>
                        <Profile />
                      </ProtectedRoute>
                    }
                  />
                </Route>

                <Route path="/" element={<RootRedirect />} />
                <Route path="*" element={<RootRedirect />} />
              </Routes>
            </DemoDataProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </div>
  )
}

export default App
