import { useCallback, useEffect, useMemo, useState } from 'react'
import { Play, Power, PowerOff, RefreshCw, Settings, Table2, TerminalSquare } from 'lucide-react'
import Panel from './components/Panel'
import StatusPill from './components/StatusPill'
import FieldView from './components/FieldView'
import { CardProfileSection, MerchantProfileSection } from './components/TransactionProfileEditors'
import { api } from './lib/api'

const FALLBACK_SETTINGS = {
  hostIp: '176.113.80.246',
  hostPort: '8583',
  pan: '4111111111111111',
  expiry: '2512',
  merchantId: 'MERCHANT00001',
  merchantName: 'ShopX',
  merchantCity: 'CITY',
  merchantCountry: 'PL',
  currency: '978',
  amount: '10.00',
  selectedCardProfileId: null,
  selectedMerchantProfileId: null,
}

const tabs = [
  { id: 'main', label: 'Main', icon: TerminalSquare },
  { id: 'results', label: 'Results', icon: Table2 },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('main')
  const [settings, setSettings] = useState(FALLBACK_SETTINGS)
  const [results, setResults] = useState([])
  const [session, setSession] = useState({ signedOn: false, mockHost: false, connected: false, lastError: null })
  const [scenarios, setScenarios] = useState([])
  const [selectedScenarioNames, setSelectedScenarioNames] = useState([])
  const [loadingScenarios, setLoadingScenarios] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [running, setRunning] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState(null)
  const [cardProfiles, setCardProfiles] = useState([])
  const [merchantProfiles, setMerchantProfiles] = useState([])
  const [profileEditorError, setProfileEditorError] = useState(null)

  const refreshProfiles = useCallback(async () => {
    try {
      const [c, m] = await Promise.all([api.getCardProfiles(), api.getMerchantProfiles()])
      setCardProfiles(c.profiles || [])
      setMerchantProfiles(m.profiles || [])
    } catch {
      setCardProfiles([])
      setMerchantProfiles([])
    }
  }, [])

  const refreshSession = useCallback(async () => {
    try {
      const s = await api.getSession()
      setSession({
        signedOn: Boolean(s.signedOn),
        mockHost: Boolean(s.mockHost),
        connected: Boolean(s.connected),
        lastError: s.lastError || null,
      })
    } catch {
      setSession((prev) => ({ ...prev, signedOn: false }))
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function boot() {
      setLoadError(null)
      try {
        const [sRes, scenRes, txRes, cardRes, merchRes] = await Promise.all([
          api.getSettings().catch(() => null),
          api.getScenarios(),
          api.getTransactions(200).catch(() => ({ transactions: [] })),
          api.getCardProfiles().catch(() => ({ profiles: [] })),
          api.getMerchantProfiles().catch(() => ({ profiles: [] })),
        ])
        if (cancelled) return
        if (sRes) setSettings({ ...FALLBACK_SETTINGS, ...sRes })
        setCardProfiles(cardRes.profiles || [])
        setMerchantProfiles(merchRes.profiles || [])
        const list = scenRes.scenarios || []
        setScenarios(list)
        setSelectedScenarioNames(list[0] ? [list[0].name] : [])
        setResults(txRes.transactions || [])
        await refreshSession()
      } catch (e) {
        if (!cancelled) setLoadError(e.message || 'Failed to reach API (is the server running?)')
      } finally {
        if (!cancelled) setLoadingScenarios(false)
      }
    }
    boot()
    return () => {
      cancelled = true
    }
  }, [refreshSession])

  useEffect(() => {
    const id = setInterval(refreshSession, 4000)
    return () => clearInterval(id)
  }, [refreshSession])

  useEffect(() => {
    if (activeTab !== 'settings') return
    refreshProfiles()
  }, [activeTab, refreshProfiles])

  const persistSettings = useCallback(async (next) => {
    setSettings(next)
    try {
      await api.putSettings(next)
    } catch {
      /* keep UI state; operator can retry */
    }
  }, [])

  const selectedScenarios = useMemo(
    () => scenarios.filter((scenario) => selectedScenarioNames.includes(scenario.name)),
    [scenarios, selectedScenarioNames],
  )

  const toggleScenario = (name) => {
    setSelectedScenarioNames((current) => (
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name]
    ))
  }

  const onSettingChange = (key, value) => {
    let next = { ...settings, [key]: value }
    if (key === 'pan' || key === 'expiry') {
      const sid = next.selectedCardProfileId
      if (sid && cardProfiles.length > 0) {
        const p = cardProfiles.find((x) => x.id === sid)
        if (!p || p.pan !== next.pan || p.expiry !== next.expiry) {
          next = { ...next, selectedCardProfileId: '' }
        }
      }
    }
    if (['merchantId', 'merchantName', 'merchantCity', 'merchantCountry'].includes(key)) {
      const sid = next.selectedMerchantProfileId
      if (sid && merchantProfiles.length > 0) {
        const p = merchantProfiles.find((x) => x.id === sid)
        if (
          !p ||
          p.merchantId !== next.merchantId ||
          p.merchantName !== next.merchantName ||
          p.merchantCity !== next.merchantCity ||
          p.merchantCountry !== next.merchantCountry
        ) {
          next = { ...next, selectedMerchantProfileId: '' }
        }
      }
    }
    persistSettings(next)
  }

  const mergeLoggedEntries = (e) => {
    if (e?.entry) setResults((c) => [e.entry, ...c])
    if (e?.entries?.length) setResults((c) => [...e.entries, ...c])
  }

  const onSignOn = async () => {
    setLoadError(null)
    try {
      const data = await api.signOn()
      if (data?.entry) {
        setResults((c) => [data.entry, ...c])
        setSelectedRecord(data.entry)
        setActiveTab('results')
      }
      await refreshSession()
    } catch (e) {
      setLoadError(e.message)
      mergeLoggedEntries(e)
      if (e?.entry) {
        setSelectedRecord(e.entry)
        setActiveTab('results')
      }
      await refreshSession()
    }
  }

  const onSignOff = async () => {
    setLoadError(null)
    try {
      const data = await api.signOff()
      if (data?.entry) {
        setResults((c) => [data.entry, ...c])
        setSelectedRecord(data.entry)
        setActiveTab('results')
      }
      await refreshSession()
    } catch (e) {
      setLoadError(e.message)
      mergeLoggedEntries(e)
      if (e?.entry) {
        setSelectedRecord(e.entry)
        setActiveTab('results')
      }
      await refreshSession()
    }
  }

  const runSelected = async () => {
    if (!session.signedOn || running || selectedScenarios.length === 0) return
    setRunning(true)
    setLoadError(null)
    try {
      const { entries } = await api.execute(selectedScenarios.map((s) => s.name))
      setResults((current) => [...entries, ...current])
      setSelectedRecord(entries[0] || null)
      setActiveTab('results')
    } catch (e) {
      setLoadError(e.message)
      mergeLoggedEntries(e)
      if (e?.entries?.[0]) {
        setSelectedRecord(e.entries[0])
        setActiveTab('results')
      } else if (e?.entry) {
        setSelectedRecord(e.entry)
        setActiveTab('results')
      }
    } finally {
      setRunning(false)
    }
  }

  const clearResults = async () => {
    try {
      await api.clearTransactions()
      setResults([])
      setSelectedRecord(null)
    } catch (e) {
      setLoadError(e.message)
    }
  }

  const signedOn = session.signedOn

  return (
    <div className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-col gap-4 rounded-2xl border border-line bg-panel/80 p-5 shadow-glow md:flex-row md:items-center md:justify-between">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs text-blue-200">
              SmartVista processing system · H2H generator
            </div>
            {session.mockHost && (
              <span className="inline-flex items-center rounded-full border border-warn/35 bg-warn/10 px-3 py-1 text-xs text-amber-200">
                MOCK_HOST · no TCP
              </span>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Operator console for ISO8583 scenario execution</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Scenarios load from <code className="text-slate-500">data/scenarios</code> via API. Settings and history use SQLite under{' '}
            <code className="text-slate-500">data/runtime</code>. Sign-on opens a long-lived TCP session to the host (unless mock mode).
          </p>
          {loadError && <p className="mt-2 text-sm text-err">{loadError}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={signedOn ? 'ok' : 'error'} text={signedOn ? 'Signed-on' : 'Signed-off'} />
          <div className="rounded-xl border border-line bg-black/20 px-4 py-3 text-sm text-slate-300">
            {settings.hostIp}:{settings.hostPort}
            {session.connected && <span className="ml-2 text-ok">· TCP</span>}
          </div>
        </div>
      </header>

      <nav className="mb-6 flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm transition ${active ? 'border-accent/40 bg-accent/15 text-white' : 'border-line bg-panel/60 text-slate-300 hover:bg-white/5'}`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          )
        })}
      </nav>

      {activeTab === 'main' && (
        <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <Panel
            title="Session and scenario runner"
            subtitle="Sign-on is mandatory before running scenarios. Live mode uses TCP to the configured host with echo keepalive; mock mode uses MOCK_HOST on the server."
            action={
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={onSignOn} className="inline-flex items-center gap-2 rounded-xl border border-ok/30 bg-ok/15 px-4 py-2 text-sm text-ok">
                  <Power size={16} /> Sign-on
                </button>
                <button type="button" onClick={onSignOff} className="inline-flex items-center gap-2 rounded-xl border border-err/30 bg-err/15 px-4 py-2 text-sm text-err">
                  <PowerOff size={16} /> Sign-off
                </button>
              </div>
            }
          >
            <div className="space-y-3">
              {loadingScenarios && <div className="text-sm text-slate-400">Loading scenarios…</div>}
              {scenarios.map((scenario) => (
                <label key={scenario.name} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-black/20 p-4 hover:border-accent/25 hover:bg-white/[0.03]">
                  <input
                    type="checkbox"
                    checked={selectedScenarioNames.includes(scenario.name)}
                    onChange={() => toggleScenario(scenario.name)}
                    className="mt-1 h-4 w-4 rounded border-line bg-black text-accent focus:ring-accent"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-sm font-semibold text-white">{scenario.name}</div>
                      <span className="rounded-full border border-accent2/25 bg-accent2/10 px-2 py-0.5 text-xs text-violet-200">
                        {scenario.steps?.length || 0} steps
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-400">{scenario.description}</p>
                  </div>
                </label>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={runSelected}
                disabled={!signedOn || running || selectedScenarios.length === 0}
                className="inline-flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/15 px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {running ? <RefreshCw className="animate-spin" size={16} /> : <Play size={16} />}
                Run selected scenario
              </button>
              <div className="text-sm text-slate-400">
                {selectedScenarios.length} selected · STAN and timestamps generated per step
              </div>
            </div>
          </Panel>

          <Panel title="Execution notes" subtitle="Reference behavior and operator flow">
            <div className="grid gap-3 text-sm text-slate-300">
              {[
                'Synchronous request/response per step over the signed-on TCP session (live) or mock delay (MOCK_HOST).',
                'Scenario steps can inherit fields from a prior step; reversals should carry RRN / PAN per SmartVista matching rules.',
                'PAN is masked (first 4 + last 6) in tables and field dumps returned to the browser.',
                'MVP: no MAC, no PIN translation; Field 55 is sent as provided.',
              ].map((note) => (
                <div key={note} className="rounded-xl border border-line bg-black/20 p-4">{note}</div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {activeTab === 'results' && (
        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <Panel
            title="Requests and responses"
            subtitle="Persisted in SQLite: scenarios, sign-on/off (1804), and failed runs (_attempt_failed) with error dumps."
            action={<button type="button" onClick={clearResults} className="rounded-xl border border-line px-4 py-2 text-sm text-slate-300">Clear history</button>}
          >
            <div className="overflow-hidden rounded-2xl border border-line">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-line text-sm">
                  <thead className="bg-black/20 text-left text-slate-400">
                    <tr>
                      {['Time', 'Scenario', 'Step', 'PAN', 'Req MTI', 'Resp MTI', 'RC', 'Amount', 'Status'].map((head) => (
                        <th key={head} className="px-4 py-3 font-medium">{head}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {results.map((row) => (
                      <tr key={row.id} className="cursor-pointer bg-panel/40 hover:bg-white/[0.03]" onClick={() => setSelectedRecord(row)}>
                        <td className="px-4 py-3 text-slate-400">{new Date(row.createdAt).toLocaleTimeString()}</td>
                        <td className="px-4 py-3">{row.scenarioName}</td>
                        <td className="px-4 py-3 font-mono text-xs">{row.stepId}</td>
                        <td className="px-4 py-3 font-mono text-xs">{row.maskedPan || row.requestSummary?.pan || '—'}</td>
                        <td className="px-4 py-3 font-mono">{row.requestSummary?.mti ?? '—'}</td>
                        <td className="px-4 py-3 font-mono">{row.responseSummary?.mti ?? '—'}</td>
                        <td className="px-4 py-3 font-mono">{row.responseSummary?.rc ?? '—'}</td>
                        <td className="px-4 py-3 font-mono">{row.requestSummary?.amount ?? '—'}</td>
                        <td className="px-4 py-3"><StatusPill status={row.status} text={row.status.toUpperCase()} /></td>
                      </tr>
                    ))}
                    {results.length === 0 && (
                      <tr>
                        <td colSpan="9" className="px-4 py-10 text-center text-slate-500">No executions yet</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </Panel>

          <Panel title="Selected record" subtitle="Parsed ISO fields (PAN masked)">
            {selectedRecord ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusPill status={selectedRecord.status} text={selectedRecord.status === 'ok' ? 'Approved' : 'Error'} />
                  <div className="text-sm text-slate-300">{selectedRecord.explanation}</div>
                </div>

                <div>
                  <div className="mb-2 text-sm font-semibold text-white">Request payload</div>
                  <FieldView payload={selectedRecord.request} />
                </div>
                <div>
                  <div className="mb-2 text-sm font-semibold text-white">Response payload</div>
                  <FieldView payload={selectedRecord.response} />
                </div>
              </div>
            ) : (
              <div className="text-sm text-slate-500">Choose a row from the table to inspect fields.</div>
            )}
          </Panel>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="flex flex-col gap-6">
          <Panel title="Host connectivity" subtitle="Operator-managed network parameters (stored in SQLite)">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <div className="mb-2 text-sm text-slate-400">Host IP</div>
                <input value={settings.hostIp} onChange={(e) => onSettingChange('hostIp', e.target.value)} className="w-full rounded-xl border border-line bg-black/20 px-4 py-2.5 outline-none focus:border-accent/40" />
              </label>
              <label className="block">
                <div className="mb-2 text-sm text-slate-400">Port</div>
                <input value={settings.hostPort} onChange={(e) => onSettingChange('hostPort', e.target.value)} className="w-full rounded-xl border border-line bg-black/20 px-4 py-2.5 outline-none focus:border-accent/40" />
              </label>
            </div>
          </Panel>

          <Panel title="Transaction variables" subtitle="Values persist in SQLite (settings row). Card and merchant presets are separate profile tables.">
            <div className="space-y-4">
              {profileEditorError && <p className="text-sm text-err">{profileEditorError}</p>}
              <div className="grid gap-4 lg:grid-cols-2">
                <CardProfileSection
                  settings={settings}
                  persistSettings={persistSettings}
                  profiles={cardProfiles}
                  onRefresh={refreshProfiles}
                  onError={setProfileEditorError}
                />
                <MerchantProfileSection
                  settings={settings}
                  persistSettings={persistSettings}
                  profiles={merchantProfiles}
                  onRefresh={refreshProfiles}
                  onError={setProfileEditorError}
                />
              </div>

              <div className="rounded-xl border border-line bg-black/10 p-4">
                <div className="mb-1 text-sm font-semibold text-white">Transaction parameters</div>
                <p className="mb-4 text-xs text-slate-500">
                  Values sent with scenario steps (SQLite settings row). Populate from card/merchant profiles above, or edit here.
                </p>
                <div className="grid gap-4 md:grid-cols-2">
                  {[
                    ['pan', 'PAN'],
                    ['expiry', 'Expiry YYMM'],
                    ['merchantId', 'Merchant ID'],
                    ['merchantName', 'Merchant name'],
                    ['merchantCity', 'Merchant city'],
                    ['merchantCountry', 'Merchant country'],
                    ['currency', 'Currency'],
                    ['amount', 'Amount'],
                  ].map(([key, label]) => (
                    <label key={key}>
                      <div className="mb-2 text-sm text-slate-400">{label}</div>
                      <input value={settings[key]} onChange={(e) => onSettingChange(key, e.target.value)} className="w-full rounded-xl border border-line bg-black/20 px-4 py-2.5 font-mono outline-none focus:border-accent/40" />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </Panel>

          <Panel title="Generated automatically" subtitle="Read-only operator notes">
            <div className="grid gap-3 md:grid-cols-3">
              {['STAN is generated per request', 'Transmission timestamps are generated at run time', 'Response approvals and errors are shown with clear badges'].map((item) => (
                <div key={item} className="rounded-xl border border-line bg-black/20 p-4 text-sm text-slate-300">{item}</div>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </div>
  )
}
