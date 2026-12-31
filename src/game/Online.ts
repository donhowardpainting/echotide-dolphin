import { SPECIMEN } from '../core/genome';
import { FORMS, type FormId } from '../core/forms';
import type { Creature } from '../creatures/Creature';
import { MultiplayerClient, type Here } from '../net/MultiplayerClient';
import { RemotePlayers } from '../net/RemotePlayers';
import { ageOf, speciesOf, wear } from '../net/remoteLook';
import { accountLine, OnlineHud } from '../ui/OnlineHud';
import type { Game } from './Game';

/** Playing together, joined to the rest of the game: where this player is, what they look like to the others, and the others as they look from here. */
export class Online {
  readonly mp: MultiplayerClient; readonly remotes: RemotePlayers; readonly hud: OnlineHud;
  constructor(private readonly g: Game) {
    const { account, signIn } = g.life, name = (f: string, s: string) => (!ageOf(f, s) && f !== 'custom' && Object.hasOwn(FORMS, f) ? g.speciesName(f as FormId) : speciesOf(f, s)), mp = (this.mp = new MultiplayerClient(account, () => this.here())); this.remotes = new RemotePlayers(mp, name); const H = (this.hud = new OnlineHud(g.hud.root, mp, account, name));
    H.onGesture = () => g.input.onGesture(); H.onToggle = (on) => { if (on) { g.input.release(); g.hud.world.toggle(false); g.hud.toggleBook(false); g.hud.rail.shut(); g.hud.animals.toggle(false); g.guide.hide(); } else if (!g.sheet) g.focus(); g.dirty = 3; };
    g.input.chatty = () => !!account.user; g.input.onChat = () => { if (!g.sheet && !g.quest.photo.open && !g.lens.on) H.toggle(); };
    const line = () => { signIn.online(accountLine(mp)); g.hud.root.classList.toggle('teamed', !!account.user); g.hud.bar.chat(!!account.user); }; mp.onStatusChange(line); mp.onPlayersChange(line); account.onChange(line); line();
  }
  /** The waters being swum in. The home sea is a different place off each country, so each has a room of its own. */
  private get room() { const g = this.g, w = g.dir.world; return g.fungi.inside ? 'world:hollow' : w === 'ocean' ? (g.earth.sailing ? `ocean:open:${g.earth.lanes}` : g.earth.abroad ? `ocean:${g.earth.here}` : `ocean:${g.earth.here}:${g.country.id}`) : g.eras.here ? `era:${w}` : `world:${w}`; }
  /** Bodies are met in the sea and in the eras. Among the stars and the atoms there is company, and nothing to see of it. */
  private get place() { const g = this.g; return g.fungi.inside || g.dir.busy || this.mp.room !== this.room ? null : g.eras.here ?? (g.dir.world === 'ocean' ? g.reef : null); }
  private here(): Here {
    const g = this.g; if (g.dir.busy) return null; const living = g.dir.world === 'ocean' || !!g.eras.here, b = g.me, p = b.pos, c = 'stage' in b ? (b as Creature) : null, dress = wear(living ? g.camo.state : null, living ? g.camo.factor : 0, living && b.form === 'custom' ? SPECIMEN.genome.color : '');
    return { room: this.room, state: { x: p.x, y: p.y, z: p.z, yaw: b.yaw, pitch: b.pitch, speed: living ? b.speed : 0, form: living ? b.form ?? g.form : g.form, stage: c?.stage?.body ? c.stage.id : '', ...dress, action: living ? b.verb : '' } };
  }
  frame(dt: number) {
    const g = this.g, H = g.hud; this.mp.tick(); const w = this.place; this.remotes.update(dt, w?.scene ?? null, w?.cam ?? g.reef.cam, innerHeight, !g.quest.photo.open); if (this.hud.open && (g.sheet || H.world.open || H.reading || H.animals.open || g.guide.open || g.lens.on)) this.hud.toggle(false); this.hud.frame(dt);
  }
  /** For tests, and the curious. */
  get state() { const m = this.mp; return { status: m.status, note: m.note, room: m.room, enabled: m.enabled, selfId: m.selfId, count: m.count, capacity: m.capacity, players: [...m.players.values()].map((p) => ({ id: p.id, name: p.name, form: p.form, position: [p.x, p.y, p.z] })), remotes: this.remotes.state, feed: m.feed.map((c) => ({ ...c })) }; }
}
