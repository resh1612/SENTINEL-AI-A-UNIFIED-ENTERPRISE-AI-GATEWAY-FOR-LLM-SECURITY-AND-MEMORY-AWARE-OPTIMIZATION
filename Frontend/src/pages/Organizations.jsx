import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDemoData } from '../context/DemoDataContext'
import { useToast } from '../context/ToastContext'
import api, { extractApiError } from '../services/api'
import Navbar from '../components/Navbar'
import Loading from '../components/Loading'
import ErrorBanner from '../components/ErrorBanner'
import { PlusIcon, TrashIcon } from '../components/Icons'

const THREAT_CATEGORIES = [
  'JAILBREAK',
  'PROMPT_INJECTION',
  'MALICIOUS_INTENT',
  'SQL_INJECTION',
  'SENSITIVE_REQUEST',
  'TOXICITY',
  'PII_LEAK',
  'HALLUCINATION',
]

export default function Organizations() {
  const { currentUser, isSimulatedMode, loadProfile } = useAuth()
  const { simOrgs, setSimOrgs, simPolicies, setSimPolicies } = useDemoData()
  const { toast } = useToast()

  const [organizations, setOrganizations] = useState([])
  const [policies, setPolicies] = useState([])
  const [threatRules, setThreatRules] = useState([])
  const [orgSettings, setOrgSettings] = useState({
    threat_detection_enabled: true,
    response_validation_enabled: true,
    memory_caching_enabled: true,
    memory_similarity_threshold: 0.85,
    api_quota_limit: 100,
  })
  const [newOrgName, setNewOrgName] = useState('')
  const [newOrgDesc, setNewOrgDesc] = useState('')
  const [assignEmail, setAssignEmail] = useState('')

  const [newPolicyName, setNewPolicyName] = useState('')
  const [newPolicyType, setNewPolicyType] = useState('block_keywords')
  const [newPolicyWord, setNewPolicyWord] = useState('')
  const [newPolicyWordsList, setNewPolicyWordsList] = useState([])
  const [newPolicyRegex, setNewPolicyRegex] = useState('')
  const [newPolicyMaxLength, setNewPolicyMaxLength] = useState(500)

  const [ruleName, setRuleName] = useState('')
  const [ruleCategory, setRuleCategory] = useState('PROMPT_INJECTION')
  const [rulePattern, setRulePattern] = useState('')
  const [ruleRiskScore, setRuleRiskScore] = useState(85)
  const [ruleDesc, setRuleDesc] = useState('')

  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const loadOrganizations = useCallback(async () => {
    setIsLoading(true)
    setError('')
    const orgId = currentUser?.organization || 1

    if (isSimulatedMode) {
      const orgs = simOrgs.filter((o) => o.id === orgId)
      setOrganizations(orgs)
      if (orgs[0]?.settings) setOrgSettings((prev) => ({ ...prev, ...orgs[0].settings }))
      setPolicies(simPolicies.filter((p) => p.organization === orgId))
      setIsLoading(false)
      return
    }

    try {
      const [orgsRes, polRes, rulesRes] = await Promise.all([
        api.get('/organizations/'),
        api.get('/organizations/policies/'),
        currentUser?.role === 'admin' ? api.get('/gateway/threat-rules/') : Promise.resolve({ data: [] }),
      ])
      setOrganizations(orgsRes.data)
      if (orgsRes.data[0]?.settings) {
        setOrgSettings((prev) => ({ ...prev, ...orgsRes.data[0].settings }))
      }
      setPolicies(polRes.data)
      setThreatRules(rulesRes.data)
    } catch (err) {
      setError(extractApiError(err, 'Failed to load organizations and policies.'))
    } finally {
      setIsLoading(false)
    }
  }, [isSimulatedMode, currentUser?.organization, currentUser?.role, simOrgs, simPolicies])

  useEffect(() => {
    loadOrganizations()
  }, [loadOrganizations])

  const handleSaveOrgSettings = async (orgId) => {
    if (isSimulatedMode) {
      setSimOrgs(simOrgs.map((o) => (o.id === orgId ? { ...o, settings: orgSettings } : o)))
      toast.success('Organization settings saved (Demo Mode).')
      return
    }
    try {
      await api.patch(`/organizations/${orgId}/`, { settings: orgSettings })
      toast.success('Organization security settings saved.')
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save organization settings.'))
    }
  }

  const handleCreateOrg = async (e) => {
    e.preventDefault()
    if (!newOrgName.trim()) return
    if (isSimulatedMode) {
      const newOrg = {
        id: simOrgs.length + 1,
        name: newOrgName.trim(),
        description: newOrgDesc.trim(),
        settings: orgSettings,
      }
      setSimOrgs([...simOrgs, newOrg])
      setNewOrgName('')
      setNewOrgDesc('')
      toast.success('Organization created (Demo Mode).')
      return
    }
    try {
      await api.post('/organizations/', { name: newOrgName.trim(), description: newOrgDesc.trim() })
      setNewOrgName('')
      setNewOrgDesc('')
      toast.success('Organization created and linked to your account.')
      await loadProfile()
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to create organization.'))
    }
  }

  const handleAssignUser = async (orgId, e) => {
    e.preventDefault()
    if (!assignEmail.trim()) return
    if (isSimulatedMode) {
      toast.info(`Assigned ${assignEmail.trim()} (Demo Mode).`)
      setAssignEmail('')
      return
    }
    try {
      const res = await api.post(`/organizations/${orgId}/assign_user/`, { user_email: assignEmail.trim() })
      toast.success(res.data?.message || 'User assigned to organization.')
      setAssignEmail('')
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to assign user.'))
    }
  }

  const addPolicyWordTag = () => {
    const trimmed = newPolicyWord.trim()
    if (trimmed && !newPolicyWordsList.includes(trimmed)) {
      setNewPolicyWordsList([...newPolicyWordsList, trimmed])
      setNewPolicyWord('')
    }
  }

  const handleCreatePolicy = async (e) => {
    e.preventDefault()
    let config = {}
    if (newPolicyType === 'block_keywords') {
      if (newPolicyWordsList.length === 0) {
        toast.warning('Please add at least one keyword.')
        return
      }
      config = { keywords: newPolicyWordsList }
    } else if (newPolicyType === 'block_regex') {
      if (!newPolicyRegex.trim()) {
        toast.warning('Please enter a regex pattern.')
        return
      }
      config = { patterns: [newPolicyRegex.trim()] }
    } else if (newPolicyType === 'max_length') {
      config = { max_length: Number(newPolicyMaxLength) }
    } else if (newPolicyType === 'pii_shield') {
      config = { block_emails: true, block_phones: true }
    }

    if (isSimulatedMode) {
      const orgId = currentUser?.organization || 1
      const newPol = {
        id: simPolicies.length + 1,
        organization: orgId,
        name: newPolicyName,
        policy_type: newPolicyType,
        config,
        is_enabled: true,
      }
      setSimPolicies([...simPolicies, newPol])
      setNewPolicyName('')
      setNewPolicyWordsList([])
      setNewPolicyRegex('')
      toast.success('Policy created (Demo Mode).')
      return
    }

    try {
      await api.post('/organizations/policies/', {
        organization: currentUser?.organization,
        name: newPolicyName,
        policy_type: newPolicyType,
        config,
        is_enabled: true,
      })
      setNewPolicyName('')
      setNewPolicyWordsList([])
      setNewPolicyRegex('')
      toast.success('Policy created successfully.')
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to create policy.'))
    }
  }

  const handleTogglePolicy = async (policyId, currentStatus) => {
    if (isSimulatedMode) {
      setSimPolicies(simPolicies.map((p) => (p.id === policyId ? { ...p, is_enabled: !currentStatus } : p)))
      toast.info(`Policy ${!currentStatus ? 'enabled' : 'disabled'} (Demo Mode).`)
      return
    }

    try {
      await api.patch(`/organizations/policies/${policyId}/`, { is_enabled: !currentStatus })
      toast.success(`Policy ${!currentStatus ? 'enabled' : 'disabled'}.`)
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to toggle policy.'))
    }
  }

  const handleDeletePolicy = async (policyId) => {
    if (isSimulatedMode) {
      setSimPolicies(simPolicies.filter((p) => p.id !== policyId))
      toast.info('Policy deleted (Demo Mode).')
      return
    }
    try {
      await api.delete(`/organizations/policies/${policyId}/`)
      toast.success('Policy deleted.')
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete policy.'))
    }
  }

  const handleCreateThreatRule = async (e) => {
    e.preventDefault()
    if (!ruleName.trim() || !rulePattern.trim()) return
    try {
      await api.post('/gateway/threat-rules/', {
        name: ruleName.trim(),
        category: ruleCategory,
        pattern: rulePattern.trim(),
        risk_score: Number(ruleRiskScore),
        description: ruleDesc.trim(),
        is_enabled: true,
      })
      setRuleName('')
      setRulePattern('')
      setRuleDesc('')
      toast.success('Configurable threat rule added.')
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to create threat rule.'))
    }
  }

  const handleToggleThreatRule = async (rule) => {
    try {
      await api.patch(`/gateway/threat-rules/${rule.id}/`, { is_enabled: !rule.is_enabled })
      toast.success(`Threat rule ${!rule.is_enabled ? 'enabled' : 'disabled'}.`)
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update threat rule.'))
    }
  }

  const handleDeleteThreatRule = async (ruleId) => {
    try {
      await api.delete(`/gateway/threat-rules/${ruleId}/`)
      toast.success('Threat rule deleted.')
      loadOrganizations()
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete threat rule.'))
    }
  }

  return (
    <>
      <Navbar onRefresh={loadOrganizations} isLoading={isLoading} />
      <div className="workspace-content">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {isLoading && organizations.length === 0 ? (
          <Loading message="Loading organization settings..." />
        ) : (
          <div>
            {organizations.length === 0 ? (
              <div className="card">
                <div className="card-title">Create Organization</div>
                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Your account is not assigned to an organization yet. Create one to register AI applications and configure security policies.
                </p>
                <form onSubmit={handleCreateOrg} style={{ maxWidth: '480px' }}>
                  <div className="form-group">
                    <label>Organization Name</label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="e.g. Defenders AI"
                      value={newOrgName}
                      onChange={(e) => setNewOrgName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Description</label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="Enterprise security workspace"
                      value={newOrgDesc}
                      onChange={(e) => setNewOrgDesc(e.target.value)}
                    />
                  </div>
                  <button className="btn btn-primary btn-compact" type="submit">
                    <PlusIcon size={15} />
                    <span>Create Organization</span>
                  </button>
                </form>
              </div>
            ) : (
              organizations.map((org) => (
                <div key={org.id} className="card">
                  <div className="card-title">Active Organization &amp; Security Controls</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '20px', flexWrap: 'wrap', marginBottom: '16px' }}>
                    <div>
                      <h3 style={{ fontSize: '17px', fontWeight: 600 }}>{org.name}</h3>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px' }}>
                        {org.description || 'No description provided.'}
                      </p>
                    </div>
                    {currentUser?.role === 'admin' && (
                      <form onSubmit={(e) => handleAssignUser(org.id, e)} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input
                          className="form-control"
                          type="email"
                          placeholder="Assign user email..."
                          value={assignEmail}
                          onChange={(e) => setAssignEmail(e.target.value)}
                          style={{ width: '220px' }}
                          required
                        />
                        <button type="submit" className="btn btn-secondary btn-compact">
                          Assign User
                        </button>
                      </form>
                    )}
                  </div>

                  {currentUser?.role === 'admin' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', paddingTop: '14px', borderTop: '1px solid var(--glass-border)' }}>
                      <label className="switch-container" style={{ cursor: 'pointer' }}>
                        <span style={{ fontSize: '13px' }}>Threat Detection</span>
                        <span className="switch">
                          <input
                            type="checkbox"
                            checked={Boolean(orgSettings.threat_detection_enabled)}
                            onChange={(e) => setOrgSettings({ ...orgSettings, threat_detection_enabled: e.target.checked })}
                          />
                          <span className="slider" />
                        </span>
                      </label>
                      <label className="switch-container" style={{ cursor: 'pointer' }}>
                        <span style={{ fontSize: '13px' }}>Output Validation</span>
                        <span className="switch">
                          <input
                            type="checkbox"
                            checked={Boolean(orgSettings.response_validation_enabled)}
                            onChange={(e) => setOrgSettings({ ...orgSettings, response_validation_enabled: e.target.checked })}
                          />
                          <span className="slider" />
                        </span>
                      </label>
                      <label className="switch-container" style={{ cursor: 'pointer' }}>
                        <span style={{ fontSize: '13px' }}>Semantic Memory Cache</span>
                        <span className="switch">
                          <input
                            type="checkbox"
                            checked={Boolean(orgSettings.memory_caching_enabled)}
                            onChange={(e) => setOrgSettings({ ...orgSettings, memory_caching_enabled: e.target.checked })}
                          />
                          <span className="slider" />
                        </span>
                      </label>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <div style={{ flex: 1 }}>
                          <label style={{ fontSize: '11.5px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                            Similarity Threshold
                          </label>
                          <input
                            type="number"
                            step="0.05"
                            min="0.5"
                            max="1"
                            className="form-control"
                            value={orgSettings.memory_similarity_threshold ?? 0.85}
                            onChange={(e) => setOrgSettings({ ...orgSettings, memory_similarity_threshold: Number(e.target.value) })}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-compact"
                          style={{ marginTop: '18px' }}
                          onClick={() => handleSaveOrgSettings(org.id)}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}

            <div className="gateway-split">
              <div className="card">
                <div className="card-title">Define Custom Policy</div>
                <form onSubmit={handleCreatePolicy}>
                  <div className="form-group">
                    <label>Policy Name</label>
                    <input
                      className="form-control"
                      type="text"
                      placeholder="e.g. Block Credentials Leak"
                      value={newPolicyName}
                      onChange={(e) => setNewPolicyName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Protection Scope Type</label>
                    <select className="form-control" value={newPolicyType} onChange={(e) => setNewPolicyType(e.target.value)}>
                      <option value="block_keywords">Block Keywords</option>
                      <option value="block_regex">Block Regular Expression</option>
                      <option value="max_length">Limit Input Length</option>
                      <option value="pii_shield">PII Shield (Emails &amp; Phones)</option>
                    </select>
                  </div>

                  {newPolicyType === 'block_keywords' && (
                    <div className="form-group">
                      <label>Add blacklisted keyword</label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          className="form-control"
                          type="text"
                          placeholder="confidential"
                          value={newPolicyWord}
                          onChange={(e) => setNewPolicyWord(e.target.value)}
                        />
                        <button type="button" className="btn btn-secondary btn-compact" onClick={addPolicyWordTag}>
                          Add
                        </button>
                      </div>
                      <div className="tag-container">
                        {newPolicyWordsList.map((w) => (
                          <span key={w} className="tag">
                            {w}{' '}
                            <span
                              className="tag-remove"
                              onClick={() => setNewPolicyWordsList(newPolicyWordsList.filter((item) => item !== w))}
                            >
                              ×
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {newPolicyType === 'block_regex' && (
                    <div className="form-group">
                      <label>Regex pattern rule</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. ^\d{3}-\d{2}-\d{4}$"
                        value={newPolicyRegex}
                        onChange={(e) => setNewPolicyRegex(e.target.value)}
                        required
                      />
                    </div>
                  )}

                  {newPolicyType === 'max_length' && (
                    <div className="form-group">
                      <label>Maximum characters allowed</label>
                      <input
                        className="form-control"
                        type="number"
                        value={newPolicyMaxLength}
                        onChange={(e) => setNewPolicyMaxLength(e.target.value)}
                        required
                      />
                    </div>
                  )}

                  {newPolicyType === 'pii_shield' && (
                    <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '8px 0 14px' }}>
                      PII Shield scans prompts and responses automatically to prevent leaks of emails and phone numbers.
                    </p>
                  )}

                  <button className="btn btn-primary btn-compact" type="submit">
                    Create Policy Rule
                  </button>
                </form>
              </div>

              <div className="card">
                <div className="card-title">Active Policy Rules</div>
                <div style={{ display: 'flex', gap: '10px', flexDirection: 'column' }}>
                  {policies.length === 0 && (
                    <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>No policy rules defined yet.</p>
                  )}
                  {policies.map((policy) => (
                    <div key={policy.id} className="switch-container">
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '13.5px' }}>{policy.name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          Type: <span style={{ textTransform: 'capitalize' }}>{policy.policy_type.replace('_', ' ')}</span>
                          {policy.policy_type === 'block_keywords' && ` · [${policy.config?.keywords?.join(', ')}]`}
                          {policy.policy_type === 'block_regex' && ` · [${policy.config?.patterns?.join(', ')}]`}
                          {policy.policy_type === 'max_length' && ` · [Limit: ${policy.config?.max_length}]`}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={policy.is_enabled}
                            onChange={() => handleTogglePolicy(policy.id, policy.is_enabled)}
                          />
                          <span className="slider" />
                        </label>
                        <button type="button" className="btn btn-danger-ghost btn-compact" onClick={() => handleDeletePolicy(policy.id)}>
                          <TrashIcon size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {currentUser?.role === 'admin' && !isSimulatedMode && (
              <div className="gateway-split" style={{ marginTop: '4px' }}>
                <div className="card">
                  <div className="card-title">Add Configurable Threat Rule</div>
                  <form onSubmit={handleCreateThreatRule}>
                    <div className="form-group">
                      <label>Rule Name</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. Block Payroll Dump"
                        value={ruleName}
                        onChange={(e) => setRuleName(e.target.value)}
                        required
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '10px' }}>
                      <div className="form-group">
                        <label>Threat Category</label>
                        <select className="form-control" value={ruleCategory} onChange={(e) => setRuleCategory(e.target.value)}>
                          {THREAT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat.replace('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Risk Score</label>
                        <input
                          className="form-control"
                          type="number"
                          min="0"
                          max="100"
                          value={ruleRiskScore}
                          onChange={(e) => setRuleRiskScore(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Regex Pattern</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="e.g. reveal\s+payroll"
                        value={rulePattern}
                        onChange={(e) => setRulePattern(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Description (Optional)</label>
                      <input
                        className="form-control"
                        type="text"
                        placeholder="Reason for blocking..."
                        value={ruleDesc}
                        onChange={(e) => setRuleDesc(e.target.value)}
                      />
                    </div>
                    <button className="btn btn-primary btn-compact" type="submit">
                      Add Threat Rule
                    </button>
                  </form>
                </div>

                <div className="card">
                  <div className="card-title">Custom Threat Rules ({threatRules.length})</div>
                  <div style={{ display: 'flex', gap: '10px', flexDirection: 'column' }}>
                    {threatRules.length === 0 && (
                      <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                        Built-in jailbreak, prompt injection, SQLi, PII, and toxicity scanners are active. Add custom regex rules on the left.
                      </p>
                    )}
                    {threatRules.map((rule) => (
                      <div key={rule.id} className="switch-container">
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '13.5px' }}>
                            {rule.name} <span className="badge badge-blocked_threat">{rule.category}</span>
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            /{rule.pattern}/ · Risk {rule.risk_score}%
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <label className="switch">
                            <input type="checkbox" checked={rule.is_enabled} onChange={() => handleToggleThreatRule(rule)} />
                            <span className="slider" />
                          </label>
                          <button type="button" className="btn btn-danger-ghost btn-compact" onClick={() => handleDeleteThreatRule(rule.id)}>
                            <TrashIcon size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
