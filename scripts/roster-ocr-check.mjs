import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createWorker } from 'tesseract.js'
import { FIXTURES } from './ocr-fixtures.mjs'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const artifacts = '/opt/cursor/artifacts'
mkdirSync(artifacts, { recursive: true })
const work = join(tmpdir(), 'ffls-ocr-suite')
mkdirSync(work, { recursive: true })

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

const espn = await server.ssrLoadModule('/src/lib/espn.ts')
const ocr = await server.ssrLoadModule('/src/lib/rosterOcr.ts')
const match = await server.ssrLoadModule('/src/lib/rosterOcrMatch.ts')

const url = espn.parseEspnLeagueInput(
  'https://fantasy.espn.com/football/team?leagueId=899513&teamId=4&seasonId=2026',
)
assert(url.leagueId === '899513' && url.teamId === 4 && url.seasonId === '2026', 'ESPN URL parse failed')
assert(espn.parseEspnLeagueInput('899513').leagueId === '899513', 'ESPN league ID parse failed')

const noisy = `
STARTERS
QB  Josh Allen  BUF  24.1
RB Jahmyr Glbbs DET Q
W/R/T Puka Nacua LAR
TE Trey McBride ARI
FLEX Bijan Robinson ATL
K Brandon Aubrey DAL
D/ST Chiefs KC
BN Ja'Marr Chase CIN
Proj 118.4
`
const parsed = ocr.parseOcrRosterText(noisy)
const names = parsed.matched.map((player) => player.name)
for (const expected of ['Josh Allen', 'Jahmyr Gibbs', 'Puka Nacua', 'Trey McBride', 'Bijan Robinson', 'Brandon Aubrey']) {
  assert(names.includes(expected), `Expected OCR parse to match ${expected}, got ${names.join(', ')}`)
}
assert(parsed.matched.some((player) => player.pos === 'DST'), 'Expected a DST match from Chiefs')
assert(parsed.matches.some((row) => row.player?.name === "Ja'Marr Chase" && row.bench), 'Bench Ja\'Marr Chase should stay labeled bench')

const abbrev = ocr.parseOcrRosterText(`
QB J. Allen BUF
WR A. St. Brown DET
WR C. Lamb
RB D. Henry BAL
K K. Fairbairn HOU
`)
const abbrevNames = abbrev.matched.map((player) => player.name)
for (const expected of ['Josh Allen', 'Amon-Ra St. Brown', 'CeeDee Lamb', 'Derrick Henry', "Ka'imi Fairbairn"]) {
  assert(abbrevNames.includes(expected), `Abbreviated parse missed ${expected}: ${abbrevNames.join(', ')}`)
}
assert(!abbrevNames.includes('Keenan Allen'), 'J. Allen must not match Keenan Allen')

const allen = match.matchOcrName('J. Allen', { pos: 'QB', team: 'BUF' })
assert(allen.player?.name === 'Josh Allen', 'J. Allen + QB/BUF should be Josh Allen')
const bijanAbbrev = match.matchOcrName('B. Robinson', { pos: 'RB', team: 'ATL' })
assert(bijanAbbrev.player?.name === 'Bijan Robinson', 'B. Robinson + RB/ATL should stay Bijan Robinson')
const bijanBare = match.matchOcrName('B. Robinson', {})
assert(bijanBare.player?.name === 'Bijan Robinson', 'Bare B. Robinson should resolve to the featured Falcons RB')
const brianFull = match.matchOcrName('Brian Robinson Jr.', { pos: 'RB', team: 'ATL' })
assert(brianFull.player?.name === 'Brian Robinson Jr.', 'Full Brian Robinson Jr. should match the Falcons RB')
const ambiguous = match.matchOcrName('J. Williams', {})
assert(ambiguous.ambiguous && ambiguous.candidates.length > 1, 'J. Williams without metadata should stay ambiguous')

const opponents = ocr.parseOcrRosterText(`
WR Puka Nacua vs Seahawks
WR CeeDee Lamb @ Broncos
DEF Broncos D/ST
Start Bijan over Gibbs
`)
const opponentNames = opponents.matched.map((player) => player.name)
assert(opponentNames.includes('Puka Nacua') && opponentNames.includes('CeeDee Lamb'), 'Opponent lines should still match rostered WRs')
assert(opponentNames.includes('Broncos D/ST'), 'Broncos D/ST should match')
assert(!opponentNames.includes('Seahawks D/ST'), 'Opponent Seahawks must not import as D/ST')
assert(!opponentNames.includes('Bijan Robinson'), 'News blurb must not import Bijan Robinson')

