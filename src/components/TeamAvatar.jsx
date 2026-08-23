import { useState } from 'react'
import { initials } from '../lib/tournamentLogic'

export default function TeamAvatar({ team }) {
  const [broken, setBroken] = useState(false)

  if (!team) return <div className="avatar bye">—</div>
  if (team.logoUrl && !broken) {
    return <img className="avatar" src={team.logoUrl} alt="" onError={() => setBroken(true)} />
  }
  return <div className="avatar init">{initials(team.name)}</div>
}
