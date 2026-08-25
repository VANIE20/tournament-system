// Small persistent indicator so a lost connection reads as "you're offline",
// not "the app is broken". Only rendered for admins — guests never write,
// so there's nothing for them to lose.
export default function SyncStatus({ syncStatus }) {
  if (syncStatus === 'idle') return null

  const config = {
    saving: { label: 'Saving…', className: 'sync-badge sync-saving' },
    saved: { label: 'Saved', className: 'sync-badge sync-saved' },
    offline: { label: 'Offline — changes will not be saved', className: 'sync-badge sync-offline' },
    error: { label: "Couldn't save — check your connection", className: 'sync-badge sync-error' },
  }[syncStatus]

  if (!config) return null

  return (
    <div className={config.className}>
      <span className="sync-dot" />
      {config.label}
    </div>
  )
}
