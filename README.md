# Hospital Management System

A full-stack hospital management application built with the MERN stack —
appointments, patient records, prescriptions, lab reports, billing, pharmacy
inventory and bed management, with separate role-based dashboards for
**admins, doctors, receptionists and patients**.

> Built in the open, one genuine increment per day for 60 days
> (22 Dec 2026 – 19 Feb 2027). See the roadmap below; features are checked
> off only when shipped and tested.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite), React Router |
| Backend | Node.js, Express |
| Database | MongoDB (Mongoose) |
| Auth | JWT + bcrypt, role-based access control |
| Security | Helmet headers, rate limiting, restricted CORS, centralised errors |
| Deployment | Vercel (client) · Render (API) · MongoDB Atlas |

## Architecture

```
hospital-management-system/
├── client/                  React frontend (Vite)
│   └── src/
│       ├── pages/           Route screens by role
│       ├── components/      Shared UI components
│       ├── hooks/           Shared React hooks (auth, data)
│       ├── services/        API layer (single fetch wrapper)
│       └── routes/          Route map
└── server/                  Express API
    ├── config/              Environment + database
    ├── routes/              Route definitions (mounted under /api)
    ├── controllers/         HTTP layer (req/res)
    ├── services/            Business logic
    ├── models/              Mongoose models
    ├── middleware/          Auth, roles, errors, rate limiting
    ├── utils/               Helpers (errors, tokens, money)
    └── tests/               Node test runner suites
```

## Local setup

Prerequisites: Node.js 20+, MongoDB running locally (or an Atlas URI).

```bash
# Backend
cd server
cp .env.example .env        # fill MONGO_URI + a real JWT_SECRET (32+ chars)
npm install
npm run dev                 # http://localhost:5000/api/health
                            # boot fails fast with a clear message if the
                            # env is incomplete or MongoDB is unreachable
                            # (connection is retried with backoff first)

# Frontend (new terminal)
cd client
cp .env.example .env.local  # VITE_API_URL=http://localhost:5000
npm install
npm run dev                 # http://localhost:5173
```

Run backend tests:

```bash
cd server && npm test
```

## Roadmap (60 days)

- [ ] **Phase 1 — Foundation, auth & roles** (Days 1–7): scaffold ✅, DB connection + env validation ✅, user model + roles + bcrypt hashing ✅, register endpoint ✅, login/JWT (httpOnly cookie + bearer) ✅, role guards, auth screens
- [ ] **Phase 2 — Patients, doctors & departments** (Days 8–14)
- [ ] **Phase 3 — Appointments & scheduling** (Days 15–21): slots, booking, OPD queue
- [ ] **Phase 4 — Medical records & prescriptions** (Days 22–28)
- [ ] **Phase 5 — Billing, pharmacy & beds** (Days 29–35)
- [ ] **Phase 6 — Analytics & dashboards** (Days 36–42)
- [ ] **Phase 7 — Hardening & tests** (Days 43–49)
- [ ] **Phase 8 — Deployment & polish** (Days 50–56)
- [ ] **Phase 9 — Final polish & handover** (Days 57–60)

## API

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | Public | Liveness probe (includes database connection state) |
| POST | `/api/auth/register` | Public | Register a patient account (validated; 409 on duplicate email; staff roles cannot self-register) |
| POST | `/api/auth/login` | Public | Log in; returns a JWT (also set as an httpOnly cookie) for `Authorization: Bearer` use; generic 401 on bad credentials |

More endpoints land phase by phase; this table grows with them.

## License

MIT
