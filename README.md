# Nest Socket Chat

A real-time, room-based chat application built with **NestJS**, **Socket.IO**, and **MongoDB**, served as a single full-stack service with a responsive dynamic UI.

**Live Demo:** https://nest-socket-demo.onrender.com/

---

## Features

- **Room-based messaging** with quick-join chips (`#general`, `#backend`, `#random`) or custom room names
- **Live presence tracking** showing the online user count and active member list per room
- **Typing indicators** with debounced `typing` / `stopTyping` Socket.IO events
- **Timestamps** persisted in MongoDB via Mongoose (`timestamps: true`) and displayed in local time
- **System notifications** for users joining and leaving rooms
- **Connection status indicator** (`Connecting...` / `Connected` / `Disconnected`) and toast error alerts
- **Single-service deployment** — NestJS serves both the WebSocket gateway and static frontend from `public/` on the same origin (zero CORS friction)

---

## Architecture

```text
Browser (public/index.html, style.css, app.js)
   │
   │  HTTPS / WSS (same origin)
   ▼
NestJS Server (Render)
   ├── ServeStaticModule  →  Serves public/ UI & /socket.io/socket.io.js
   └── ChatGateway        →  Socket.IO WebSocket Gateway (shared HTTP port)
           │
           ▼
      ChatService
           │
           ▼
     MongoDB Atlas        →  Persists users & messages with createdAt timestamps
```

---

## Socket.IO Event Contract

### Client → Server

| Event | Payload | Description |
| --- | --- | --- |
| `joinRoom` | `{ room: string, username: string }` | Joins a room, loads message history, and broadcasts presence |
| `leaveRoom` | `room: string` | Leaves the room and updates the remaining members |
| `sendMessage` | `{ room: string, message: string }` | Saves the message to MongoDB and broadcasts it to the room |
| `typing` | `{ room: string }` | Notifies other users in the room that the sender is typing |
| `stopTyping` | `{ room: string }` | Clears the sender's typing indicator in the room |

### Server → Client

| Event | Payload | Description |
| --- | --- | --- |
| `previousMessages` | `Array<{ sender, message, createdAt }>` | Sends saved room history to the newly joined client |
| `newMessage` | `{ sender, message, createdAt }` | Broadcasts a new message to everyone in the room |
| `roomUpdate` | `{ room: string, users: Array<{ socketId, username }> }` | Syncs the online user count and member list |
| `user-joined` | `{ message: string, timestamp: string }` | Announces a user joining the room |
| `user-left` | `{ message: string, timestamp: string }` | Announces a user leaving or disconnecting |
| `userTyping` | `{ username: string }` | Displays the typing indicator for another user |
| `userStopTyping` | `{ username: string }` | Removes the user from the typing indicator |
| `error` | `{ message: string }` | Triggers a toast notification on invalid actions |

---

## Project Structure

```text
├── public/
│   ├── index.html          # Join & chat screens
│   ├── style.css           # Responsive dark UI styles
│   └── app.js              # Same-origin Socket.IO client & UI logic
├── src/
│   ├── chat/
│   │   ├── schemas/
│   │   │   ├── message.schema.ts
│   │   │   └── user.schema.ts
│   │   ├── chat.gateway.ts # WebSocket event handlers & room state
│   │   └── chat.service.ts # MongoDB persistence
│   ├── app.module.ts       # Mongoose & ServeStaticModule setup
│   └── main.ts             # Server bootstrap (PORT binding)
└── package.json
```

---

## Local Setup

1. **Clone the repository**
   ```bash
   git clone [https://github.com/Harshil185/nest-socket-demo.git](https://github.com/Harshil185/nest-socket-demo.git)
   cd nest-socket-demo
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**

   Create a `.env` file in the root directory with your MongoDB connection string (matching the key read in `src/app.module.ts`, e.g., `MONGO_URI`) and optional `PORT` (defaults to `3004`).

4. **Run the app**
   ```bash
   # Development
   npm run start:dev

   # Production build
   npm run build
   npm run start:prod
   ```

5. Open `http://localhost:3004` in two browser tabs to test real-time messaging, presence, and typing indicators.

---

## Deployment (Render)

Deployed as a single **Render Web Service** (required for persistent WebSocket connections):

- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm run start:prod`
- **Environment Variables:** MongoDB Atlas connection string (`PORT` is injected automatically by Render)

---

## Note on Cold Starts

Because this demo runs on Render's free tier, the first request after a period of inactivity may take ~30–50 seconds while the container wakes up. Once awake, WebSocket messages are instantaneous.