/**
 * Realtime service (Socket.IO). Clients authenticate with a short-lived HMAC token issued by the web API
 * (/api/v1/realtime/token) listing the rooms they may join. The web app and worker publish events to the
 * Redis channel "rt"; this service fans them out to rooms. Stateless → scale horizontally with the
 * Socket.IO Redis adapter when needed.
 */
import { createServer } from "node:http";
import { Server } from "socket.io";
import { Redis } from "ioredis";
import { hmac, safeEqual } from "@medical/core";

const PORT = Number(process.env.REALTIME_PORT ?? 3101);
const SECRET = process.env.REALTIME_SECRET ?? "dev-realtime-secret";
const origins = (process.env.REALTIME_CORS_ORIGINS ?? "http://localhost:3100").split(",");

const http = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, clients: io.engine.clientsCount }));
    return;
  }
  res.writeHead(404).end();
});
const io = new Server(http, { cors: { origin: origins, credentials: true }, pingInterval: 20000 });

io.use((socket, next) => {
  const token = String(socket.handshake.auth?.token ?? "");
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !safeEqual(hmac(SECRET, payload), sig)) return next(new Error("unauthorized"));
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { uid: number; rooms: string[]; exp: number };
    if (data.exp < Date.now()) return next(new Error("expired"));
    socket.data.uid = data.uid;
    socket.data.rooms = data.rooms;
    next();
  } catch {
    next(new Error("unauthorized"));
  }
});

io.on("connection", (socket) => {
  for (const r of socket.data.rooms as string[]) void socket.join(r);
});

const sub = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6380", { retryStrategy: (n) => Math.min(n * 500, 5000) });
sub.on("error", (e) => console.warn("[realtime] redis:", e.message));
void sub.subscribe("rt");
sub.on("message", (_ch, msg) => {
  try {
    const { rooms, event, data } = JSON.parse(msg) as { rooms: string[]; event: string; data: unknown };
    for (const r of rooms) io.to(r).emit(event, data);
  } catch {
    /* ignore malformed */
  }
});

http.listen(PORT, () => console.log(`[realtime] listening on :${PORT}`));
