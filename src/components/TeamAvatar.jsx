import { useState } from 'react'
import { initials } from '../lib/tournamentLogic'

export default function TeamAvatar({ team, size }) {
  const [broken, setBroken] = useState(false)
  const style = size ? { width: size, height: size, fontSize: Math.round(size * 0.38) } : undefined

  if (!team) return <div className="avatar bye" style={style}>—</div>
  if (team.logoUrl && !broken) {
    return <img className="avatar" style={style} src={team.logoUrl} alt="" onError={() => setBroken(true)} />
  }
  return (
    <div className="avatar init" style={style}>
      {initials(team.name)}
    </div>
  )
}