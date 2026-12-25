import { useState } from 'react'
import { TEAMS } from '../data/teams'
import { fallbackColors, photoSources, playerInitials, type PhotoPlayer } from '../lib/playerPhotos'

export function PlayerAvatar({
  player,
  size = 'compact',
  eager = false,
}: {
  player: PhotoPlayer
  size?: 'hero' | 'compact'
  eager?: boolean
}) {
  const sources = photoSources(player)
  const [photoState, setPhotoState] = useState({
    id: player.id,
    sourceIndex: 0,
    failed: sources.length === 0,
  })
  if (photoState.id !== player.id) {
    setPhotoState({
      id: player.id,
      sourceIndex: 0,
      failed: sources.length === 0,
    })
  }
  const sourceIndex = photoState.id === player.id ? photoState.sourceIndex : 0
  const failed = photoState.id === player.id ? photoState.failed : sources.length === 0
  const px = size === 'hero' ? 56 : 34
  const src = !failed ? sources[sourceIndex] : undefined
  const colors = fallbackColors(player.team)
  const team = TEAMS[player.team]

  return (
    <span
      className={`player-avatar player-avatar-${size} ${player.pos === 'DST' ? 'is-dst' : 'is-headshot'} ${failed || !src ? 'is-fallback' : ''}`}
      style={{
        width: px,
        height: px,
        background: failed || !src
          ? colors.background
          : player.pos === 'DST'
            ? '#182244'
            : team
              ? `${team.color}33`
              : '#182244',
      }}
      aria-hidden="true"
    >
      {src ? (
        <img
          src={src}
          alt=""
          width={px}
          height={px}
          decoding="async"
          loading={eager ? 'eager' : 'lazy'}
          onError={() => {
            setPhotoState((current) => {
              if (current.id !== player.id || current.failed) return current
              const next = current.sourceIndex + 1
              if (next >= sources.length) {
                return { ...current, failed: true }
              }
              return { ...current, sourceIndex: next }
            })
          }}
        />
      ) : (
        <span className="player-avatar-fallback">{playerInitials(player)}</span>
      )}
    </span>
  )
}
