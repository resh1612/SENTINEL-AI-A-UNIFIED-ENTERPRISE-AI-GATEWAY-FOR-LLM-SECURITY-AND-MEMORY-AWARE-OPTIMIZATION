import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import ErrorBanner from '../components/ErrorBanner'
import { FileTextIcon } from '../components/Icons'

export default function DocumentGenerator() {
  const { currentUser, isSimulatedMode } = useAuth()
  const { simApps, simDocuments, setSimDocuments } = useDemoData()
  const { toast } = useToast()

  const [applications, setApplications] = useState([])
  const [gatewayAppId, setGatewayAppId] = useState('')
  const [selectedTemplate, setSelectedTemplate] = useState('email')
  const [templateParams, setTemplateParams] = useState({
    recipient: '',
    subject: '',
    tone: 'professional',
    keyPoints: '',
    sender: '',
    title: '',
  })
  const [generatedDocTitle, setGeneratedDocTitle] = useState('')
  const [generatedDocContent, setGeneratedDocContent] = useState('')
  const [isGeneratingDoc, setIsGeneratingDoc] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  const loadApps = useCallback(async () => {
    const orgId = currentUser?.organization || 1
    if (isSimulatedMode) {
      const apps = simApps.filter((a) => a.organization === orgId)
      setApplications(apps)
      setGatewayAppId((prev) => prev || (apps.length > 0 ? String(apps[0].id) : ''))
      return
    }
    try {
      const res = await api.get('/applications/')
      setApplications(res.data)
      setGatewayAppId((prev) => {
        if (prev && res.data.some((a) => String(a.id) === String(prev))) return prev
        return res.data.length > 0 ? String(res.data[0].id) : ''
      })
    } catch (err) {
      setError(extractApiError(err, 'Failed to load AI applications.'))
    }
  }, [isSimulatedMode, currentUser?.organization, simApps])

  useEffect(() => {
    loadApps()
  }, [loadApps])

  const handleGenerateDoc = async (e) => {
    e.preventDefault()
    if (!gatewayAppId) {
      toast.warning('Please select a target AI model application first.')
      return
    }
    setIsGeneratingDoc(true)
    setError('')

    let prompt = `Generate a professional document of type "${selectedTemplate.replace('_', ' ')}".\n`
    prompt += `Document Title/Subject: ${templateParams.subject || 'Standard Topic'}\n`
    if (templateParams.recipient) prompt += `Recipient/Target Audience: ${templateParams.recipient}\n`
    if (templateParams.sender) prompt += `Sender Details: ${templateParams.sender} (${templateParams.title || 'Staff'})\n`
    if (templateParams.tone) prompt += `Tone: ${templateParams.tone}\n`
    if (templateParams.keyPoints) prompt += `Core Outline/Points to include:\n${templateParams.keyPoints}\n`
    prompt += '\nPlease write the entire document text in full. Use clean layouts and sections.'

    if (isSimulatedMode) {
      setTimeout(() => {
        const mockContent =
          selectedTemplate === 'email'
            ? `Subject: ${templateParams.subject || 'Important Business Details'}\n\nDear ${templateParams.recipient || 'Recipient'},\n\n${templateParams.keyPoints || '- Discussion points'}\n\nBest regards,\n${templateParams.sender || 'Staff member'}`
            : `### ${templateParams.subject || 'BUSINESS DOCUMENT'}\n\nPrepared by: ${templateParams.sender || 'Staff'}\n\n#### Key Points:\n${templateParams.keyPoints || 'Standard corporate guidelines.'}`
        setGeneratedDocTitle(templateParams.subject || `New ${selectedTemplate.toUpperCase()}`)
        setGeneratedDocContent(mockContent)
        setIsGeneratingDoc(false)
        toast.success('Document generated (Demo Mode).')
      }, 350)
      return
    }

    try {
      const res = await api.post('/gateway/', {
        application: Number(gatewayAppId),
        prompt,
        assistant: 'general',
      })
      setGeneratedDocTitle(templateParams.subject || `New ${selectedTemplate.toUpperCase()}`)
      setGeneratedDocContent(res.data.response)
      toast.success('Document generated successfully.')
    } catch (err) {
      const msg = extractApiError(err, 'Document generation blocked by Gateway safety scans.')
      setError(msg)
      toast.error(msg)
    } finally {
      setIsGeneratingDoc(false)
    }
  }

  const handleSaveDoc = async () => {
    if (!generatedDocContent.trim() || !generatedDocTitle.trim()) return
    setIsSaving(true)

    const payload = {
      title: generatedDocTitle,
      content: generatedDocContent,
      doc_type: 'generated',
      template_type: selectedTemplate,
    }

    if (isSimulatedMode) {
      const newDoc = { id: simDocuments.length + 1, ...payload, created_at: new Date().toISOString() }
      setSimDocuments([newDoc, ...simDocuments])
      toast.success("Document saved to 'My Documents' (Demo Mode).")
      setGeneratedDocContent('')
      setGeneratedDocTitle('')
      setIsSaving(false)
      return
    }

    try {
      await api.post('/portal/documents/', payload)
      toast.success("Document saved to 'My Documents'.")
      setGeneratedDocContent('')
      setGeneratedDocTitle('')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save document.'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <Navbar onRefresh={loadApps} isLoading={isGeneratingDoc} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <div className="doc-generator-layout">
          <div className="card">
            <div className="card-title">Document Parameters</div>

            <div className="form-group">
              <label>AI Model Engine</label>
              <select className="form-control" value={gatewayAppId} onChange={(e) => setGatewayAppId(e.target.value)}>
                {applications.length === 0 ? (
                  <option value="">No applications available</option>
                ) : (
                  applications.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.name} ({app.provider} · {app.model_name})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="form-group">
              <label>Template Type</label>
              <select className="form-control" value={selectedTemplate} onChange={(e) => setSelectedTemplate(e.target.value)}>
                <option value="email">Business Email</option>
                <option value="formal_letter">Formal Business Letter</option>
                <option value="report">Formal Summary Report</option>
                <option value="meeting_minutes">Meeting Minutes</option>
                <option value="project_proposal">Project Proposal Outline</option>
                <option value="resume">Employment Resume</option>
                <option value="job_description">Job Description Spec</option>
                <option value="policy">Corporate Rules Policy</option>
                <option value="documentation">Feature Documentation</option>
              </select>
            </div>

            <form onSubmit={handleGenerateDoc}>
              <div className="form-group">
                <label>Document Subject / Title</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Q3 Sales Expansion or Leave Policy Update"
                  value={templateParams.subject}
                  onChange={(e) => setTemplateParams({ ...templateParams, subject: e.target.value })}
                  required
                />
              </div>

              {['email', 'formal_letter'].includes(selectedTemplate) && (
                <div className="form-group">
                  <label>Recipient Name / Audience</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. John Doe or HR Department"
                    value={templateParams.recipient}
                    onChange={(e) => setTemplateParams({ ...templateParams, recipient: e.target.value })}
                  />
                </div>
              )}

              {['email', 'formal_letter', 'report', 'project_proposal'].includes(selectedTemplate) && (
                <div className="form-group">
                  <label>Sender Full Name &amp; Title</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Sender Name"
                      value={templateParams.sender}
                      onChange={(e) => setTemplateParams({ ...templateParams, sender: e.target.value })}
                    />
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Title (e.g. Director)"
                      value={templateParams.title}
                      onChange={(e) => setTemplateParams({ ...templateParams, title: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <div className="form-group">
                <label>Tone of Writing</label>
                <select className="form-control" value={templateParams.tone} onChange={(e) => setTemplateParams({ ...templateParams, tone: e.target.value })}>
                  <option value="professional">Professional &amp; Direct</option>
                  <option value="casual">Friendly &amp; Casual</option>
                  <option value="persuasive">Persuasive Proposal</option>
                  <option value="apologetic">Apologetic / Supportive</option>
                </select>
              </div>

              <div className="form-group">
                <label>Core Outline &amp; Key Points</label>
                <textarea
                  rows="5"
                  className="form-control"
                  placeholder="List bullet points of content to include in the generated document..."
                  value={templateParams.keyPoints}
                  onChange={(e) => setTemplateParams({ ...templateParams, keyPoints: e.target.value })}
                  required
                />
              </div>

              <button className="btn btn-primary btn-compact" type="submit" disabled={isGeneratingDoc || !gatewayAppId}>
                {isGeneratingDoc ? 'Generating...' : 'Generate Document'}
              </button>
            </form>
          </div>

          <div className="card">
            <div className="card-title">Draft Editor</div>
            {generatedDocContent ? (
              <div className="editor-workspace">
                <input
                  type="text"
                  className="form-control"
                  value={generatedDocTitle}
                  onChange={(e) => setGeneratedDocTitle(e.target.value)}
                />
                <textarea
                  className="form-control editor-textarea"
                  rows="18"
                  value={generatedDocContent}
                  onChange={(e) => setGeneratedDocContent(e.target.value)}
                />
                <div className="editor-footer-buttons">
                  <button className="btn btn-primary btn-compact" onClick={handleSaveDoc} disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save to My Documents'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="editor-placeholder">
                <FileTextIcon size={32} />
                <p>Fill in the parameters on the left and click Generate Document to draft here.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