console.log('parse checks passed:', names.join(', '))

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-gpu'],
  headless: true,
})

async function renderFixture(fixture) {
  const htmlPath = join(work, `${fixture.id}.html`)
  const pngPath = join(artifacts, `fixture_${fixture.id}.png`)
  writeFileSync(htmlPath, fixture.html)
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await page.goto(`file://${htmlPath}`)
  await page.screenshot({ path: pngPath })
  await page.close()
  writeFileSync(join(work, `${fixture.id}.png`), readFileSync(pngPath))
  return pngPath
}

const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4173'], {
  cwd: process.cwd(),
  stdio: 'pipe',
})
await new Promise((resolve) => setTimeout(resolve, 1200))

async function openScreenshotTab(page) {
  await page.addInitScript(() => {
    localStorage.setItem('ffls-support-popup-v1', JSON.stringify({ dismissedAt: Date.now() }))
    localStorage.setItem('ffls-tnf-banner-v1', '1')
    localStorage.setItem('ffls-tnf-banner-week17-v1', '1')
  })
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Import League / Roster' }).click()
  await page.getByRole('button', { name: 'Screenshot', exact: true }).click()
}

async function uploadAndRead(page, files) {
  await page.locator('input.ocr-file').first().setInputFiles(files)
  await page.waitForSelector('.ocr-review, .form-error', { timeout: 180000 })
  const detected = await page.locator('.ocr-player b').allTextContents()
  const starters = await page.locator('.ocr-player:not(.bench) b').allTextContents()
  const bench = await page.locator('.ocr-player.bench b').allTextContents()
  return { detected, starters, bench }
}

