function sortEntries(entries) {
  return [...entries].sort(([a], [b]) => {
    if (a === 't') return b === 't' ? 0 : -1
    if (b === 't') return 1
    return 0
  })
}

function fieldLabel(key) {
  if (key === 't') return 'MTI: '
  return `f${key}: `
}

export default function FieldView({ payload }) {
  const items = sortEntries(Object.entries(payload || {}))
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-black/20 p-3">
      {items.length === 0 ? (
        <div className="font-mono text-sm text-slate-500">—</div>
      ) : (
        <div className="space-y-1 font-mono text-sm text-slate-100">
          {items.map(([key, value]) => (
            <div key={key} className="whitespace-nowrap">
              <span className="text-slate-400">{fieldLabel(key)}</span>
              {String(value)}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
