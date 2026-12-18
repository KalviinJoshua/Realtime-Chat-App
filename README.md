# NexusChat – Real-Time Chat Application

NexusChat is a full-stack, real-time one-to-one messaging web application built with **React**, **TypeScript**, **Tailwind CSS**, **Node.js**, **Express**, **MongoDB**, and **Socket.io**. It provides instant message delivery, live presence and typing indicators, delivery/read receipts, unread message counters, and JWT-based authentication.

---

## Table of Contents

- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Application Screenshots](#application-screenshots)
- [Project Folder Structure](#project-folder-structure)
- [Prerequisites](#prerequisites)
- [Installation & Local Setup](#installation--local-setup)
- [Environment Variable Setup](#environment-variable-setup)
- [Running Frontend & Backend](#running-frontend--backend)
- [API Endpoints & Socket.io Events](#api-endpoints--socketio-events)
- [MongoDB Atlas Configuration](#mongodb-atlas-configuration)
- [Deployment Instructions (Render & Vercel)](#deployment-instructions-render--vercel)
- [Production Environment Variables & CORS](#production-environment-variables--cors)
- [Future Improvements](#future-improvements)
- [License](#license)

---

## Key Features

- **JWT Authentication & Session Restoration**: User registration, login, and automatic session restoration (`GET /api/auth/me`) with `bcryptjs` password hashing (12 salt rounds) and protected/public route guards.
- **User Profile Management**: Update display name, bio (up to 160 characters), and HTTP/HTTPS avatar URL (`PATCH /api/users/profile`).
- **User Discovery & Direct Conversations**: Debounced user search by name or email with pagination (`GET /api/users/search`), and unique 1-to-1 conversations enforced via a sorted `participantPairKey` index.
- **Real-Time Messaging & Persistence**: Instant Socket.io message delivery backed by MongoDB persistence, optimistic UI updates (`sending` → `sent`), REST fallback (`POST /api/messages`), and upward-scroll message history pagination.
- **Online Presence & Last Seen**: Multi-tab/multi-device socket tracking (`presenceStore`) that broadcasts `Online` / `Last seen` updates to conversation peers only when the first socket connects or the last socket disconnects.
- **Typing Indicators**: Server-authorized typing events (`typing:start`, `typing:stop`, `typing:update`) with client inactivity debounce (2.5s) and automatic server-side stale-state cleanup (6s timeout).
- **Delivery & Read Receipts**: Non-regressing `sent` → `delivered` → `read` status tracking, including automatic delivery sync for pending messages when a user reconnects.
- **Unread Message Counts**: Per-conversation and total unread counters synchronized in real time and cleared when a conversation is read.
- **Security Hardening**: Custom security HTTP headers, recursive NoSQL key sanitization (stripping keys starting with `$` or containing `.`), IP-based rate limiting, 32 KB JSON body limit, 100 KB Socket.io payload limit, and environment-driven CORS.

---

## Technology Stack

### Frontend (`client/`)
| Technology | Version / Details | Purpose |
| :--- | :--- | :--- |
| **React** | `^19.3.1` | UI library |
| **TypeScript** | `~6.0.3` | Static type checking |
| **Vite** | `^8.4.3` | Dev server & production bundler |
| **Tailwind CSS** | `^4.3.5` (`@tailwindcss/vite`) | Utility-first styling |
| **React Router DOM** | `^7.18.7` | Client-side routing (`/`, `/login`, `/register`) |
| **Socket.io Client** | `^4.8.4` | Real-time WebSocket/polling communication |

### Backend (`server/`)
| Technology | Version / Details | Purpose |
| :--- | :--- | :--- |
| **Node.js** | CommonJS | JavaScript runtime |
| **Express** | `^5.3.0` | REST API framework |
| **MongoDB / Mongoose** | `^9.13.5` | Database & ODM |
| **Socket.io** | `^4.8.4` | Real-time bidirectional event server |
| **JSON Web Token (`jsonwebtoken`)** | `^9.0.3` | Stateless authentication for REST & Socket.io |
| **`bcryptjs`** | `^3.0.3` | Password hashing & verification |
| **`cors`** | `^2.8.6` | Cross-Origin Resource Sharing |
| **`dotenv`** | `^18.0.10` | Environment variable loading |
| **`nodemon`** | `^3.1.14` (dev) | Auto-restart during local development |

---

## Application Screenshots

> **Note:** Screenshots are not currently included in the repository. Replace the placeholders below with actual captures from your local or deployed instance.

| Login & Registration | Chat Dashboard (Desktop) |
| :---: | :---: |
| ![Login Screen Placeholder](https://placehold.co/600x360?text=NexusChat+Login+Screen) | ![Dashboard Placeholder](https://placehold.co/600x360?text=NexusChat+Chat+Dashboard) |

| Real-Time Messaging & Receipts | Profile Edit Modal |
| :---: | :---: |
| ![Messaging Placeholder](https://placehold.co/600x360?text=Real-Time+Messaging+%26+Receipts) | ![Profile Modal Placeholder](https://placehold.co/600x360?text=Profile+Settings+Modal) |

---

## Project Folder Structure

```text
Realtime-Chat-App/
├── .gitignore
├── README.md
├── client/
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── Avatar.tsx
│   │   │   ├── ChatArea.tsx
│   │   │   ├── ChatSidebar.tsx
│   │   │   ├── ConfirmDialog.tsx
│   │   │   ├── ProfileModal.tsx
│   │   │   └── ProtectedRoute.tsx
│   │   ├── context/
│   │   │   ├── AuthContext.tsx
│   │   │   ├── ToastContext.tsx
│   │   │   ├── useAuth.ts
│   │   │   └── useToast.ts
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Login.tsx
│   │   │   └── Register.tsx
│   │   ├── services/
│   │   │   ├── api.ts
│   │   │   ├── auth.ts
│   │   │   ├── conversations.ts
│   │   │   ├── messages.ts
│   │   │   ├── socket.ts
│   │   │   └── users.ts
│   │   ├── utils/
│   │   │   └── formatPresence.ts
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── .env.example
│   ├── .gitignore
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.app.json
│   ├── tsconfig.json
│   ├── tsconfig.node.json
│   └── vite.config.ts
└── server/
    ├── controllers/
    │   ├── authController.js
    │   ├── conversationController.js
    │   ├── messageController.js
    │   └── userController.js
    ├── middleware/
    │   ├── authMiddleware.js
    │   ├── errorMiddleware.js
    │   └── securityMiddleware.js
    ├── models/
    │   ├── Conversation.js
    │   ├── Message.js
    │   └── User.js
    ├── routes/
    │   ├── authRoutes.js
    │   ├── conversationRoutes.js
    │   ├── messageRoutes.js
    │   └── userRoutes.js
    ├── services/
    │   └── messageService.js
    ├── socket/
    │   ├── presenceStore.js
    │   └── socketHandler.js
    ├── utils/
    │   └── formatUser.js
    ├── .env.example
    ├── .gitignore
    ├── package.json
    └── server.js
```

---

## Prerequisites

- **Node.js** (v20 or later recommended) and **npm**
- **MongoDB Atlas** cluster (or a local MongoDB instance)
- **Git** (optional, for cloning/version control)

---

## Installation & Local Setup

All commands below use **Windows PowerShell**.

1. **Navigate to the project root** (or clone your repository first):
   ```powershell
   Set-Location "E:\Sapphire IQ\Realtime-Chat-App"
   ```

2. **Install backend dependencies**:
   ```powershell
   Set-Location "E:\Sapphire IQ\Realtime-Chat-App\server"
   npm install
   ```

3. **Install frontend dependencies**:
   ```powershell
   Set-Location "E:\Sapphire IQ\Realtime-Chat-App\client"
   npm install
   ```

---

## Environment Variable Setup

Never commit `.env` files or real credentials to version control (`.gitignore` already excludes `.env` and `.env.*` while keeping `!.env.example`).

### 1. Backend (`server/.env`)

Create `server/.env` from `server/.env.example`:

```powershell
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\server"
Copy-Item ".env.example" ".env"
```

Configure the variables in `server/.env` (based on `server/.env.example`):

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | No | `development` | `development` or `production` |
| `PORT` | No | `5000` | Port for Express & Socket.io server |
| `MONGO_URI` | **Yes** | — | MongoDB connection string (Atlas SRV or local) |
| `CLIENT_URL` | **Yes** (in prod) | `http://localhost:5173` | Comma-separated list of allowed frontend origins |
| `JWT_SECRET` | **Yes** | — | Secret key for signing JWTs (**must be >= 32 characters in production**) |
| `JWT_EXPIRES_IN` | No | `7d` | Token expiration duration (e.g., `7d`) |

### 2. Frontend (`client/.env`)

Create `client/.env` from `client/.env.example`:

```powershell
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\client"
Copy-Item ".env.example" ".env"
```

Configure `client/.env` (based on `client/.env.example`):

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | No (dev) / **Yes** (prod) | `http://localhost:5000` (dev) | Backend API & Socket.io base URL |

---

## Running Frontend & Backend

Open **two separate Windows PowerShell terminals**:

### Terminal 1 – Start the Backend Server

```powershell
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\server"
npm run dev
```

- Runs `nodemon server.js` on `http://localhost:5000` (or your configured `PORT`).
- For production mode without `nodemon`, run `npm start`.

### Terminal 2 – Start the Frontend Dev Server

```powershell
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\client"
npm run dev
```

- Starts Vite on `http://localhost:5173`.
- Other available frontend scripts in `client/package.json`:
  - `npm run build` – Type-check (`tsc -b`) and build production assets (`vite build`) into `client/dist/`
  - `npm run lint` – Run ESLint (`eslint .`)
  - `npm run preview` – Preview the production build locally (`vite preview`)

---

## API Endpoints & Socket.io Events

### REST API Endpoints

Protected routes require an `Authorization: Bearer <token>` header.  
Rate limits: `/api/*` is limited to **300 requests per 15 minutes** per IP (excluding `/api/health`); `/api/auth/login` and `/api/auth/register` are limited to **25 requests per 15 minutes** per IP.

#### Health & Root
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Returns welcome message, server status, DB connection state, and socket status |
| `GET` | `/api/health` | Public | Health check returning `200` (`status: "ok"`) when DB is connected or `503` (`status: "degraded"`) |

#### Authentication (`/api/auth`)
| Method | Endpoint | Auth | Request Body / Query | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ name, email, password }` | Registers a new user (password min 8 chars, name min 2 chars) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | Authenticates user and returns `{ token, user }` |
| `GET` | `/api/auth/me` | Protected | — | Returns the authenticated user's profile |

#### Users (`/api/users`)
| Method | Endpoint | Auth | Request Body / Query | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/users/search` | Protected | `?q=<keyword>&page=1&limit=20` | Searches users by name or email (max `limit` 50), sorted by online status & name |
| `PATCH` | `/api/users/profile` | Protected | `{ name?, bio?, avatarUrl? }` | Updates authenticated user's profile (name 2–60 chars, bio <= 160 chars, valid http/https URL) |

#### Conversations (`/api/conversations`)
| Method | Endpoint | Auth | Request Body / Query | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/conversations` | Protected | `{ participantId }` or `{ userId }` | Creates or retrieves a unique 1-to-1 conversation with the target user |
| `GET` | `/api/conversations` | Protected | — | Lists user's conversations sorted by latest activity, with per-chat and total unread counts |
| `GET` | `/api/conversations/:id` | Protected | — | Fetches a single conversation by ID (participant-only access) |

#### Messages (`/api/messages`)
| Method | Endpoint | Auth | Request Body / Query | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/messages` | Protected | `{ conversationId, content }` | Sends a message (1–5000 chars) via REST and broadcasts over Socket.io |
| `GET` | `/api/messages/:conversationId` | Protected | `?page=1&limit=30` | Returns paginated message history for a conversation |
| `PATCH` | `/api/messages/:conversationId/read` | Protected | — | Marks all unread messages from the other participant as `read` and emits `message:read` |

---

### Socket.io Events

**Authentication**: Clients must pass a valid JWT during the Socket.io handshake via `socket.auth = { token }` or the `Authorization: Bearer <token>` header.

#### Client → Server Events
| Event | Payload | Acknowledgement | Description |
| :--- | :--- | :--- | :--- |
| `presence:sync` | — | `{ ok, users }` | Requests current online/last-seen snapshot for all conversation peers |
| `conversation:join` | `conversationId` or `{ conversationId }` | `{ ok, conversationId }` | Verifies membership and joins room `conversation:<id>` |
| `conversation:leave` | `conversationId` or `{ conversationId }` | `{ ok }` | Clears active typing state and leaves room `conversation:<id>` |
| `typing:start` | `conversationId` or `{ conversationId }` | `{ ok }` | Starts/refreshes typing indicator (auto-expires after 6s) |
| `typing:stop` | `conversationId` or `{ conversationId }` | `{ ok }` | Immediately clears typing indicator |
| `message:send` | `{ conversationId, content, clientTempId? }` | `{ ok, message, clientTempId }` | Persists message to MongoDB, marks `delivered` if recipient is online, and broadcasts |
| `message:delivered` | `messageId` or `{ messageId }` | `{ ok, updated }` | Marks a message as `delivered` if currently `sent` |
| `message:read` | `conversationId` or `{ conversationId }` | `{ ok, updatedCount, messageIds, readAt }` | Marks unread messages in the conversation as `read` |

#### Server → Client Events
| Event | Payload | Description |
| :--- | :--- | :--- |
| `presence:sync` | `{ users: [{ userId, isOnline, lastSeen }] }` | Sent on connect and in response to `presence:sync` |
| `presence:update` | `{ userId, isOnline, lastSeen }` | Broadcast to peer user rooms (`user:<peerId>`) on online/offline transitions |
| `typing:update` | `{ conversationId, userId, userName, isTyping }` | Broadcast to `conversation:<id>` when typing starts or stops |
| `message:new` | `{ message, clientTempId? }` | Broadcast to `conversation:<id>` when a new message is saved |
| `message:status` | `{ conversationId, messageIds, status, deliveredAt }` | Broadcast when messages transition to `delivered` |
| `message:read` | `{ conversationId, messageIds, status: "read", readAt, readerId }` | Broadcast to conversation and participant rooms when messages are read |
| `conversation:updated` | `{ conversationId, lastMessage, lastMessageAt }` | Sent to each participant's `user:<id>` room to update sidebar previews/order |

---

## MongoDB Atlas Configuration

1. **Create a Cluster**: Sign in to [MongoDB Atlas](https://www.mongodb.com/atlas) and create a free M0 (or paid) cluster.
2. **Create a Database User**: Under **Database Access**, add a user with a username and strong password and grant `Read and write to any database` (or scoped to your `nexuschat` database).
3. **Configure Network Access**:
   - For local development, add your current IP address under **Network Access**.
   - For cloud hosting (e.g., Render), either add your Render service's static outbound IPs (if available) or allow `0.0.0.0/0` (with strong database user credentials).
4. **Copy the Connection String**: Under **Database → Connect → Drivers**, copy the SRV URI and place it in `server/.env` as `MONGO_URI`:
   ```env
   MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/nexuschat?retryWrites=true&w=majority
   ```
   > **Note:** `server/server.js` explicitly sets `dns.setServers(["8.8.8.8", "1.1.1.1"])` to help resolve `mongodb+srv://` DNS SRV records reliably on networks where local DNS resolvers fail.

---

## Deployment Instructions (Render & Vercel)

> **Deployment Status:** No live production URLs are configured in this repository yet. All URLs shown below (such as `https://your-nexuschat-api.onrender.com` and `https://your-nexuschat-app.vercel.app`) are **placeholders**—replace them with your actual deployed URLs.

### 1. Backend Deployment on Render

1. Push your repository to GitHub/GitLab.
2. In the [Render Dashboard](https://dashboard.render.com/), click **New + → Web Service** and connect your repository.
3. Configure the service settings:
   - **Root Directory**: `server`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Add all [Production Backend Environment Variables](#production-backend-environment-variables-render) in Render's **Environment** tab.
5. Deploy and verify `https://your-nexuschat-api.onrender.com/api/health` returns `{"status":"ok", ...}`.

> **Note:** Render's free tier spins down idle services after inactivity, which can cause a cold-start delay on the first request or Socket.io connection.

### 2. Frontend Deployment on Vercel

1. In the [Vercel Dashboard](https://vercel.com/), click **Add New… → Project** and import your repository.
2. Configure the project settings:
   - **Root Directory**: `client`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add `VITE_API_URL` in Vercel's **Environment Variables** tab pointing to your deployed Render backend URL (e.g., `https://your-nexuschat-api.onrender.com` without a trailing slash).
4. Deploy and copy your Vercel domain (e.g., `https://your-nexuschat-app.vercel.app`).
5. Update `CLIENT_URL` on Render to include your Vercel URL so CORS allows requests from the frontend.

> **SPA Routing Note:** This project uses `react-router-dom` (`BrowserRouter`) with routes `/`, `/login`, and `/register`, and currently does not include a `client/vercel.json` rewrite file. If directly refreshing `/login` or `/register` on Vercel returns a `404`, add a `vercel.json` rewrite rule in `client/` to route all paths to `/index.html`.

---

## Production Environment Variables & CORS

### Production Backend Environment Variables (Render)

`server/server.js` enforces strict startup checks when `NODE_ENV=production`:
- `JWT_SECRET` **must be at least 32 characters** (server exits on startup otherwise).
- `CLIENT_URL` **must be set** (server exits on startup otherwise).
- `app.set("trust proxy", 1)` is automatically enabled in production so IP-based rate limiting reads the client IP behind Render's reverse proxy.

| Variable | Example Production Value (Placeholder) |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `PORT` | `5000` (or Render's injected `PORT`) |
| `MONGO_URI` | `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/nexuschat?retryWrites=true&w=majority` |
| `CLIENT_URL` | `https://your-nexuschat-app.vercel.app` (comma-separated if multiple origins) |
| `JWT_SECRET` | `<32+-character-cryptographically-random-secret>` |
| `JWT_EXPIRES_IN` | `7d` |

### Production Frontend Environment Variables (Vercel)

| Variable | Example Production Value (Placeholder) |
| :--- | :--- |
| `VITE_API_URL` | `https://your-nexuschat-api.onrender.com` |

### CORS Configuration

Both Express (`cors`) and Socket.io (`io`) share `corsOriginValidator` in `server/server.js`:
- `CLIENT_URL` is split on commas, trimmed, and checked against incoming browser `Origin` headers.
- `credentials: true` is enabled for both HTTP and Socket.io requests.
- Allowed HTTP headers include `Content-Type` and `Authorization`; Socket.io allows `GET` and `POST`.
- Requests with no `Origin` header (such as `curl` or server-to-server health checks) are permitted.

---

## Future Improvements

- **Automated Test Suite**: Add unit and integration tests for REST controllers, `messageService`, and Socket.io events (`server/package.json` currently has no test suite configured).
- **Vercel SPA Rewrite Config**: Add `client/vercel.json` with a catch-all rewrite to `/index.html` to support direct browser reloads on `/login` and `/register`.
- **Horizontal Scaling**: Replace in-memory `presenceStore`, `activeTypingTimers`, and IP rate-limiter maps with a Redis store and `@socket.io/redis-adapter` for multi-instance deployments.
- **Additional Chat Features**: Group conversations, file/image uploads, message editing/deletion, and web push notifications.

---

## License

**No root license file (`LICENSE`) is currently configured in this repository.**

- `server/package.json` declares `"license": "ISC"`.
- `client/package.json` is marked `"private": true` with no license specified.

If you plan to open-source or distribute NexusChat, add an appropriate `LICENSE` file at the project root.
