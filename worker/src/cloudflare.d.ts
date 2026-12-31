/** The few parts of the Workers runtime used here, so nothing has to be installed to check the types. */
interface D1Result<T = unknown> { results: T[]; success: boolean; meta: { changes: number } }
interface D1PreparedStatement {
  bind(...values: (string | number | null)[]): D1PreparedStatement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  /** All of them or none of them. */
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}
interface ExecutionContext { waitUntil(promise: Promise<unknown>): void }
interface DurableObjectId { toString(): string }
interface DurableObjectState {
  readonly id: DurableObjectId;
  /** Hand the socket to the runtime, which holds it open while the object sleeps. */
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
}
interface WebSocket {
  /** Hold it in memory, without hibernation. */ accept(): void;
  /** Up to 16 KB, kept with the socket while the object sleeps. */
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
declare const WebSocketPair: { new (): { 0: WebSocket; 1: WebSocket } };
interface ResponseInit { webSocket?: WebSocket | null }
interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  getByName(name: string): { fetch(request: Request): Promise<Response> };
  get(id: DurableObjectId): { fetch(request: Request): Promise<Response> };
}

declare module 'cloudflare:workers' {
  export abstract class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
    webSocketMessage?(ws: WebSocket, data: string | ArrayBuffer): void | Promise<void>;
    webSocketClose?(ws: WebSocket, code: number, reason: string, wasClean: boolean): void | Promise<void>;
    webSocketError?(ws: WebSocket, error: unknown): void | Promise<void>;
  }
}
