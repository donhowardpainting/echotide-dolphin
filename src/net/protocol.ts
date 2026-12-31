/** What the game and the server say to each other over the socket. Shared by both, so neither can drift. */
import type { QuickChatId } from './quickChat';

export const CAPACITY = 16;
export const ROOM = /^[a-z0-9:_-]{1,48}$/i;
/** Close codes of our own. */
export const CLOSED = { /** The same account came in through another window. */ replaced: 4001, full: 4008 } as const;

export interface PlayerState { x: number; y: number; z: number; yaw: number; pitch: number; speed: number; form: string; stage: string; camo: string; color: string; action: string }
/** `form` is empty until the first `state` arrives: here, but not anywhere yet. */
export interface PlayerSnapshot extends PlayerState { id: string; name: string }

export type ClientMessage = ({ t: 'state' } & PlayerState) | { t: 'chat'; id: QuickChatId } | { t: 'ping' };
export interface ChatMessage { from: string; name: string; id: QuickChatId; at: number }
export type ServerMessage =
  | { t: 'welcome'; selfId: string; room: string; capacity: number; players: PlayerSnapshot[] }
  | { t: 'join'; player: PlayerSnapshot } | { t: 'leave'; id: string } | ({ t: 'state'; id: string } & PlayerState)
  | ({ t: 'chat' } & ChatMessage) | { t: 'pong'; at: number } | { t: 'error'; code: string; message: string };
