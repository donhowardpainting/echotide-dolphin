import { cleanRecoveryCode, hashSecret, newRecoveryCode, newToken, sha256Hex, verifySecret } from './crypto';
import type { Env } from './env';
import { HttpError, json, readJson } from './http';
import { DAY, HOUR, ipKey, limit, MINUTE } from './limits';
import { isRude, USERNAME } from './names';

const SESSION = 30 * DAY, BODY = 4096;
export interface User { id: string; username: string }
export interface Session { user: User; expiresAt: number; tokenHash: string }

function username(v: unknown) {
  if (typeof v !== 'string' || !USERNAME.test(v)) throw new HttpError(400, 'Usernames are 3 to 16 letters, numbers or _.');
  return v;
}
function newPassword(v: unknown) {
  if (typeof v !== 'string' || v.length < 6 || v.length > 128) throw new HttpError(400, 'Passwords are 6 to 128 characters.');
  return v;
}

async function newSession(env: Env, userId: string) {
  const token = newToken(), now = Date.now(), expiresAt = now + SESSION;
  const insert = env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').bind(await sha256Hex(token), userId, expiresAt, now);
  return { token, expiresAt, insert };
}

const TOKEN = /^[\w-]{20,100}$/;
/** Whose token this is, or a 401 if it is nobody's any more. */
export async function sessionFor(token: string | null | undefined, env: Env): Promise<Session> {
  if (token && TOKEN.test(token)) {
    const tokenHash = await sha256Hex(token);
    const row = await env.DB.prepare('SELECT u.id, u.username, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').bind(tokenHash, Date.now()).first<User & { expires_at: number }>();
    if (row) return { user: { id: row.id, username: row.username }, expiresAt: row.expires_at, tokenHash };
  }
  throw new HttpError(401, 'Please sign in again.');
}
export const requireSession = (request: Request, env: Env) => sessionFor(/^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1], env);

export async function signup(request: Request, env: Env) {
  const body = await readJson(request, BODY), name = username(body.username), password = newPassword(body.password);
  if (isRude(name)) throw new HttpError(400, 'Please pick a friendlier username.');
  await limit(env, `signup:ip:${await ipKey(request)}`, 10, HOUR, 'new accounts from here');
  const taken = () => new HttpError(409, 'That username is taken. Try another.');
  if (await env.DB.prepare('SELECT 1 FROM users WHERE username_lower = ?').bind(name.toLowerCase()).first()) throw taken();
  const user: User = { id: crypto.randomUUID(), username: name }, recoveryCode = newRecoveryCode(), now = Date.now();
  const passwordHash = await hashSecret(password), recoveryHash = await hashSecret(recoveryCode), session = await newSession(env, user.id);
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO users (id, username, username_lower, password_hash, recovery_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(user.id, name, name.toLowerCase(), passwordHash, recoveryHash, now, now),
      session.insert,
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) throw taken(); // somebody got there in between
    throw e;
  }
  return json({ ok: true, user, token: session.token, expiresAt: session.expiresAt, recoveryCode });
}

export async function login(request: Request, env: Env) {
  const body = await readJson(request, BODY), wrong = () => new HttpError(401, 'That username and password do not match.');
  await limit(env, `login:ip:${await ipKey(request)}`, 15, 15 * MINUTE, 'sign-in tries');
  if (typeof body.username !== 'string' || typeof body.password !== 'string' || !USERNAME.test(body.username) || body.password.length > 128) throw wrong();
  const lower = body.username.toLowerCase();
  await limit(env, `login:user:${lower}`, 10, 15 * MINUTE, 'sign-in tries for this account');
  const row = await env.DB.prepare('SELECT id, username, password_hash FROM users WHERE username_lower = ?').bind(lower).first<User & { password_hash: string }>();
  if (!(await verifySecret(body.password, row?.password_hash ?? null)) || !row) throw wrong();
  const session = await newSession(env, row.id);
  await session.insert.run();
  return json({ ok: true, user: { id: row.id, username: row.username }, token: session.token, expiresAt: session.expiresAt });
}

export async function logout(request: Request, env: Env) {
  const { tokenHash } = await requireSession(request, env);
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  return json({ ok: true });
}

export async function me(request: Request, env: Env) {
  const { user, expiresAt } = await requireSession(request, env);
  return json({ ok: true, user, expiresAt });
}

export async function recover(request: Request, env: Env) {
  const body = await readJson(request, BODY), password = newPassword(body.newPassword), wrong = () => new HttpError(401, 'That username and recovery code do not match.');
  await limit(env, `recover:ip:${await ipKey(request)}`, 5, HOUR, 'recovery tries');
  const code = typeof body.recoveryCode === 'string' ? cleanRecoveryCode(body.recoveryCode) : null;
  if (typeof body.username !== 'string' || !USERNAME.test(body.username) || !code) throw wrong();
  const row = await env.DB.prepare('SELECT id, username, recovery_hash FROM users WHERE username_lower = ?').bind(body.username.toLowerCase()).first<User & { recovery_hash: string }>();
  if (!(await verifySecret(code, row?.recovery_hash ?? null)) || !row) throw wrong();
  const recoveryCode = newRecoveryCode(), passwordHash = await hashSecret(password), recoveryHash = await hashSecret(recoveryCode);
  // only while the old code still stands, so one code can never be spent twice
  const spent = await env.DB.prepare('UPDATE users SET password_hash = ?, recovery_hash = ?, updated_at = ? WHERE id = ? AND recovery_hash = ?').bind(passwordHash, recoveryHash, Date.now(), row.id, row.recovery_hash).run();
  if (!spent.meta.changes) throw wrong();
  const session = await newSession(env, row.id);
  await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id), session.insert]);
  return json({ ok: true, user: { id: row.id, username: row.username }, token: session.token, expiresAt: session.expiresAt, recoveryCode });
}
