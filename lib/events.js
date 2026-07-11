/**
 * Real-time event bus — Socket.IO only.
 *
 * The old MongoDB EventLog + SSE polling fallback has been removed:
 *   • the polling endpoint leaked every event to every client (no room filter), and
 *   • events are now delivered only over authenticated Socket.IO rooms.
 *
 * `room` is null for public/global broadcasts, or a role / userId string for
 * targeted delivery. Only sockets that authenticated as that role/user are in
 * the corresponding room (enforced in server.js).
 */
export function emitEvent(room, event, data) {
  if (!global._io) return;
  if (room) global._io.to(room).emit(event, data);
  else      global._io.emit(event, data);
}
