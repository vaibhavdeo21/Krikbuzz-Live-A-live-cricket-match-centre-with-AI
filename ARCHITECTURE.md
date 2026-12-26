# Krikbuzz Live — Architecture

## 1. Monorepo Structure

```text
krikbuzz-live/
├── client/          # React + Vite + TypeScript + Tailwind CSS frontend
├── server/          # Express + TypeScript + Prisma + Socket.IO backend
├── shared/          # Shared Zod schemas and TypeScript contracts
├── prisma/          # Prisma schema and database seed script
├── docker-compose.yml
├── .env.example
├── package.json     # npm workspaces root
├── README.md
└── ARCHITECTURE.md
```

## 2. Phase 1 Architecture Overview

```text
+-------------------+       HTTPS / REST        +------------------------+
|  React Client     |  <--------------------->  |  Express API Server    |
|  (Vite + Zustand) |   Bearer JWT + Zod JSON   |  (Helmet, CORS, RBAC)  |
+-------------------+                           +-----------+------------+
                                                            |
                                                      Prisma ORM
                                                            |
                                                +-----------v------------+
                                                |  PostgreSQL 16         |
                                                |  (users table)         |
                                                +------------------------+
```

## 3. Shared Contracts (`@krikbuzz/shared`)

Validation schemas (`signupSchema`, `loginSchema`) and TypeScript types (`AuthUser`, `AuthResponse`, `UserRole`, `ApiErrorResponse`) live in `shared/src/auth.ts` so both frontend forms and backend request middleware validate against the exact same rules.

## 4. Authentication & Authorization

- **Password Hashing:** `bcrypt` with 12 salt rounds (`server/src/services/auth.service.ts`).
- **Token Issuance:** Signed JWT (`jsonwebtoken`) containing `sub`, `email`, `role`, and `name`.
- **Middleware:**
  - `authenticate`: Extracts and verifies `Authorization: Bearer <token>`, attaches `req.user`.
  - `requireRole(...roles)`: Enforces server-side role checks (`fan` vs `admin`), returning HTTP `403` when unauthorized.
- **Client State:** Zustand store (`client/src/store/auth.store.ts`) persists the token and re-hydrates/verifies the user via `GET /api/auth/me` on app boot.

## 5. Cricket Score Engine & Ball Simulator (Phase 2)

- **Derived Scorecards:** `deriveInningsScorecard` (`server/src/engine/scorecard.ts`) computes totals, wickets, legal balls, overs (`0.1`..`0.5`..`1.0`), run rates, batting rows, and bowling rows deterministically from stored `Ball` records ordered by `seq`.
- **Sequence & Concurrency Safety:** `recordDelivery` (`server/src/services/match.service.ts`) executes inside `prisma.$transaction`, enforces `@@unique([matchId, seq])`, and transitions innings/match status atomically.
- **Autonomous Simulator:** `server/src/services/simulator.service.ts` ticks every 2.5 seconds for match `demo`, prevents overlapping ticks, and resets `demo` after match completion for continuous operation.

## 6. Realtime WebSockets & Reconnection (Phase 3)

- **Endpoint & Rooms:** Socket.IO listens on `/ws`, authenticates optional JWT tokens on handshake, and joins clients to `match:<matchId>`.
- **Race-Free Replay/Live Handoff:** On connect with `since`, the server registers a `SocketSessionBuffer` in the room map *before* querying `getMatchBallsSince(matchId, since)`. Any live balls arriving during the DB query are buffered in memory, then missed DB balls are emitted in ascending `seq` order, followed by buffered live balls strictly greater than the last emitted `seq`.
- **Multi-Instance Scaling:** `RealtimeServer` publishes `{ type: 'ball', seq, matchId, ball }` over `RedisPubSubBus` (`ioredis`) so multiple backend instances broadcast seamlessly to their local rooms (falling back to `InMemoryBus` if Redis is unavailable).
- **Client Recovery:** `useMatchSocket` tracks `lastProcessedSeq` via `SequenceTracker`, reconnects with exponential backoff (`1s` → `16s`), and sends the latest `since` on every `reconnect_attempt`.

## 7. Predictions, Leaderboard & Moderated Fan Chat (Phase 4)

- **Prediction Locking & Settlement:** `submitPrediction` checks `legalBallsCount > (over - 1) * 6` inside `prisma.$transaction` and relies on `@@unique([matchId, userId, inningsNumber, overNumber])`. `settleOverPredictions` runs atomically on over/innings completion using `updateMany(..., { where: { status: 'pending' } })` to prevent duplicate scoring.
- **Moderation & Rate Limiting:** `chatRateLimiter` enforces 5 messages per 10 seconds per user (`429`). `moderateMessage` runs deterministic abuse/spam pattern checks first, then optional Gemini classification (`GEMINI_API_KEY`), returning `422 Unprocessable Entity` on rejection.