const fixtureScores = []
let exitCode = 0
try {
  const worker = await createWorker('eng')
  try {
    for (const fixture of FIXTURES) {
      const pngPath = await renderFixture(fixture)
      const raw = await worker.recognize(readFileSync(pngPath))
      const rawParsed = ocr.parseOcrRosterText(raw.data.text || '')
      console.log(`\n[${fixture.id}] node tesseract text:\n${raw.data.text}`)
      console.log(`[${fixture.id}] node parse:`, rawParsed.matched.map((player) => player.name).join(', ') || '(none)')

      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
      await openScreenshotTab(page)
      const ui = await uploadAndRead(page, pngPath)
      await page.locator('.ocr-review').scrollIntoViewIfNeeded()
      await page.locator('.import-modal').screenshot({ path: join(artifacts, `review_${fixture.id}_desktop.png`) })
      await page.close()

      const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
      await openScreenshotTab(mobile)
      const mobileUi = await uploadAndRead(mobile, pngPath)
      await mobile.locator('.ocr-review').scrollIntoViewIfNeeded()
      await mobile.locator('.import-modal').screenshot({ path: join(artifacts, `review_${fixture.id}_mobile.png`) })
      await mobile.close()

      const missing = fixture.expected.filter((name) => !ui.detected.includes(name))
      const extras = ui.detected.filter((name) => !fixture.expected.includes(name) && name !== 'Pick player')
      const forbidden = fixture.forbidden.filter((name) => ui.detected.includes(name))
      fixtureScores.push({
        id: fixture.id,
        recall: `${fixture.expected.length - missing.length}/${fixture.expected.length}`,
        missing,
        extras,
        forbidden,
        mobileDetected: mobileUi.detected,
      })
      assert(missing.length === 0, `${fixture.id} missed ${missing.join(', ')}; got ${ui.detected.join(', ')}`)
      assert(forbidden.length === 0, `${fixture.id} false positives ${forbidden.join(', ')}`)
      assert(extras.length === 0, `${fixture.id} unexpected players ${extras.join(', ')}; got ${ui.detected.join(', ')}`)
      console.log(`[${fixture.id}] UI matched ${ui.detected.join(', ')}`)
    }
  } finally {
    await worker.terminate()
  }

  const realRoster = '/tmp/ocr-verify/espn-real-roster.png'
  const realBench = '/tmp/ocr-verify/espn-real-bench.png'
  if (existsSync(realRoster) && existsSync(realBench)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await openScreenshotTab(page)
    const startersUi = await uploadAndRead(page, realRoster)
    await page.locator('.ocr-review').scrollIntoViewIfNeeded()
    await page.locator('.import-modal').screenshot({ path: join(artifacts, 'real_espn_screenshot_review.png') })
    const expectedStarters = [
      'Fernando Mendoza', "D'Andre Swift", 'Emanuel Wilson', 'Zay Flowers', 'Christian Watson',
      'Brock Bowers', 'Khalil Shakir', 'Sean Tucker', 'Saints D/ST', "Ka'imi Fairbairn",
    ]
    for (const name of expectedStarters) {
      assert(startersUi.starters.includes(name), `Real ESPN starters missed ${name}: ${startersUi.starters.join(', ')}`)
    }
    assert(startersUi.bench.includes('Jalen Coker'), 'J. Coker should be labeled bench')
    assert(!startersUi.starters.includes('Jalen Coker'), 'J. Coker must not be loaded as a starter')
    const starterFalse = startersUi.detected.filter((name) => ![...expectedStarters, 'Jalen Coker'].includes(name))
    assert(starterFalse.length === 0, `Real ESPN starters false positives: ${starterFalse.join(', ')}`)

    await page.getByRole('button', { name: 'Load into Simulator' }).click()
    await page.waitForSelector('.player-name')
    const lineupNames = await page.locator('.player-name').allTextContents()
    assert(lineupNames.includes('Khalil Shakir') && lineupNames.includes('Sean Tucker'), `2-FLEX load dropped a starter: ${lineupNames.join(', ')}`)
    await page.screenshot({ path: join(artifacts, 'real_espn_loaded_lineup.png'), fullPage: true })
    await page.close()

    const benchPage = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await openScreenshotTab(benchPage)
    const benchUi = await uploadAndRead(benchPage, realBench)
    const expectedBench = ['Jalen Coker', 'Nico Collins', 'Sam LaPorta', 'Brock Purdy', 'Bijan Robinson', 'Brenton Strange', 'Vikings D/ST']
    for (const name of expectedBench) {
      assert(benchUi.detected.includes(name), `Real ESPN bench missed ${name}: ${benchUi.detected.join(', ')}`)
    }
    const benchFalse = benchUi.detected.filter((name) => !expectedBench.includes(name))
    assert(benchFalse.length === 0, `Real ESPN bench false positives: ${benchFalse.join(', ')}`)
    await benchPage.locator('.ocr-review').scrollIntoViewIfNeeded()
    await benchPage.locator('.import-modal').screenshot({ path: join(artifacts, 'real_espn_bench_review.png') })

    await benchPage.getByRole('button', { name: '+ Add another screenshot' }).click()
    const addInput = benchPage.locator('input.ocr-file').nth(1)
    await addInput.setInputFiles(realRoster)
    await benchPage.waitForFunction(() => document.querySelectorAll('.ocr-player').length >= 17, { timeout: 180000 })
    const combined = await benchPage.locator('.ocr-player b').allTextContents()
    const unique = new Set(combined)
    assert(unique.size === combined.length, `Combined review has duplicates: ${combined.join(', ')}`)
    assert(combined.filter((name) => name === 'Jalen Coker').length === 1, 'J. Coker should appear once after merge')
    for (const name of [...expectedStarters, ...expectedBench]) {
      assert(combined.includes(name), `Combined review missed ${name}`)
    }
    await benchPage.locator('.ocr-review').scrollIntoViewIfNeeded()
    await benchPage.locator('.import-modal').screenshot({ path: join(artifacts, 'real_espn_combined_review.png') })
    await benchPage.close()
    console.log('real ESPN screenshots passed')
  } else {
    console.log('real ESPN screenshots not present locally; skipped private verification')
  }

  writeFileSync(join(artifacts, 'ocr_fixture_scores.json'), JSON.stringify(fixtureScores, null, 2))
  console.log('\nFixture scores:', fixtureScores)
  console.log('OCR suite passed')
} catch (error) {
  exitCode = 1
  console.error(error)
} finally {
  await Promise.race([
    browser.close().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ])
  if (preview.pid) {
    try {
      process.kill(preview.pid, 'SIGKILL')
    } catch {
      preview.kill()
    }
  }
  await Promise.race([
    server.close().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ])
}
process.exit(exitCode)
