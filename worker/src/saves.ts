import { requireSession } from './auth';
import type { Env } from './env';
import { HttpError, isObject, json, readJson } from './http';

const SLOTS: readonly string[] = ['auto', 'last', '1', '2', '3'];
const MOST = 512 * 1024, META = 4096;
const CODE = /^ECHO\d+\.[\w-]+\.[0-9a-z]+$/;
/** What may be kept in a profile: the game's own progress, and never a session or a save. */
const PROFILE_KEY = /^echotide\.(?!auth\.|save\.)[\w.-]{1,60}$/;
const bad = (what: string) => new HttpError(400, `Those saves could not be kept: ${what}.`);

export async function getSaves(request: Request, env: Env) {
  const { user } = await requireSession(request, env);
  const [saves, profiles] = await env.DB.batch<Record<string, string | number>>([
    env.DB.prepare('SELECT slot_id, save_code, meta_json, updated_at FROM cloud_saves WHERE user_id = ?').bind(user.id),
    env.DB.prepare('SELECT profile_json, updated_at FROM cloud_profile WHERE user_id = ?').bind(user.id),
  ]);
  const slots = Object.fromEntries(saves.results.map((r) => [r.slot_id, { saveCode: r.save_code, meta: JSON.parse(String(r.meta_json)) as unknown, updatedAt: r.updated_at }]));
  const profile = profiles.results[0];
  return json({ ok: true, slots, profile: profile ? JSON.parse(String(profile.profile_json)) : {}, profileUpdatedAt: profile?.updated_at ?? 0 });
}

/** `{ slots?: { [slot]: { saveCode, meta, updatedAt } }, profile?: { [key]: string } }`. What is not mentioned is left alone. */
export async function putSaves(request: Request, env: Env) {
  const { user } = await requireSession(request, env), body = await readJson(request, MOST), now = Date.now();
  const writes: D1PreparedStatement[] = [];
  if (body.slots !== undefined) {
    if (!isObject(body.slots)) throw bad('the slots are missing');
    for (const [slot, save] of Object.entries(body.slots)) {
      if (!SLOTS.includes(slot)) throw bad('there is no such slot');
      if (!isObject(save) || typeof save.saveCode !== 'string' || !CODE.test(save.saveCode)) throw bad('a save is damaged');
      if (typeof save.updatedAt !== 'number' || !Number.isFinite(save.updatedAt) || save.updatedAt < 0) throw bad('a save has no date');
      const meta = JSON.stringify(save.meta ?? null);
      if (meta.length > META) throw bad('a description is too long');
      // an older save never replaces a newer one, whichever order they arrive in; a clock that runs fast does not get to win for ever
      writes.push(env.DB.prepare(
        `INSERT INTO cloud_saves (user_id, slot_id, save_code, meta_json, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id, slot_id) DO UPDATE SET save_code = excluded.save_code, meta_json = excluded.meta_json, updated_at = excluded.updated_at
         WHERE excluded.updated_at >= cloud_saves.updated_at`,
      ).bind(user.id, slot, save.saveCode, meta, Math.floor(Math.min(save.updatedAt, now))));
    }
  }
  if (body.profile !== undefined) {
    if (!isObject(body.profile) || Object.keys(body.profile).length > 64 || !Object.entries(body.profile).every(([k, v]) => PROFILE_KEY.test(k) && typeof v === 'string')) throw bad('the progress is damaged');
    writes.push(env.DB.prepare(
      `INSERT INTO cloud_profile (user_id, profile_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at`,
    ).bind(user.id, JSON.stringify(body.profile), now));
  }
  if (writes.length) await env.DB.batch(writes);
  return json({ ok: true, syncedAt: now });
}

export async function deleteSave(request: Request, env: Env, slot: string) {
  const { user } = await requireSession(request, env);
  if (!SLOTS.includes(slot)) throw new HttpError(404, 'There is no such slot.');
  await env.DB.prepare('DELETE FROM cloud_saves WHERE user_id = ? AND slot_id = ?').bind(user.id, slot).run();
  return json({ ok: true });
}
