export default function StatusPill({ status, text }) {
  const classes = status === 'ok'
    ? 'bg-ok/15 text-ok border-ok/30'
    : status === 'warn'
      ? 'bg-warn/15 text-warn border-warn/30'
      : status === 'active'
        ? 'bg-accent/15 text-blue-300 border-accent/30'
        : 'bg-err/15 text-err border-err/30'

  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${classes}`}>
      {text}
    </span>
  )
}
