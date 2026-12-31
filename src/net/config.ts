const HOME = import.meta.env.VITE_MP_API_URL || 'https://echotide-mp.donhowardpainting.workers.dev';

/** `?mpApi=` is for a server on this machine and nowhere else: passwords go there, so a link must not be able to choose it. */
function local(): string | null {
  const asked = new URLSearchParams(location.search).get('mpApi'); if (!asked) return null;
  try { const u = new URL(asked); return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.port && !u.username && !u.password ? u.origin : null; } catch { return null; }
}
export const API_URL = (local() ?? HOME).replace(/\/+$/, '');
/** The room's address on that same server, wherever it is: https goes to wss, and http on this machine to ws. A browser cannot send headers with a WebSocket, so the token rides in the address. */
export const wsUrl = (room: string, token: string, api = API_URL) => `${api.replace(/^http/, 'ws')}/api/ws?${new URLSearchParams({ room, token })}`;
