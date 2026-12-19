import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import ErrorBanner from '../components/ErrorBanner'
import MarkdownRenderer from '../components/MarkdownRenderer'
import { CopyIcon, FileTextIcon, FolderIcon } from '../components/Icons'
import { copyToClipboard } from '../utils/clipboard'

export default function Documents() {
  const { currentUser, isSimulatedMode } = useAuth()
  const { simApps, simDocuments, setSimDocuments } = useDemoData()
  const { toast } = useToast()

  const [documents, setDocuments] = useState([])
  const [applications, setApplications] = useState([])
  const [gatewayAppId, setGatewayAppId] = useState('')
  const [activeDocument, setActiveDocument] = useState(null)
  const [docSearch, setDocSearch] = useState('')
  const [isUploadingDoc, setIsUploadingDoc] = useState(false)
  const [docAIOutput, setDocAIOutput] = useState('')
  const [isDocActionRunning, setIsDocActionRunning] = useState(false)
  const [error, setError] = useState('')

  const loadDocuments = useCallback(async () => {
    setError('')
    const orgId = currentUser?.organization || 1
    if (isSimulatedMode) {
      setDocuments(simDocuments)
      const apps = simApps.filter((a) => a.organization === orgId)
      setApplications(apps)
      setGatewayAppId((prev) => prev || (apps.length > 0 ? String(apps[0].id) : ''))
      return
    }
    try {
      const [docsRes, appsRes] = await Promise.all([api.get('/portal/documents/'), api.get('/applications/')])
      setDocuments(docsRes.data)
      setApplications(appsRes.data)
      setGatewayAppId((prev) => {
        if (prev && appsRes.data.some((a) => String(a.id) === String(prev))) return prev
        return appsRes.data.length > 0 ? String(appsRes.data[0].id) : ''
      })
    } catch (err) {
      setError(extractApiError(err, 'Failed to load documents.'))
    }
  }, [isSimulatedMode, currentUser?.organization, simDocuments, simApps])

  useEffect(() => {
    loadDocuments()
  }, [loadDocuments])

  const handleUploadFile = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setIsUploadingDoc(true)

    if (isSimulatedMode) {
      setTimeout(() => {
        const text = `[Demo Content for ${file.name}]\n\nSimulated extracted document content.`
        const newDoc = { id: simDocuments.length + 1, title: file.name, content: text, doc_type: 'uploaded', created_at: new Date().toISOString() }
        setSimDocuments([newDoc, ...simDocuments])
        setDocuments([newDoc, ...documents])
        setActiveDocument(newDoc)
        setIsUploadingDoc(false)
        toast.success('File uploaded (Demo Mode).')
      }, 350)
      return
    }

    const formData = new FormData()
    formData.append('file', file)

    try {
      const res = await api.post('/portal/documents/upload/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setDocuments([res.data, ...documents])
      setActiveDocument(res.data)
      toast.success('File uploaded and parsed successfully.')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to parse uploaded document.'))
    } finally {
      setIsUploadingDoc(false)
    }
  }

  const handleRunDocAction = async (actionType) => {
    if (!activeDocument || !gatewayAppId) {
      toast.warning('Select a document and ensure an AI application is available.')
      return
    }
    setIsDocActionRunning(true)
    setDocAIOutput('')

    const prefixes = {
      summarize: 'Summarize the following document content in a brief executive summary:\n\n',
      explain: 'Explain the core concepts and findings in the following text detail by detail:\n\n',
      faqs: 'Generate a list of frequently asked questions (FAQs) with answers based on this text:\n\n',
      points: 'Extract a clean bulleted list of the key points, action items, and takeaways from this text:\n\n',
      rewrite: 'Rewrite the following document text in a more formal, polished business tone:\n\n',
    }
    const actionPrompt = `${prefixes[actionType] || ''}${activeDocument.content}`

    if (isSimulatedMode) {
      setTimeout(() => {
        setDocAIOutput(`### ${actionType.toUpperCase()} — ${activeDocument.title}\n\n[Demo Mode] Analysis completed safely through SentinelAI Gateway.`)
        setIsDocActionRunning(false)
      }, 350)
      return
    }

    try {
      const res = await api.post('/gateway/', {
        application: Number(gatewayAppId),
        prompt: actionPrompt,
        assistant: 'general',
      })
      setDocAIOutput(res.data.response)
    } catch (err) {
      const msg = extractApiError(err, 'Gateway validation blocked action.')
      setDocAIOutput(`Error: ${msg}`)
      toast.error(msg)
    } finally {
      setIsDocActionRunning(false)
    }
  }

  return (
    <>
      <Navbar onRefresh={loadDocuments} isLoading={isUploadingDoc || isDocActionRunning} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="documents-portal-layout">
          <div className="documents-sidebar-list">
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="card-title">Upload File</div>
              <label className="file-dropzone">
                <FolderIcon size={20} />
                <span>Click to upload document</span>
                <p>Supports .PDF, .DOCX, or .TXT</p>
                <input type="file" style={{ display: 'none' }} accept=".pdf,.docx,.doc,.txt" onChange={handleUploadFile} disabled={isUploadingDoc} />
              </label>
              {isUploadingDoc && <p style={{ color: 'var(--primary)', fontSize: '12px', marginTop: '10px' }}>Uploading &amp; parsing file text...</p>}
            </div>

            <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', marginBottom: 0, minHeight: 0 }}>
              <div className="card-title">Document Drive</div>
              <input
                type="text"
                placeholder="Search files"
                className="form-control"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                style={{ marginBottom: '12px' }}
              />

              <div style={{ flex: 1, overflowY: 'auto' }}>
                {documents
                  .filter((d) => d.title.toLowerCase().includes(docSearch.toLowerCase()))
                  .map((doc) => (
                    <div
                      key={doc.id}
                      className={`doc-list-item ${activeDocument?.id === doc.id ? 'active' : ''}`}
                      onClick={() => {
                        setActiveDocument(doc)
                        setDocAIOutput('')
                      }}
                    >
                      <FileTextIcon size={15} />
                      <div className="doc-item-meta">
                        <span className="doc-title" title={doc.title}>
                          {doc.title}
                        </span>
                        <span className="doc-type-label">{doc.doc_type}</span>
                      </div>
                    </div>
                  ))}
                {documents.length === 0 && <div className="no-docs-placeholder">No documents saved.</div>}
              </div>
            </div>
          </div>

          <div className="document-workspace-panel">
            {activeDocument ? (
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '16px', overflowY: 'auto' }}>
                <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', marginBottom: 0 }}>
                  <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{activeDocument.title}</span>
                    <span className="badge badge-neutral" style={{ textTransform: 'uppercase' }}>
                      {activeDocument.doc_type}
                    </span>
                  </div>

                  <div
                    style={{
                      flex: 1,
                      overflowY: 'auto',
                      background: '#09090b',
                      padding: '16px',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      fontSize: '13.5px',
                      whiteSpace: 'pre-wrap',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {activeDocument.content}
                  </div>
                </div>

                <div className="card" style={{ marginBottom: 0 }}>
                  <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Document Copilot Actions</span>
                    <select className="form-control" value={gatewayAppId} onChange={(e) => setGatewayAppId(e.target.value)} style={{ width: 'auto', minWidth: '180px' }}>
                      {applications.map((app) => (
                        <option key={app.id} value={app.id}>
                          {app.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="doc-action-buttons">
                    <button className="btn btn-secondary" onClick={() => handleRunDocAction('summarize')} disabled={isDocActionRunning}>
                      Summarize
                    </button>
                    <button className="btn btn-secondary" onClick={() => handleRunDocAction('explain')} disabled={isDocActionRunning}>
                      Explain Content
                    </button>
                    <button className="btn btn-secondary" onClick={() => handleRunDocAction('faqs')} disabled={isDocActionRunning}>
                      Generate FAQs
                    </button>
                    <button className="btn btn-secondary" onClick={() => handleRunDocAction('points')} disabled={isDocActionRunning}>
                      Key Takeaways
                    </button>
                    <button className="btn btn-secondary" onClick={() => handleRunDocAction('rewrite')} disabled={isDocActionRunning}>
                      Formal Rewrite
                    </button>
                  </div>

                  {isDocActionRunning && <p style={{ color: 'var(--primary)', marginTop: '12px', fontSize: '13px' }}>Running analysis through API Gateway...</p>}

                  {docAIOutput && (
                    <div style={{ marginTop: '16px', padding: '16px', background: 'rgba(59, 130, 246, 0.06)', border: '1px solid rgba(59, 130, 246, 0.35)', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', alignItems: 'center' }}>
                        <strong style={{ fontSize: '13px' }}>Copilot Analysis Output</strong>
                        <button
                          type="button"
                          className="btn-action-small"
                          onClick={async () => {
                            const ok = await copyToClipboard(docAIOutput)
                            if (ok) toast.success('Copied output.')
                            else toast.error('Unable to copy output.')
                          }}
                        >
                          <CopyIcon size={13} />
                          <span>Copy</span>
                        </button>
                      </div>
                      <MarkdownRenderer text={docAIOutput} />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="document-welcome-placeholder">
                <FolderIcon size={32} />
                <h3>Enterprise Document Center</h3>
                <p>Upload a file or select an existing document from the sidebar to view it and run AI actions.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
