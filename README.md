# ParkKhoj

Which parking app works here? A web app that detects your location and shows the right parking app (PayByPhone, HotSpot, Honk, ParkMobile…) for that spot in Vancouver.

## Stack

Next.js (App Router) with React and TypeScript, CSS Modules, Turf.js for location matching in the browser, Vercel Analytics (page views), hosted on Vercel. No backend in V1.

## Develop

Requires Node 24+.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests (Vitest)
npm run lint
npm run typecheck
npm run build
```
