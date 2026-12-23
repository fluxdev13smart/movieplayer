# Project decisions
- Keep this app on the existing React/Vite stack; buffering uses the native media element so it reports real browser-loaded ranges without downloading entire files into memory.
- Run frontend logic tests with Vitest and jsdom using vitest.config.ts; mock remote services so tests never write live data.
