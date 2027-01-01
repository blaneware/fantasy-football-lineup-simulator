#!/usr/bin/env node
/**
 * Rebuild the bundled ~500-player snapshot from live Sleeper + ESPN feeds.
 * Keeps the existing hand-tuned core pool, then adds the next fantasy-relevant
 * QB/RB/WR/TE/K names until the catalog is about 500 players including D/ST.
 */
import { writeFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const TARGET_TOTAL = 500
const SKILL_POS = new Set(['QB', 'RB', 'WR', 'TE', 'K'])
const TEAM_IDS = [
  'ARI', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'CIN', 'CLE', 'DAL', 'DEN', 'DET', 'GB',
  'HOU', 'IND', 'JAX', 'KC', 'LV', 'LAC', 'LAR', 'MIA', 'MIN', 'NE', 'NO', 'NYG',
  'NYJ', 'PHI', 'PIT', 'SF', 'SEA', 'TB', 'TEN', 'WAS',
]
const ESPN_TEAM_SLUG = { WAS: 'wsh' }
const SKIP_NAMES = new Set(['ben roethlisberger'])

const SIGMA = { steady: 0.24, balanced: 0.32, volatile: 0.42 }

function normalizeName(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function slug(name, team) {
  return `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${team.toLowerCase()}`
}

function teamAbbr(raw) {
  const value = String(raw ?? '').toUpperCase()
  if (value === 'WSH' || value === 'WAS') return 'WAS'
  if (value === 'JAC' || value === 'JAX') return 'JAX'
  if (value === 'LA' || value === 'LAR') return 'LAR'
  return TEAM_IDS.includes(value) ? value : null
}

function num(value, digits = 2) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  const factor = 10 ** digits
  return Math.round(n * factor) / factor
}

async function fetchJson(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} failed (${response.status})`)
  return response.json()
}

function parseExistingPlayers(source) {
  const rows = []
  const re = /(?:qb|rb|wr|te|k)\((?:'((?:\\'|[^'])*)'|"([^"]*)"), '([A-Z]+)'/g
  let match
  while ((match = re.exec(source))) {
    rows.push({ name: (match[1] || match[2]).replace(/\\'/g, "'"), team: match[3] })
  }
  return rows
}

function parseExistingPhotos(source) {
  const photos = {}
  const re = /'([^']+)': \{([^}]+)\}/g
  let match
  while ((match = re.exec(source))) {
    const espn = /espnId: '([^']+)'/.exec(match[2])
    const sleeper = /sleeperId: '([^']+)'/.exec(match[2])
    photos[match[1]] = {
      ...(espn ? { espnId: espn[1] } : {}),
      sleeperId: sleeper?.[1],
    }
  }
  return photos
}

function projectionStats(pos, stats = {}) {
  if (pos === 'QB') {
    return {
      passYds: num(stats.pass_yd, 0),
      passTD: num(stats.pass_td),
      passINT: num(stats.pass_int),
      rushYds: num(stats.rush_yd, 0),
      rushTD: num(stats.rush_td),
      fum: num(stats.fum_lost ?? stats.fum ?? 0.18),
    }
  }
  if (pos === 'RB') {
    return {
      rushYds: num(stats.rush_yd, 0),
      rushTD: num(stats.rush_td),
      rec: num(stats.rec),
      recYds: num(stats.rec_yd, 0),
      recTD: num(stats.rec_td),
      fum: num(stats.fum_lost ?? stats.fum ?? 0.08),
    }
  }
  if (pos === 'WR' || pos === 'TE') {
    return {
      rec: num(stats.rec),
      recYds: num(stats.rec_yd, 0),
      recTD: num(stats.rec_td),
      rushYds: num(stats.rush_yd, 0),
      fum: num(stats.fum_lost ?? stats.fum ?? (pos === 'TE' ? 0.03 : 0.04)),
    }
  }
  const short = num((stats.fgm_0_19 ?? 0) + (stats.fgm_20_29 ?? 0) + (stats.fgm_30_39 ?? 0))
  const made = num(stats.fgm)
  const att = num(stats.fga)
  return {
    fgShort: short,
    fgMid: num(stats.fgm_40_49),
    fgLong: num(stats.fgm_50p),
    xp: num(stats.xpm),
    fgMiss: num(Math.max(0, att - made) || ((stats.fgmiss_30_39 ?? 0) + (stats.fgmiss_40_49 ?? 0) + (stats.fgmiss_50p ?? 0) || 0.22)),
  }
}

function fallbackStats(pos, depth) {
  const starter = depth == null || depth <= 1
  if (pos === 'QB') return projectionStats(pos, { pass_yd: starter ? 210 : 120, pass_td: starter ? 1.15 : 0.55, pass_int: 0.7, rush_yd: 12, rush_td: 0.08 })
  if (pos === 'RB') return projectionStats(pos, { rush_yd: starter ? 42 : 18, rush_td: starter ? 0.28 : 0.1, rec: starter ? 1.8 : 0.8, rec_yd: starter ? 12 : 6, rec_td: 0.04 })
  if (pos === 'WR') return projectionStats(pos, { rec: starter ? 3.4 : 1.6, rec_yd: starter ? 42 : 18, rec_td: starter ? 0.22 : 0.08 })
  if (pos === 'TE') return projectionStats(pos, { rec: starter ? 3.2 : 1.4, rec_yd: starter ? 32 : 14, rec_td: starter ? 0.2 : 0.08 })
  return projectionStats(pos, { fgm_20_29: 0.3, fgm_30_39: 0.35, fgm_40_49: 0.28, fgm_50p: 0.16, fgm: 1.1, fga: 1.35, xpm: 2.0 })
}

function volatilityFor(pos, stats) {
  if (pos === 'K') return 'volatile'
  if (pos === 'QB' && (stats.rushYds ?? 0) >= 28) return 'volatile'
  if (pos === 'WR' && (stats.rec ?? 0) < 2.4) return 'volatile'
  if (pos === 'TE' && (stats.rec ?? 0) >= 5) return 'steady'
  if (pos === 'RB' && (stats.rushYds ?? 0) >= 70) return 'steady'
  return 'balanced'
}

function emptyStats() {
  return {
    passYds: 0, passTD: 0, passINT: 0, rushYds: 0, rushTD: 0, rec: 0, recYds: 0, recTD: 0, fum: 0,
    fgShort: 0, fgMid: 0, fgLong: 0, xp: 0, fgMiss: 0, sacks: 0, dstInt: 0, dstFR: 0, dstTD: 0,
    forcedFumbles: 0, safeties: 0, yardsAllowed: 0, ptsAllowed: 0, dstPts: 0,
  }
}

function isEligible(player) {
  const name = player.full_name || `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim()
  const pos = player.position
  const team = teamAbbr(player.team)
  if (!name || !team || !SKILL_POS.has(pos)) return false
  if (player.active === false) return false
  if (player.status === 'Retired') return false
  const reserve = ['IR', 'PUP', 'Sus', 'COV', 'NA'].includes(player.injury_status) || ['Injured Reserve', 'Physically Unable to Perform', 'Non Football Injury'].includes(player.status)
  if (player.status === 'Inactive' && !reserve) return false
  if (SKIP_NAMES.has(normalizeName(name))) return false
  const rank = player.search_rank == null ? NaN : Number(player.search_rank)
  if (!Number.isFinite(rank) || rank <= 0 || rank >= 999999) return false
  const age = Number(player.age) || 0
  const depth = player.depth_chart_order
  if (age >= 38 && depth == null) return false
  if ((player.years_exp ?? 0) >= 16 && depth == null) return false
  return true
}

