# NexusChat – Real-Time Chat Application

NexusChat is a full-stack, one-to-one real-time messaging web application built with React, TypeScript, Tailwind CSS, Node.js, Express, MongoDB, and Socket.io. It supports instant message delivery, live online presence, typing indicators, delivery/read receipts, unread message counters, and JWT-based authentication.

---

## Live Demo & Deployment Links

| Resource | URL |
| :--- | :--- |
| **Live Frontend (Vercel)** | https://realtime-chat-app-beta-ten.vercel.app/ |
| **Backend API (Render)** | https://nexuschat-api-r48z.onrender.com |
| **API Health Check** | https://nexuschat-api-r48z.onrender.com/api/health |
| **GitHub Repository** | https://github.com/KalviinJoshua/Realtime-Chat-App |

---

## Features

### Client Features (React + TypeScript)
- **Authentication & Route Guards:** Registration (`/register`), login (`/login`), and automatic session restoration (`GET /api/auth/me`) with protected/public route wrappers.
- **Profile Management:** Modal to update display name, bio (up to 160 characters), and HTTP/HTTPS avatar URL.
- **User Discovery:** Debounced user search by name or email with pagination.
- **1-to-1 Chat Dashboard:** Conversation sidebar sorted by latest activity with unread badges, optimistic message sending (`sending` → `sent`), and upward-scroll message history pagination.
- **Live Indicators:** Real-time `Online` / `Last seen` status, typing indicators (2.5s client inactivity debounce), and `sent` → `delivered` → `read` message receipts.

### Backend & Real-Time Engine (Express + Socket.io + MongoDB)
- **JWT Authentication:** Stateless Bearer token authentication for REST routes and Socket.io handshakes, with `bcryptjs` password hashing (12 salt rounds).
- **Unique Direct Conversations:** Enforces unique 1-to-1 conversations via a sorted `participantPairKey` index in MongoDB.
- **Presence & Typing State:** Multi-tab/multi-device socket tracking (`presenceStore`) that broadcasts presence updates only on first-connect/last-disconnect, plus server-side typing timers (6s auto-expiry).
- **Delivery & Read Sync:** Automatically marks pending messages as `delivered` when a recipient reconnects and syncs `read` receipts across rooms.
- **Security Hardening:** Custom security headers, recursive NoSQL key sanitization (`$` and `.` stripping), IP-based rate limiting, payload size limits (32 KB JSON, 100 KB Socket.io), and environment-driven CORS.

---

## Technology Stack

| Layer | Technologies & Versions | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React (`^19.3.1`), TypeScript (`~6.0.3`), Vite (`^8.4.3`), Tailwind CSS (`^4.3.5`), React Router DOM (`^7.18.7`), Socket.io Client (`^4.8.4`) | UI rendering, routing, styling, and real-time client state |
| **Backend** | Node.js (CommonJS), Express (`^5.3.0`), Socket.io (`^4.8.4`), `jsonwebtoken` (`^9.0.3`), `bcryptjs` (`^3.0.3`), `cors` (`^2.8.6`), `dotenv` (`^18.0.10`) | REST API, WebSocket server, authentication, and security middleware |
| **Database** | MongoDB, Mongoose (`^9.13.5`) | Document persistence for users, conversations, and messages |
| **Tooling** | ESLint (`^10.17.0`), `nodemon` (`^3.1.14`) | Linting and local backend hot-reload |

---

## System Architecture

```text
+---------------------------+        HTTPS (REST API)         +----------------------------+
|  React + TypeScript SPA   | <-----------------------------> |  Express 5 + Socket.io     |
|  (Vite / Tailwind CSS)    |                                 |  Server (Node.js)          |
|  - Auth & Chat Context    |        WSS (Socket.io)          |  - JWT & Security Middleware|
|  - Socket.io Client       | <-----------------------------> |  - presenceStore & Timers  |
+---------------------------+                                 +----------------------------+
                                                                            |
                                                                            | Mongoose ODM
                                                                            v
                                                              +----------------------------+
                                                              |       MongoDB Atlas        |
                                                              |  (Users, Conversations,    |
                                                              |   Messages)                |
                                                              +----------------------------+
```

The React frontend communicates with the Express backend over REST for authentication, profile updates, user search, and paginated history, while maintaining a persistent Socket.io connection for real-time messaging, presence, typing, and receipt events.

---

## Project Structure

