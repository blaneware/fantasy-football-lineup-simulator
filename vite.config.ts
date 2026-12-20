import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { leagueApiPlugin } from './server/leagueApi.ts'

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [react(), leagueApiPlugin()],
})
