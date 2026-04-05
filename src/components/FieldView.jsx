export default function FieldView({ payload }) {
  const items = Object.entries(payload || {})
  return (
    <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
      {items.map(([key, value]) => (
        <div key={key} className="rounded-xl border border-line bg-black/20 p-3">
          <div className="font-mono text-xs uppercase tracking-wide text-slate-500">Field {key}</div>
          <div className="mt-2 break-all font-mono text-sm text-slate-100">{String(value)}</div>
        </div>
      ))}
    </div>
  )
}
