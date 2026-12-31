import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

async function ensureFreshShell() {
  try {
    const response = await fetch(`/?fresh=${Date.now()}`, { cache: 'no-store' })
    if (!response.ok) return
    const html = await response.text()
    const next = html.match(/\/assets\/index-[^"' ]+\.js/)
    const current = document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src')
    if (next && current && !current.includes(next[0].replace('/assets/', ''))) {
      window.location.reload()
    }
  } catch {
    // Offline or blocked refresh checks should not stop the simulator.
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // The app still works without a service worker.
    })
  })
}

void ensureFreshShell()
window.addEventListener('pageshow', () => {
  void ensureFreshShell()
})
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void ensureFreshShell()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
