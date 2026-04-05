import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

const inputClass =
  'w-full rounded-xl border border-line bg-black/20 px-4 py-2.5 font-mono outline-none focus:border-accent/40'
const btnClass =
  'rounded-xl border border-line px-3 py-2 text-sm text-slate-300 hover:border-accent/30 hover:bg-accent/5'
const btnPrimaryClass =
  'rounded-xl border border-accent/40 bg-accent/15 px-3 py-2 text-sm font-medium text-white hover:bg-accent/25'

function merchantFieldsMatch(s, p) {
  return (
    p.merchantId === s.merchantId &&
    p.merchantName === s.merchantName &&
    p.merchantCity === s.merchantCity &&
    p.merchantCountry === s.merchantCountry
  )
}

/** Stored id when valid; else single field match; '' = explicit unlink or ambiguous. */
function resolveCardProfileSelect(settings, profiles) {
  const id = settings.selectedCardProfileId
  if (id === '') return ''
  if (id) {
    const p = profiles.find((x) => x.id === id)
    if (p && p.pan === settings.pan && p.expiry === settings.expiry) return id
    return ''
  }
  const matches = profiles.filter((p) => p.pan === settings.pan && p.expiry === settings.expiry)
  if (matches.length === 1) return matches[0].id
  return ''
}

function resolveMerchantProfileSelect(settings, profiles) {
  const id = settings.selectedMerchantProfileId
  if (id === '') return ''
  if (id) {
    const p = profiles.find((x) => x.id === id)
    if (p && merchantFieldsMatch(settings, p)) return id
    return ''
  }
  const matches = profiles.filter((p) => merchantFieldsMatch(settings, p))
  if (matches.length === 1) return matches[0].id
  return ''
}

