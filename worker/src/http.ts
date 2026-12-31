const ORIGINS: ReadonlySet<string> = new Set([
  'https://echotide-dolphin.vercel.app',
  ...['4196', '5173', '4173'].flatMap((port) => [`http://localhost:${port}`, `http://127.0.0.1:${port}`]),
]);

/** Something the player should be told, and the status that goes with it. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly headers: Record<string, string> = {}) { super(message); }
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** Only the game's own pages are ever named; anyone else gets no permission at all. */
export function withCors(request: Request, response: Response): Response {
  const origin = request.headers.get('Origin');
  const out = new Response(response.body, response);
  out.headers.append('Vary', 'Origin');
  if (origin && ORIGINS.has(origin)) {
    out.headers.set('Access-Control-Allow-Origin', origin);
    out.headers.set('Access-Control-Expose-Headers', 'Retry-After');
  }
  return out;
}

export function preflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}

/** The body as a JSON object, read no further than `limit` bytes. */
export async function readJson(request: Request, limit: number): Promise<Record<string, unknown>> {
  const tooBig = () => new HttpError(413, 'That is too much data to send at once.');
  if (Number(request.headers.get('Content-Length') ?? 0) > limit) throw tooBig();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw tooBig(); }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new HttpError(400, 'That request could not be read.'); }
  if (!isObject(body)) throw new HttpError(400, 'That request could not be read.');
  return body;
}

export const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