function injuryStatus(raw) {
  const value = String(raw ?? '').trim().toLowerCase()
  if (value === 'questionable' || value === 'q') return 'Q'
  if (value === 'doubtful' || value === 'd') return 'D'
  if (value === 'out' || value === 'o' || value === 'cov' || value === 'inactive') return 'O'
  if (value === 'ir' || value === 'injured reserve') return 'IR'
  if (value === 'pup' || value === 'physically unable to perform') return 'PUP'
  if (value === 'sus' || value === 'suspension' || value === 'suspended') return 'SUS'
  if (value === 'nfi' || value === 'non football injury' || value === 'non-football injury') return 'IR'
  if (value === 'na' || value === 'exempt' || value === "commissioner's exempt" || value === 'commissioners exempt') return 'EXEMPT'
  return null
}

function clipNote(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return undefined
  if (['questionable', 'doubtful', 'out', 'injured reserve', 'active', 'inactive'].includes(text.toLowerCase())) {
    return undefined
  }
  return text.length > 220 ? `${text.slice(0, 217).trim()}...` : text
}

function alignedNote(status, value) {
  const text = clipNote(value)
  if (!text) return undefined
  const lower = text.toLowerCase()
  if ((status === 'IR' || status === 'PUP' || status === 'SUS' || status === 'EXEMPT' || status === 'O') && /\bquestionable\b/.test(lower) && !/\b(injured reserve|\bir\b|ruled out|out for)\b/.test(lower)) {
    return undefined
  }
  return text
}

