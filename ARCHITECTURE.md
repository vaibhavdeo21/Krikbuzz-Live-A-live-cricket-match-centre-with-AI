# Krikbuzz Live — Architecture

## 1. System Architecture Diagram

```text
+-----------------------------------------------------------------------+
|                        React + Vite Client                            |
|  MatchCentre · Scoreboard · Predictions · FanChat · AskAI · Admin     |
|  (TanStack Query + Zustand + Socket.IO Client w/ SequenceTracker)     |
+---------------------+-------------------------------+-----------------+
                      | REST (JWT + Zod)              | WebSocket /ws
                      v                               v (?matchId&since)
+-----------------------------------------------------------------------+
|                      Express + Socket.IO Server                       |
|  Auth/RBAC · Match Engine · Predictions · Chat/Moderation · AI Ground |
+---------+---------------------------------------+---------------------+
          | Prisma ORM                            | ioredis Pub/Sub
          v                                       v (InMemoryBus fallback)
+-------------------+                   +-------------------------------+
|  PostgreSQL 16    |                   |  Redis 7 Pub/Sub              |
|  Users, Matches,  |                   |  Multi-instance ball/chat/    |
|  Innings, Balls,  |                   |  leaderboard/commentary bus   |
|  Predictions,Chat |                   +-------------------------------+
+-------------------+
```

## 2. Monorepo Structure

```text
krikbuzz-live/
├── client/          # React 19 + Vite + TypeScript + Tailwind CSS frontend
├── server/          # Express + Socket.IO + Prisma + AI services backend
├── shared/          # Shared Zod schemas and TypeScript contracts (@krikbuzz/shared)
├── prisma/          # Prisma schema and development seed script
├── docker-compose.yml
├── .env.example
├── package.json     # npm workspaces root
├── README.md
└── ARCHITECTURE.md
```

## 3. Cricket Score Engine & Simulator

- **Derived Scorecards (`server/src/engine/scorecard.ts`):** Totals, wickets, legal balls, overs (`0.1`..`0.5`..`1.0`), CRR/RRR, batting rows, and bowling rows are derived deterministically from persisted `Ball` rows ordered by `seq`.
- **Sequence & Concurrency Safety:** `recordDelivery` runs inside `prisma.$transaction`, enforces `@@unique([matchId, seq])`, and handles innings 1 → innings 2 transitions and match completion atomically.
- **Autonomous Simulator (`server/src/services/simulator.service.ts`):** Ticks every 2.5s for match `demo`, prevents overlapping ticks, and resets `demo` after match completion for continuous operation.

## 4. WebSocket & Race-Free Reconnection

- **Replay/Live Handoff (`server/src/realtime/replayBuffer.ts`):** On `/ws?matchId=...&since=...`, the server registers a `SocketSessionBuffer` in the room *before* querying `getMatchBallsSince`. Live balls arriving during the DB query are buffered, missed DB balls are emitted ascending, buffered live balls strictly `> lastSentSeq` are drained, and duplicates are discarded.
- **Multi-Instance Scaling (`server/src/realtime/pubsub.ts`):** `RedisPubSubBus` (`ioredis`) distributes `ball`, `ball_commentary`, `chat_message`, `leaderboard_update`, and `match_reset` events across backend instances, falling back to `InMemoryBus` when Redis is unavailable.

## 5. Predictions & Moderated Fan Chat

- **Predictions:** `submitPrediction` checks `legalBallsCount > (over - 1) * 6` inside `prisma.$transaction` and enforces `@@unique([matchId, userId, inningsNumber, overNumber])`. `settleOverPredictions` uses `updateMany(..., { where: { status: 'pending' } })` to prevent duplicate scoring (10 pts exact, 3 pts adjacent, 0 pts miss).
- **Fan Chat:** `chatRateLimiter` enforces 5 messages per 10 seconds per user (`429`). `moderateMessage` runs deterministic abuse/spam checks plus optional Gemini moderation, returning `422` on rejection.

## 6. AI Pipelines & Grounding

- **Async Ball Commentary (`commentary.service.ts`):** Triggered via `setImmediate` after `broadcastBall` so AI latency never blocks live delivery. Updates `Ball.commentary` where `null` and emits `ball_commentary`.
- **Grounded Ask the Match (`askMatch.service.ts`):** Classifies intent, calculates all numerical stats in backend TypeScript from PostgreSQL deliveries, optionally polishes with Gemini using fact-only prompts, and refuses unanswerable queries with `"I don't have enough match data to answer that accurately."`.

## 7. Security, Scaling Limitations & Trade-offs

- **Security:** `bcrypt` (12 rounds), JWT bearer auth, server-side `requireRole('admin')`, Zod validation, Helmet headers, CORS origin restriction, and parameterized Prisma queries.
- **Trade-offs:** Sliding-window chat rate limiting is in-memory per instance (suitable for single/sticky instances; for multi-instance strict global rate limits, move the window counter to Redis `INCR`/`EXPIRE`).
