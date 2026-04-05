import { useState } from 'react'
import { api } from '../lib/api'

const inputClass =
  'w-full rounded-xl border border-line bg-black/20 px-4 py-2.5 font-mono outline-none focus:border-accent/40'
const btnClass =
  'rounded-xl border border-line px-3 py-2 text-sm text-slate-300 hover:border-accent/30 hover:bg-accent/5'
const btnPrimaryClass =
  'rounded-xl border border-accent/40 bg-accent/15 px-3 py-2 text-sm font-medium text-white hover:bg-accent/25'

export function CardProfileSection({ settings, persistSettings, profiles, onRefresh, onError }) {
  const [sel, setSel] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({ label: '', pan: '', expiry: '' })

  const applyPreset = (id) => {
    const p = profiles.find((x) => x.id === id)
    if (!p) return
    persistSettings({ ...settings, pan: p.pan, expiry: p.expiry })
  }

  const onSelectChange = (e) => {
    const id = e.target.value
    setSel(id)
    if (id) applyPreset(id)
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
    try {
      await api.deleteCardProfile(sel)
      setSel('')
      setEditingId(null)
      setForm({ label: '', pan: '', expiry: '' })
      onError(null)
      await onRefresh()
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
  const [sel, setSel] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({
    label: '',
    merchantId: '',
    merchantName: '',
    merchantCity: '',
    merchantCountry: '',
  })

  const applyPreset = (id) => {
    const p = profiles.find((x) => x.id === id)
    if (!p) return
    persistSettings({
      ...settings,
      merchantId: p.merchantId,
      merchantName: p.merchantName,
      merchantCity: p.merchantCity,
      merchantCountry: p.merchantCountry,
    })
  }

  const onSelectChange = (e) => {
    const id = e.target.value
    setSel(id)
    if (id) applyPreset(id)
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
    try {
      await api.deleteMerchantProfile(sel)
      setSel('')
      setEditingId(null)
      newProfile()
      onError(null)
      await onRefresh()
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