async function loadEspnRosters() {
  const byKey = new Map()
  await Promise.all(TEAM_IDS.map(async (team) => {
    const slugName = ESPN_TEAM_SLUG[team] ?? team.toLowerCase()
    const payload = await fetchJson(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/${slugName}/roster`)
    for (const group of payload.athletes ?? []) {
      for (const athlete of group.items ?? []) {
        const name = athlete.displayName || athlete.fullName
        if (!name || !athlete.id) continue
        byKey.set(`${normalizeName(name)}|${team}`, String(athlete.id))
        byKey.set(normalizeName(name), String(athlete.id))
      }
    }
  }))
  return byKey
}

async function main() {
  const playersSource = readFileSync(join(root, 'src/data/players.ts'), 'utf8')
  const photosSource = readFileSync(join(root, 'src/data/playerPhotos.ts'), 'utf8')
  const existing = parseExistingPlayers(playersSource)
  const existingPhotos = parseExistingPhotos(photosSource)
  const existingNames = new Set(existing.map((row) => normalizeName(row.name)))
  existingNames.add('chigoziem okonkwo')
  existingNames.add('chig okonkwo')

  const [sleeper, projections, injuries, espnIds] = await Promise.all([
    fetchJson('https://api.sleeper.app/v1/players/nfl'),
    fetchJson('https://api.sleeper.app/projections/nfl/2026/17?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=K'),
    fetchJson('https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries'),
    loadEspnRosters(),
  ])

  const projById = new Map()
  for (const row of projections) {
    if (row?.player_id) projById.set(String(row.player_id), row)
  }

  const needed = TARGET_TOTAL - 32 - existing.length
  const candidates = []
  for (const [pid, player] of Object.entries(sleeper)) {
    if (!isEligible(player)) continue
    const name = player.full_name || `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim()
    if (existingNames.has(normalizeName(name))) continue
    const proj = projById.get(String(pid))
    const pts = Number(proj?.stats?.pts_ppr ?? 0)
    candidates.push({
      sleeperId: String(pid),
      name,
      team: teamAbbr(player.team),
      pos: player.position,
      rank: Number(player.search_rank),
      depth: player.depth_chart_order ?? 9,
      pts,
      espnId: player.espn_id ? String(player.espn_id) : espnIds.get(`${normalizeName(name)}|${teamAbbr(player.team)}`) || espnIds.get(normalizeName(name)) || null,
      stats: proj?.stats ? projectionStats(player.position, proj.stats) : fallbackStats(player.position, player.depth_chart_order),
    })
  }

  candidates.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    if (b.pts !== a.pts) return b.pts - a.pts
    return a.depth - b.depth
  })

  const extras = []
  const usedIds = new Set()
  const usedNames = new Set(existingNames)
  for (const row of candidates) {
    if (extras.length >= needed) break
    const key = normalizeName(row.name)
    if (usedNames.has(key)) continue
    let id = slug(row.name, row.team)
    if (usedIds.has(id)) id = `${id}-${row.sleeperId}`
    usedIds.add(id)
    usedNames.add(key)
    extras.push({ ...row, id })
  }

  if (extras.length < needed) {
    throw new Error(`Only found ${extras.length} extra players; needed ${needed}`)
  }

  const extraSource = `import type { Player } from '../lib/types'

/** Auto-generated fantasy-relevant depth. Refresh with \`npm run refresh-players\`. */
export const EXTRA_PLAYERS: Player[] = ${JSON.stringify(extras.map((row) => {
    const volatility = volatilityFor(row.pos, row.stats)
    return {
      id: row.id,
      name: row.name,
      team: row.team,
      pos: row.pos,
      stats: { ...emptyStats(), ...row.stats },
      volatility,
      sigma: SIGMA[volatility],
    }
  }), null, 2)}
`

  writeFileSync(join(root, 'src/data/playersExtra.ts'), extraSource)

  const photoLines = []
  const originalIds = new Set([
    ...existing.map((row) => slug(row.name, row.team)),
    ...Object.keys(existingPhotos).filter((id) => id.endsWith(`-${existingPhotos[id]?.sleeperId?.toLowerCase()}`) && existingPhotos[id]?.sleeperId?.length <= 3),
  ])
  const photoMap = {}
  for (const [id, ids] of Object.entries(existingPhotos)) {
    if (originalIds.has(id) && ids?.sleeperId) photoMap[id] = ids
  }
  for (const row of extras) {
    photoMap[row.id] = {
      ...(row.espnId ? { espnId: row.espnId } : {}),
      sleeperId: row.sleeperId,
    }
  }

  const originalOrder = [...photosSource.matchAll(/'([^']+)': \{/g)].map((match) => match[1]).filter((id) => originalIds.has(id))
  const seen = new Set()
  for (const id of originalOrder) {
    const ids = photoMap[id]
    if (!ids?.sleeperId) continue
    seen.add(id)
    photoLines.push(`  '${id}': { ${ids.espnId ? `espnId: '${ids.espnId}', ` : ''}sleeperId: '${ids.sleeperId}' },`)
  }
  for (const row of extras) {
    if (seen.has(row.id)) continue
    const ids = photoMap[row.id]
    photoLines.push(`  '${row.id}': { ${ids.espnId ? `espnId: '${ids.espnId}', ` : ''}sleeperId: '${ids.sleeperId}' },`)
  }

  const photoSource = `/** Verified ESPN + Sleeper photo IDs for the bundled 2026 player pool.
 *  Skill/K ESPN IDs come from ESPN NFL team rosters; Sleeper IDs from api.sleeper.app/v1/players/nfl.
 *  D/ST entries use the Sleeper team defense id and ESPN team logos.
 *  Refresh with \`npm run refresh-players\`.
 */
export interface PlayerPhotoIds {
  espnId?: string
  sleeperId: string
}

export const PLAYER_PHOTOS: Record<string, PlayerPhotoIds> = {
${photoLines.join('\n')}
}
`
  writeFileSync(join(root, 'src/data/playerPhotos.ts'), photoSource)

  const playersByNorm = new Map()
  for (const row of existing) {
    playersByNorm.set(normalizeName(row.name), { id: slug(row.name, row.team), name: row.name, team: row.team })
  }
  for (const row of extras) {
    playersByNorm.set(normalizeName(row.name), row)
  }
  playersByNorm.set('chig okonkwo', playersByNorm.get('chigoziem okonkwo'))

  const snapshot = {}
  for (const teamBlock of injuries.injuries ?? []) {
    for (const item of teamBlock.injuries ?? []) {
      const athlete = item.athlete
      const status = injuryStatus(item.status)
      const bodyPart = item.details?.type || item.details?.detail
      const note = item.shortComment || item.longComment
      const gameDay = status === 'O' && /coach'?s decision/i.test(`${bodyPart ?? ''} ${note ?? ''}`)
      if (!athlete?.displayName || !status || gameDay) continue
      const local = playersByNorm.get(normalizeName(athlete.displayName))
      if (!local) continue
      snapshot[local.id] = {
        status,
        source: 'espn',
        updatedAt: item.date || injuries.timestamp || new Date().toISOString(),
        ...(item.details?.type || item.details?.detail ? { bodyPart: item.details.type || item.details.detail } : {}),
        ...(alignedNote(status, item.shortComment || item.longComment) ? { note: alignedNote(status, item.shortComment || item.longComment) } : {}),
      }
    }
  }

  for (const player of Object.values(sleeper)) {
    const name = player.full_name || `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim()
    const local = playersByNorm.get(normalizeName(name))
    if (!local) continue
    const remoteTeam = teamAbbr(player.team)
    if (remoteTeam && local.team && remoteTeam !== local.team) continue
    if (!remoteTeam) continue
    const sleeperStatus = injuryStatus(player.injury_status) || injuryStatus(player.status)
    if (!sleeperStatus) continue
    const current = snapshot[local.id]
    const reserve = sleeperStatus === 'IR' || sleeperStatus === 'PUP' || sleeperStatus === 'SUS' || sleeperStatus === 'EXEMPT'
    if (!current || (reserve && current.status !== 'IR' && current.status !== 'PUP' && current.status !== 'SUS' && current.status !== 'EXEMPT')) {
      snapshot[local.id] = {
        status: sleeperStatus,
        source: 'sleeper',
        updatedAt: new Date().toISOString(),
        ...(player.injury_body_part ? { bodyPart: player.injury_body_part } : {}),
        ...(alignedNote(sleeperStatus, player.injury_notes) ? { note: alignedNote(sleeperStatus, player.injury_notes) } : {}),
      }
    }
  }

  const injuryEntries = Object.entries(snapshot)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, record]) => {
      const fields = [
        `status: '${record.status}'`,
        `source: '${record.source}'`,
        `updatedAt: ${JSON.stringify(record.updatedAt)}`,
      ]
      if (record.bodyPart) fields.push(`bodyPart: ${JSON.stringify(record.bodyPart)}`)
      if (record.note) fields.push(`note: ${JSON.stringify(record.note)}`)
      return `  '${id}': { ${fields.join(', ')} },`
    })

  const injurySource = `import type { InjuryRecord } from '../lib/types'

/** Week 17 snapshot as of December 31, 2026. Live refresh can replace these tags. */
export const INJURY_SNAPSHOT_AS_OF = '2026-12-31'
export const INJURY_SNAPSHOT_LABEL = 'Week 17 · December 31, 2026'

export const INJURY_SNAPSHOT: Record<string, InjuryRecord> = {
${injuryEntries.join('\n')}
}
`
  writeFileSync(join(root, 'src/data/injuries.ts'), injurySource)

  const missingEspn = extras.filter((row) => !row.espnId).map((row) => row.name)
  console.log(`Wrote ${extras.length} extra players; pool target ${TARGET_TOTAL}`)
  console.log(`Brian Robinson Jr.: ${extras.find((row) => row.name === 'Brian Robinson Jr.')?.team ?? 'MISSING'} espn=${extras.find((row) => row.name === 'Brian Robinson Jr.')?.espnId ?? 'none'}`)
  console.log(`Joe Mixon: ${extras.find((row) => row.name === 'Joe Mixon')?.team ?? 'MISSING'}`)
  console.log(`Missing ESPN IDs: ${missingEspn.length}${missingEspn.length ? ` (${missingEspn.slice(0, 8).join(', ')})` : ''}`)
  console.log(`Injury tags: ${injuryEntries.length}`)
}

await main()
