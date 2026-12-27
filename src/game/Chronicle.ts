import { tagFor, type FeedTag, type WildEvent } from '../creatures/Ecosystem';

export type Channel = 'events' | 'voices';
/** Who said something, and what they were really doing when they said it. */
export interface Speaker { id: number; kind: string; mood: string; state: string; /** Metres from you. */ distance: number; you: boolean }
export interface Entry { id: number; channel: Channel; tag: string; text: string; kind: WildEvent['kind'] | 'calm'; /** Seconds of play. */ t: number; by?: Speaker }
export interface Tally { hunts: number; eaten: number; forms: number; notes: number }
const KEEP = 120;

/** Everything that has happened near you this session, in order, and a running count of it. */
export class Chronicle {
  readonly entries: Entry[] = []; readonly tally: Tally = { hunts: 0, eaten: 0, forms: 1, notes: 0 }; onAdd = (_: Entry) => {}; /** Changes whenever anything does. */ version = 0; private next = 1; private now = 0;
  step(dt: number) { this.now += dt; }
  private add(e: Omit<Entry, 'id' | 't'>) { const n: Entry = { ...e, id: this.next++, t: this.now }; this.entries.push(n); if (this.entries.length > KEEP) this.entries.shift(); this.version++; this.onAdd(n); return n; }
  event(e: Pick<WildEvent, 'text' | 'kind'> & { tag?: FeedTag }) { return this.add({ channel: 'events', tag: e.tag ?? tagFor(e.kind), text: e.text, kind: e.kind }); }
  voice(tag: string, text: string, kind: Entry['kind'], by: Speaker) { return this.add({ channel: 'voices', tag, text, kind, by }); }
  hunt() { this.tally.hunts++; this.version++; } ate(n = 1) { this.tally.eaten += n; this.version++; } note() { this.tally.notes++; this.version++; }
  forms(n: number) { if (n !== this.tally.forms) { this.tally.forms = n; this.version++; } }
  /** Forget the lines but keep the counts: used when a scene is set up from scratch. */
  wipe() { this.entries.length = 0; this.version++; }
  reset() { this.wipe(); this.now = 0; Object.assign(this.tally, { hunts: 0, eaten: 0, forms: 1, notes: 0 }); }
}