```text
Realtime-Chat-App/
├── docs/
│   └── screenshots/          # Application screenshots
├── client/                   # React + TypeScript + Vite frontend
│   ├── src/
│   │   ├── components/       # UI components (ChatSidebar, ChatArea, ProfileModal, etc.)
│   │   ├── context/          # AuthContext and ToastContext
│   │   ├── pages/            # Login, Register, Dashboard
│   │   ├── services/         # Axios/fetch API and Socket.io client wrappers
│   │   └── utils/            # Presence formatting helpers
│   ├── .env.example
│   └── package.json
├── server/                   # Node.js + Express + Socket.io backend
│   ├── controllers/          # Auth, user, conversation, and message handlers
│   ├── middleware/           # JWT auth, error handling, rate limit & sanitization
│   ├── models/               # Mongoose schemas (User, Conversation, Message)
│   ├── routes/               # Express route definitions
│   ├── services/             # Shared message persistence/broadcast logic
│   ├── socket/               # Socket.io event handlers and presenceStore
│   ├── utils/                # User response formatter
│   ├── .env.example
│   ├── package.json
│   └── server.js
└── README.md
```

---

## API Reference

Protected REST endpoints require an `Authorization: Bearer <token>` header.  
Rate limits: `/api/*` allows **300 requests / 15 min** per IP (excluding `/api/health`); `/api/auth/login` and `/api/auth/register` allow **25 requests / 15 min** per IP.

### REST Endpoints

| Method | Endpoint | Authentication | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Returns server, database, and socket status |
| `GET` | `/api/health` | Public | Health check (`200` when DB connected, `503` when degraded) |
| `POST` | `/api/auth/register` | Public | Register a new user (`name`, `email`, `password`) |
| `POST` | `/api/auth/login` | Public | Authenticate user and return `{ token, user }` |
| `GET` | `/api/auth/me` | Protected | Return the authenticated user's profile |
| `GET` | `/api/users/search` | Protected | Search users by name/email (`?q=&page=1&limit=20`, max `50`) |
| `PATCH` | `/api/users/profile` | Protected | Update `name`, `bio`, or `avatarUrl` |
| `POST` | `/api/conversations` | Protected | Create or retrieve a 1-to-1 conversation (`{ participantId }` or `{ userId }`) |
| `GET` | `/api/conversations` | Protected | List user conversations sorted by latest activity with unread counts |
| `GET` | `/api/conversations/:id` | Protected | Fetch a single conversation (participant-only) |
| `POST` | `/api/messages` | Protected | Send a message via REST and broadcast via Socket.io |
| `GET` | `/api/messages/:conversationId` | Protected | Get paginated message history (`?page=1&limit=30`) |
| `PATCH` | `/api/messages/:conversationId/read` | Protected | Mark unread messages as `read` and emit `message:read` |

### Socket.io Events

Clients authenticate during the handshake via `socket.auth = { token }` or `Authorization: Bearer <token>`.

| Direction | Event | Payload / Purpose |
| :--- | :--- | :--- |
| Client → Server | `presence:sync` | Request online/last-seen snapshot for conversation peers |
| Client → Server | `conversation:join` / `conversation:leave` | Join or leave `conversation:<id>` room |
| Client → Server | `typing:start` / `typing:stop` | Broadcast typing state (6s server-side auto-expiry) |
| Client → Server | `message:send` | Persist message (`{ conversationId, content, clientTempId? }`) and broadcast |
| Client → Server | `message:delivered` / `message:read` | Update message delivery or read status |
| Server → Client | `presence:sync` / `presence:update` | Initial presence snapshot and online/offline transitions |
| Server → Client | `typing:update` | Typing indicator update for `conversation:<id>` |
| Server → Client | `message:new` | New persisted message broadcast |
| Server → Client | `message:status` / `message:read` | Delivery and read receipt updates |
| Server → Client | `conversation:updated` | Sidebar preview and ordering update sent to `user:<id>` |

---

## Getting Started / Local Development

### Prerequisites
- **Node.js** v20+ and **npm**
- **MongoDB** (local instance or MongoDB Atlas cluster)

### 1. Clone and Install Dependencies

```powershell
git clone https://github.com/KalviinJoshua/Realtime-Chat-App.git
Set-Location "Realtime-Chat-App"

# Backend dependencies
Set-Location "server"
npm install

# Frontend dependencies
Set-Location "..\client"
npm install
```

### 2. Configure Environment Files

```powershell
# Backend
Copy-Item "server\.env.example" "server\.env"

# Frontend
Copy-Item "client\.env.example" "client\.env"
```