export function CardProfileSection({ settings, persistSettings, profiles, onRefresh, onError }) {
  const sel = useMemo(() => resolveCardProfileSelect(settings, profiles), [settings, profiles])
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({ label: '', pan: '', expiry: '' })

  useEffect(() => {
    const id = settings.selectedCardProfileId
    if (!id || id === '' || !profiles.length) return
    const p = profiles.find((x) => x.id === id)
    if (!p || p.pan !== settings.pan || p.expiry !== settings.expiry) {
      persistSettings({ ...settings, selectedCardProfileId: '' })
    }
  }, [settings.selectedCardProfileId, settings.pan, settings.expiry, profiles, persistSettings])

  const onSelectChange = (e) => {
    const id = e.target.value
    if (!id) {
      persistSettings({ ...settings, selectedCardProfileId: '' })
      return
    }
    const p = profiles.find((x) => x.id === id)
    if (!p) return
    persistSettings({
      ...settings,
      pan: p.pan,
      expiry: p.expiry,
      selectedCardProfileId: id,
    })
  }

  const editSelected = () => {
    const p = profiles.find((x) => x.id === sel)
    if (!p) return
    setEditingId(p.id)
    setForm({ label: p.label, pan: p.pan, expiry: p.expiry })
  }

  const newProfile = () => {
    setEditingId(null)
    setForm({ label: '', pan: '', expiry: '' })
  }

  const save = async () => {
    try {
      if (editingId) await api.updateCardProfile(editingId, form)
      else await api.createCardProfile(form)
      onError(null)
      await onRefresh()
    } catch (e) {
      onError(e.message)
    }
  }

  const remove = async () => {
    if (!sel) return
    if (!window.confirm('Delete this card profile?')) return
    const removedId = sel
    try {
      await api.deleteCardProfile(removedId)
      setEditingId(null)
      setForm({ label: '', pan: '', expiry: '' })
      onError(null)
      await onRefresh()
      if (settings.selectedCardProfileId === removedId) {
        persistSettings({ ...settings, selectedCardProfileId: '' })
      }
    } catch (e) {
      onError(e.message)
    }
  }

  return (
    <div className="rounded-xl border border-line bg-black/10 p-4">
      <div className="mb-3 text-sm font-semibold text-white">Card profiles</div>
      <p className="mb-3 text-xs text-slate-500">Saved in SQLite. Choose a profile to copy PAN and expiry into transaction variables.</p>
      <label className="mb-3 block">
        <div className="mb-2 text-sm text-slate-400">Apply saved profile</div>
        <select value={sel} onChange={onSelectChange} className={inputClass}>
          <option value="">— Select —</option>
          {profiles.map((p) => (
            <option value={p.id} key={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className={btnClass} onClick={newProfile}>
          New profile
        </button>
        <button type="button" className={btnClass} onClick={editSelected} disabled={!sel}>
          Edit selected
        </button>
        <button type="button" className={btnClass} onClick={remove} disabled={!sel}>
          Delete selected
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="block md:col-span-3">
          <div className="mb-2 text-sm text-slate-400">Display name</div>
          <input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} className={inputClass} />
        </label>
        <label className="block">
          <div className="mb-2 text-sm text-slate-400">PAN</div>
          <input value={form.pan} onChange={(e) => setForm((f) => ({ ...f, pan: e.target.value }))} className={inputClass} />
        </label>
        <label className="block">
          <div className="mb-2 text-sm text-slate-400">Expiry YYMM</div>
          <input value={form.expiry} onChange={(e) => setForm((f) => ({ ...f, expiry: e.target.value }))} className={inputClass} />
        </label>
        <div className="flex items-end">
          <button type="button" className={btnPrimaryClass} onClick={save}>
            {editingId ? 'Save changes' : 'Create profile'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function MerchantProfileSection({ settings, persistSettings, profiles, onRefresh, onError }) {
  const sel = useMemo(() => resolveMerchantProfileSelect(settings, profiles), [settings, profiles])
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({
    label: '',
    merchantId: '',
    merchantName: '',
    merchantCity: '',
    merchantCountry: '',
  })

  useEffect(() => {
    const id = settings.selectedMerchantProfileId
    if (!id || id === '' || !profiles.length) return
    const p = profiles.find((x) => x.id === id)
    if (!p || !merchantFieldsMatch(settings, p)) {
      persistSettings({ ...settings, selectedMerchantProfileId: '' })
    }
  }, [
    settings.selectedMerchantProfileId,
    settings.merchantId,
    settings.merchantName,
    settings.merchantCity,
    settings.merchantCountry,
    profiles,
    persistSettings,
  ])

  const onSelectChange = (e) => {
    const id = e.target.value
    if (!id) {
      persistSettings({ ...settings, selectedMerchantProfileId: '' })
      return
    }
    const p = profiles.find((x) => x.id === id)
    if (!p) return
    persistSettings({
      ...settings,
      merchantId: p.merchantId,
      merchantName: p.merchantName,
      merchantCity: p.merchantCity,
      merchantCountry: p.merchantCountry,
      selectedMerchantProfileId: id,
    })
  }

  const editSelected = () => {
    const p = profiles.find((x) => x.id === sel)
    if (!p) return
    setEditingId(p.id)
    setForm({
      label: p.label,
      merchantId: p.merchantId,
      merchantName: p.merchantName,
      merchantCity: p.merchantCity,
      merchantCountry: p.merchantCountry,
    })
  }

  const newProfile = () => {
    setEditingId(null)
    setForm({
      label: '',
      merchantId: '',
      merchantName: '',
      merchantCity: '',
      merchantCountry: '',
    })
  }

  const save = async () => {
    try {
      if (editingId) await api.updateMerchantProfile(editingId, form)
      else await api.createMerchantProfile(form)
      onError(null)
      await onRefresh()
    } catch (e) {
      onError(e.message)
    }
  }

  const remove = async () => {
    if (!sel) return
    if (!window.confirm('Delete this merchant profile?')) return
    const removedId = sel
    try {
      await api.deleteMerchantProfile(removedId)
      setEditingId(null)
      newProfile()
      onError(null)
      await onRefresh()
      if (settings.selectedMerchantProfileId === removedId) {
        persistSettings({ ...settings, selectedMerchantProfileId: '' })
      }
    } catch (e) {
      onError(e.message)
    }
  }

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  return (
    <div className="rounded-xl border border-line bg-black/10 p-4">
      <div className="mb-3 text-sm font-semibold text-white">Merchant profiles</div>
      <p className="mb-3 text-xs text-slate-500">Saved in SQLite. Choose a profile to copy merchant fields into transaction variables.</p>
      <label className="mb-3 block">
        <div className="mb-2 text-sm text-slate-400">Apply saved profile</div>
        <select value={sel} onChange={onSelectChange} className={inputClass}>
          <option value="">— Select —</option>
          {profiles.map((p) => (
            <option value={p.id} key={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className={btnClass} onClick={newProfile}>
          New profile
        </button>
        <button type="button" className={btnClass} onClick={editSelected} disabled={!sel}>
          Edit selected
        </button>
        <button type="button" className={btnClass} onClick={remove} disabled={!sel}>
          Delete selected
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block md:col-span-2">
          <div className="mb-2 text-sm text-slate-400">Display name</div>
          <input value={form.label} onChange={(e) => setField('label', e.target.value)} className={inputClass} />
        </label>
        {[
          ['merchantId', 'Merchant ID'],
          ['merchantName', 'Merchant name'],
          ['merchantCity', 'Merchant city'],
          ['merchantCountry', 'Merchant country'],
        ].map(([key, lbl]) => (
          <label key={key} className="block">
            <div className="mb-2 text-sm text-slate-400">{lbl}</div>
            <input value={form[key]} onChange={(e) => setField(key, e.target.value)} className={inputClass} />
          </label>
        ))}
        <div className="flex items-end md:col-span-2">
          <button type="button" className={btnPrimaryClass} onClick={save}>
            {editingId ? 'Save changes' : 'Create profile'}
          </button>
        </div>
      </div>
    </div>
  )
}
