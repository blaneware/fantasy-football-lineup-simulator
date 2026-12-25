import { createServer } from 'vite'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const espn = await server.ssrLoadModule('/src/lib/espn.ts')
  const ocr = await server.ssrLoadModule('/src/lib/rosterOcr.ts')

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
  console.log('parse checks passed:', names.join(', '))

  const dir = join(tmpdir(), 'ffls-ocr-smoke')
  mkdirSync(dir, { recursive: true })
  const htmlPath = join(dir, 'roster.html')
  const pngPath = join(dir, 'roster.png')
  writeFileSync(
    htmlPath,
    `<!doctype html>
<html>
  <body style="margin:0;background:#0b1220;color:#f4f7ff;font:28px/1.45 Arial,sans-serif;padding:28px">
    <div>STARTERS</div>
    <div>QB Josh Allen BUF</div>
    <div>RB Jahmyr Gibbs DET</div>
    <div>WR Puka Nacua LAR</div>
    <div>TE Trey McBride ARI</div>
    <div>FLEX Bijan Robinson ATL</div>
    <div>K Brandon Aubrey DAL</div>
    <div>DST Chiefs KC</div>
  </body>
</html>`,
  )

  const chrome = spawnSync(
    'google-chrome',
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--user-data-dir=${join(dir, 'chrome-profile')}`,
      `--screenshot=${pngPath}`,
      '--window-size=720,900',
      `file://${htmlPath}`,
    ],
    { encoding: 'utf8', timeout: 20000 },
  )
  if (chrome.status !== 0 || !existsSync(pngPath)) {
    console.log('OCR smoke skipped: Chrome screenshot failed')
    if (chrome.stderr) console.log(chrome.stderr)
  } else {
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('eng')
    try {
      const result = await worker.recognize(readFileSync(pngPath))
      const ocrParsed = ocr.parseOcrRosterText(result.data.text || '')
      const ocrNames = ocrParsed.matched.map((player) => player.name)
      console.log('OCR text:\n', result.data.text)
      console.log('OCR matched:', ocrNames.join(', ') || '(none)')
      assert(ocrNames.includes('Josh Allen'), 'OCR smoke missed Josh Allen')
      assert(ocrNames.length >= 4, `OCR smoke matched too few players: ${ocrNames.join(', ')}`)
      console.log('OCR smoke passed')
    } finally {
      await worker.terminate()
    }
  }
} finally {
  await server.close()
}
