import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

/** One shared sea. Phase 2 adds hibernating WebSockets and the state of everybody in it. */
export class WorldRoom extends DurableObject<Env> {
  async fetch(_request: Request): Promise<Response> {
    return Response.json({ ok: true, room: 'ready' });
  }
}
