import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const players = await server.ssrLoadModule('/src/data/players.ts')
  const photos = await server.ssrLoadModule('/src/data/playerPhotos.ts')
  const helper = await server.ssrLoadModule('/src/lib/playerPhotos.ts')
  const teams = await server.ssrLoadModule('/src/data/teams.ts')

  assert(players.PLAYERS.length >= 490 && players.PLAYERS.length <= 530, `Expected about 500 players, got ${players.PLAYERS.length}`)
  assert(Object.keys(photos.PLAYER_PHOTOS).length === players.PLAYERS.length, 'Photo map should cover every bundled player')

  let espn = 0
  let sleeper = 0
  let dst = 0
  for (const player of players.PLAYERS) {
    const ids = photos.PLAYER_PHOTOS[player.id]
    assert(ids, `Missing photo IDs for ${player.id}`)
    assert(ids.sleeperId, `Missing Sleeper ID for ${player.name}`)
    sleeper += 1
    if (player.pos === 'DST') {
      dst += 1
      assert(ids.sleeperId === player.team, `D/ST Sleeper ID should be the team abbr for ${player.name}`)
      assert(!ids.espnId, `D/ST should use team logos rather than athlete IDs for ${player.name}`)
      const sources = helper.photoSources(player)
      assert(sources.length === 1, `D/ST should have one logo source for ${player.name}`)
      assert(sources[0].includes('/teamlogos/nfl/500/'), `D/ST logo URL is wrong for ${player.name}`)
    } else {
      const sources = helper.photoSources(player)
      assert(sources.length >= 1, `Skill/K players need at least one headshot source for ${player.name}`)
      if (ids.espnId) {
        espn += 1
        assert(sources[0] === helper.espnHeadshotUrl(ids.espnId), `Primary source should be ESPN for ${player.name}`)
        assert(sources[1] === helper.sleeperHeadshotUrl(ids.sleeperId), `Fallback source should be Sleeper for ${player.name}`)
      } else {
        assert(sources[0] === helper.sleeperHeadshotUrl(ids.sleeperId), `Sleeper fallback should be used when ESPN ID is missing for ${player.name}`)
      }
    }
  }

  const skill = players.PLAYERS.length - dst
  assert(espn >= skill - 5, `Expected ESPN IDs for nearly every skill/K player, got ${espn} of ${skill}`)
  assert(sleeper === players.PLAYERS.length, `Expected a Sleeper ID for every player, got ${sleeper}`)
  assert(dst === 32, `Expected 32 D/ST logos, got ${dst}`)

  assert(helper.espnLogoAbbr('WAS') === 'wsh', 'Washington should use ESPN logo abbr wsh')
  assert(helper.espnLogoAbbr('JAX') === 'jax', 'Jacksonville should use jax')
  assert(helper.dstLogoUrl('WAS') === 'https://a.espncdn.com/i/teamlogos/nfl/500/wsh.png', 'WAS logo URL should use wsh')
  assert(helper.dstLogoUrl('KC') === 'https://a.espncdn.com/i/teamlogos/nfl/500/kc.png', 'KC logo URL should stay kc')

  for (const abbr of teams.TEAM_IDS) {
    const logo = helper.espnLogoAbbr(abbr)
    assert(/^[a-z]+$/.test(logo), `Logo abbr for ${abbr} should be lowercase`)
  }

  const chase = players.PLAYERS.find((player) => player.name === "Ja'Marr Chase")
  const allen = players.PLAYERS.find((player) => player.name === 'Josh Allen')
  const bijan = players.PLAYERS.find((player) => player.name === 'Bijan Robinson')
  const robinson = players.PLAYERS.find((player) => player.name === 'Brian Robinson Jr.')
  const mixon = players.PLAYERS.find((player) => player.name === 'Joe Mixon')
  const evans = players.PLAYERS.find((player) => player.name === 'Mike Evans')
  const chiefs = players.PLAYERS.find((player) => player.name === 'Chiefs D/ST')
  const texans = players.PLAYERS.find((player) => player.name === 'Texans D/ST')
  assert(chase && allen && bijan && robinson && mixon && evans && chiefs && texans, 'Expected spot-check players')
  assert(robinson.team === 'ATL', `Brian Robinson Jr. should be on ATL, got ${robinson.team}`)
  assert(mixon.team === 'SEA', `Joe Mixon should be on SEA, got ${mixon.team}`)
  assert(evans.team === 'SF', `Mike Evans should be on SF, got ${evans.team}`)
  assert(photos.PLAYER_PHOTOS[chase.id].espnId === '4362628', "Ja'Marr Chase ESPN ID mismatch")
  assert(photos.PLAYER_PHOTOS[allen.id].espnId === '3918298', 'Josh Allen ESPN ID mismatch')
  assert(photos.PLAYER_PHOTOS[bijan.id].espnId === '4430807', 'Bijan Robinson ESPN ID mismatch')
  assert(photos.PLAYER_PHOTOS[robinson.id].espnId === '4241474', 'Brian Robinson Jr. ESPN ID mismatch')
  assert(helper.playerInitials(chase) === 'JC', "Ja'Marr Chase initials should be JC")
  assert(helper.playerInitials(chiefs) === 'KC', 'Chiefs D/ST fallback should be KC')
  assert(helper.photoSources(allen)[0].includes('/3918298.png'), 'Josh Allen should use ESPN headshot')
  assert(helper.photoSources(robinson)[0].includes('/4241474.png'), 'Brian Robinson Jr. should use ESPN headshot')
  assert(helper.photoSources(chiefs)[0].includes('/kc.png'), 'Chiefs D/ST should use KC logo')
  assert(helper.photoSources(texans)[0].includes('/hou.png'), 'Texans D/ST should use HOU logo')

  console.log(`player photo checks passed: ${espn} ESPN IDs, ${sleeper} Sleeper IDs, ${dst} D/ST logos`)
} finally {
  await server.close()
}