Fill in `server/.env` and `client/.env` using the variables documented below.

### 3. Run the Application

Open two terminals:

**Terminal 1 – Backend (`http://localhost:5000`):**
```powershell
Set-Location "server"
npm run dev
```

**Terminal 2 – Frontend (`http://localhost:5173`):**
```powershell
Set-Location "client"
npm run dev
```

**Other Available Scripts:**
- `server`: `npm start` (runs `node server.js`)
- `client`: `npm run build` (`tsc -b && vite build`), `npm run lint` (`eslint .`), `npm run preview` (`vite preview`)

---

## Environment Variables

### Backend (`server/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | No | `development` | `development` or `production` |
| `PORT` | No | `5000` | Express & Socket.io server port |
| `MONGO_URI` | **Yes** | — | MongoDB connection string (Atlas SRV or local) |
| `CLIENT_URL` | **Yes** (prod) | `http://localhost:5173` | Comma-separated allowed frontend origins for CORS |
| `JWT_SECRET` | **Yes** | — | Secret key for signing JWTs (**must be ≥ 32 chars in production**) |
| `JWT_EXPIRES_IN` | No | `7d` | JWT expiration duration |

### Frontend (`client/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | No (dev) / **Yes** (prod) | `http://localhost:5000` | Backend API & Socket.io base URL |

> **Security Note:** All `VITE_`-prefixed variables are embedded into the static frontend bundle at build time and are publicly visible in the browser. Never store secrets or credentials in `client/.env`.

---

## Deployment

1. **MongoDB Atlas:** Create a cluster, add a database user, allow network access (e.g., `0.0.0.0/0` for Render with strong credentials), and copy the SRV URI to `MONGO_URI`. (`server/server.js` configures `dns.setServers(["8.8.8.8", "1.1.1.1"])` for reliable SRV resolution.)
2. **Backend (Render):** Create a Web Service with Root Directory `server`, Build Command `npm install`, and Start Command `npm start`. Set all production environment variables (`NODE_ENV=production` enforces `JWT_SECRET >= 32` chars, requires `CLIENT_URL`, and enables `trust proxy`).
3. **Frontend (Vercel):** Import the repository with Root Directory `client`, Framework Preset `Vite`, Build Command `npm run build`, and Output Directory `dist`. Set `VITE_API_URL` to the Render backend URL, then add the Vercel domain to `CLIENT_URL` on Render.

---

## Application Screenshots

| Feature | Screenshot |
| :--- | :--- |
| Login & Registration | ![Login & Registration](docs/screenshots/login-registration.png) |
| Chat Dashboard | ![Chat Dashboard](docs/screenshots/chat-dashboard.png) |
| Real-Time Messaging | ![Real-Time Messaging](docs/screenshots/realtime-messaging.png) |
| Profile Settings | ![Profile Settings](docs/screenshots/profile-edit-modal.png) |

---

## Testing

- **Automated Tests:** No automated unit or integration test suite is currently configured (`server/package.json` uses the default placeholder test script).
- **Static Checks:** The frontend supports TypeScript type-checking/build verification (`npm run build`) and ESLint (`npm run lint`) in `client/`.
- **Manual Testing:** Core user flows—registration, login, session persistence, user search, profile updates, real-time messaging, online presence, typing indicators, and delivery/read receipts—were verified manually across browser sessions during development.

---

## Known Limitations

- **No Automated Test Suite:** REST controllers, `messageService`, and Socket.io handlers do not yet have automated tests.
- **Single-Instance State:** `presenceStore`, active typing timers, and IP rate-limit maps are stored in memory and are not shared across horizontally scaled server instances without a Redis adapter.
- **Vercel SPA Routing:** No `client/vercel.json` rewrite file is included; refreshing `/login` or `/register` directly on Vercel may return a `404` unless a catch-all rewrite to `/index.html` is added.
- **Messaging Scope:** Supports 1-to-1 text conversations only (no group chats, file/image uploads, or message editing/deletion).
- **Render Cold Starts:** Free-tier Render instances spin down after inactivity, causing an initial delay on the first request or socket connection.

---

## Developer Information

- **Developer:** Kalviin Joshua
- **GitHub:** [https://github.com/KalviinJoshua](https://github.com/KalviinJoshua)
- **Repository:** [https://github.com/KalviinJoshua/Realtime-Chat-App](https://github.com/KalviinJoshua/Realtime-Chat-App)
