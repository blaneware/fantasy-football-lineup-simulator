import { createServer } from 'vite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function memoryStorage() {
  const store = new Map()
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null
    },
    setItem(key, value) {
      store.set(key, String(value))
    },
    removeItem(key) {
      store.delete(key)
    },
  }
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

const originalStorage = globalThis.localStorage
const originalFetch = globalThis.fetch

try {
  globalThis.localStorage = memoryStorage()
  const waitlist = await server.ssrLoadModule('/src/lib/proWaitlist.ts')
  const scoring = await server.ssrLoadModule('/src/lib/scoring.ts')
  const monetization = await server.ssrLoadModule('/src/config/monetization.ts')

  assert(waitlist.isValidWaitlistEmail('manager@example.com'), 'Valid email should pass')
  assert(!waitlist.isValidWaitlistEmail('not-an-email'), 'Invalid email should fail')
  assert(waitlist.validateWaitlistInput({ email: 'bad', scoring: 'PPR' }) === 'Enter a valid email.', 'Email error copy')
  assert(waitlist.validateWaitlistInput({ email: 'manager@example.com', scoring: 'PPR' }) == null, 'PPR waitlist should validate')
  assert(waitlist.validateWaitlistInput({ email: 'manager@example.com', scoring: 'Half' }) == null, 'Half waitlist should validate')
  assert(waitlist.validateWaitlistInput({ email: 'manager@example.com', scoring: 'Std' }) == null, 'Std waitlist should validate')
  assert(waitlist.validateWaitlistInput({ email: 'manager@example.com', scoring: 'TE+' }) == null, 'TE+ waitlist should validate')
  assert(
    waitlist.validateWaitlistInput({ email: 'manager@example.com', scoring: 'custom' }) === 'Pick a scoring format.',
    'Unknown scoring should fail',
  )
  assert(waitlist.isValidSleeperUsername(''), 'Empty Sleeper username is optional')
  assert(waitlist.isValidSleeperUsername('@ffballers'), 'Leading @ should be allowed before normalize')
  assert(!waitlist.isValidSleeperUsername('bad name'), 'Spaces should fail Sleeper username check')
  assert(waitlist.normalizeSleeperUsername(' @ffballers ') === 'ffballers', 'Sleeper username should trim and drop @')

  const ppr = scoring.presetSettings('ppr')
  const half = scoring.presetSettings('half')
  const standard = scoring.presetSettings('standard')
  assert(waitlist.scoringFormatFromSettings(ppr) === 'PPR', 'PPR preset maps to PPR')
  assert(waitlist.scoringFormatFromSettings(half) === 'Half', 'Half preset maps to Half')
  assert(waitlist.scoringFormatFromSettings(standard) === 'Std', 'Standard preset maps to Std')
  assert(waitlist.scoringFormatFromSettings({ ...ppr, tePremium: true }) === 'TE+', 'TE+ toggle maps to TE+')

  const formCopy = waitlist.waitlistConfirmationCopy('google-form')
  const localCopy = waitlist.waitlistConfirmationCopy('local-preview')
  assert(formCopy.body.includes('existing form'), 'Form confirmation should name the existing form')
  assert(formCopy.body.includes('does not send a confirmation email'), 'Form confirmation must not claim an email was sent')
  assert(localCopy.body.includes('Preview mode'), 'Local confirmation should say preview mode')
  assert(localCopy.body.includes('nothing was emailed'), 'Local confirmation must not claim a server send')
  assert(formCopy.body.includes('saved on this device'), 'Form confirmation should mention on-device save')
  assert(localCopy.body.includes('stored locally'), 'Local confirmation should mention local storage')

  waitlist.saveSleeperUsername('ffballers')
  assert(waitlist.loadSavedSleeperUsername() === 'ffballers', 'Saved Sleeper username should reload')

  let posted = 0
  globalThis.fetch = async () => {
    posted += 1
    return { ok: true }
  }

  const saved = await waitlist.submitProWaitlist({
    email: 'manager@example.com',
    scoring: 'PPR',
    sleeperUsername: '@ffballers',
  })
  assert(saved.email === 'manager@example.com', 'Saved waitlist email')
  assert(saved.scoring === 'PPR', 'Saved waitlist scoring')
  assert(saved.sleeperUsername === 'ffballers', 'Saved waitlist Sleeper username')
  if (monetization.monetization.googleForm.formResponseUrl.trim()) {
    assert(saved.delivery === 'google-form', 'Configured form should mark google-form delivery')
    assert(posted === 1, 'Configured form should POST once')
  } else {
    assert(saved.delivery === 'local-preview', 'Empty form URL should stay local preview')
    assert(posted === 0, 'Empty form URL should not POST')
  }

  const reloaded = waitlist.loadProWaitlist()
  assert(reloaded?.email === 'manager@example.com', 'Waitlist should persist on this device')

  const again = await waitlist.submitProWaitlist({
    email: 'manager@example.com',
    scoring: 'PPR',
    sleeperUsername: 'ffballers',
  })
  assert(again.savedAt === saved.savedAt, 'Identical google-form signup should not rewrite savedAt')
  if (saved.delivery === 'google-form') {
    assert(posted === 1, 'Identical waitlist signup should not POST twice')
  }

  globalThis.fetch = async () => {
    throw new Error('network down')
  }
  const fallback = await waitlist.submitProWaitlist({
    email: 'other@example.com',
    scoring: 'Half',
    sleeperUsername: '',
  })
  assert(fallback.delivery === 'local-preview', 'Failed form POST should fall back to local preview')
  assert(waitlist.loadProWaitlist()?.email === 'other@example.com', 'Failed POST should still save locally')

  console.log('pro waitlist checks passed')
} finally {
  globalThis.localStorage = originalStorage
  globalThis.fetch = originalFetch
  await server.close()
}
