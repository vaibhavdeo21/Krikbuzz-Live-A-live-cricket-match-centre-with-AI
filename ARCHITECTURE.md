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
