const BASE_TABS = [
  { id: 'live', label: 'Live' },
  { id: 'teams', label: 'Teams' },
  { id: 'bracket', label: 'Bracket' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'predict', label: 'Predict' },
  { id: 'history', label: 'History' },
]

export function tabsForRole(isAdmin) {
  const tabs = [...BASE_TABS]
  if (isAdmin) tabs.splice(1, 0, { id: 'dashboard', label: 'Setup' })
  return tabs
}

export default function Tabs({ isAdmin, activeTab, onSetTab }) {
  const tabs = tabsForRole(isAdmin)
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button
          key={t.id}
          className={`tab-btn ${activeTab === t.id ? 'active' : ''}`}
          onClick={() => onSetTab(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}