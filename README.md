# NexusChat

NexusChat is a real-time one-to-one messaging web application built with React, TypeScript, Tailwind CSS, Express, MongoDB, and Socket.io.

## Features

- **Authentication & Profiles**: JWT-based registration, login, session restoration, and profile editing (name, avatar URL, bio).
- **User Discovery & Direct Conversations**: Debounced user search by name or email, plus unique direct conversations between pairs of users.
- **Real-Time Messaging & Persistence**: Instant Socket.io message delivery backed by MongoDB persistence, optimistic UI updates, REST fallback, and upward-scroll pagination.
- **Online Presence & Last Seen**: Multi-tab/multi-device socket tracking with live `Online` / `Last seen ...` indicators across headers, sidebars, and search results.
- **Typing Indicators**: Server-authorized, debounced typing indicators (`typing:start`, `typing:stop`, `typing:update`) with automatic stale-state cleanup.
- **Delivery & Read Receipts**: Non-regressing `sent` → `delivered` → `read` message status tracking synchronized across devices.
- **Unread Message Counts**: Per-conversation and total unread counters updated in real time and cleared on read.
- **Security & Production Readiness**: Rate limiting, security HTTP headers, NoSQL key sanitization, strict JWT & room authorization, and environment-driven CORS.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Socket.io Client
- **Backend**: Node.js, Express 5, Mongoose (MongoDB), Socket.io, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`

## Prerequisites

- Node.js 20+ and npm
- MongoDB Atlas cluster or local MongoDB instance

## Local Installation

```powershell
# 1. Install backend dependencies
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\server"
npm install

# 2. Install frontend dependencies
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\client"
npm install
```

## Environment Configuration

### Backend (`server/.env`)
Copy `server/.env.example` to `server/.env` and configure:
- `NODE_ENV`: `development` or `production`
- `PORT`: Server port (default `5000`)
- `MONGO_URI`: MongoDB connection string
- `CLIENT_URL`: Allowed frontend origin(s), comma-separated for multiple origins
- `JWT_SECRET`: Strong random secret (at least 32 characters in production)
- `JWT_EXPIRES_IN`: Token lifetime (e.g. `7d`)

### Frontend (`client/.env`)
Copy `client/.env.example` to `client/.env` and configure:
- `VITE_API_URL`: Backend API and Socket.io URL (e.g. `http://localhost:5000` locally, or your deployed backend URL in production)

## Running Locally

**Terminal 1 – Backend:**
```powershell
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\server"
npm run dev
```

**Terminal 2 – Frontend:**
```powershell
Set-Location "E:\Sapphire IQ\Realtime-Chat-App\client"
npm run dev
```

## API & Socket.io Overview

### REST Endpoints
- `GET /api/health` – API and database health check
- `POST /api/auth/register` / `POST /api/auth/login` / `GET /api/auth/me`
- `GET /api/users/search` / `PUT /api/users/profile`
- `GET /api/conversations` / `POST /api/conversations` / `GET /api/conversations/:id`
- `POST /api/messages` / `GET /api/messages/:conversationId` / `PATCH /api/messages/:conversationId/read`

### Socket.io Events
- **Auth**: JWT verified on handshake (`auth.token` or `Authorization` header)
- **Rooms & Messaging**: `conversation:join`, `conversation:leave`, `message:send`, `message:new`, `message:delivered`, `message:status`, `message:read`, `conversation:updated`
- **Presence & Typing**: `presence:sync`, `presence:update`, `typing:start`, `typing:stop`, `typing:update`

## Deployment Preparation

1. Set `NODE_ENV=production` on the backend, provide a 32+ character `JWT_SECRET`, and set `CLIENT_URL` to your deployed frontend origin(s).
2. Set `VITE_API_URL` on the frontend build environment to your deployed backend URL.
3. Build the frontend with `npm run build` in `client/` and start the backend with `npm start` in `server/`.
