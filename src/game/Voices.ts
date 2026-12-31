import type { Vector3 } from 'three';
import { rng, wrapPi, type Rng } from '../core/math';
import type { Chronicle, Entry } from './Chronicle';

/** What an animal is going through, as far as it would put it in words. */
export type Mood = 'calm' | 'hunt' | 'chase' | 'flee' | 'fight';
/** One creature that could speak, described the same way for every world. */
export interface Ear {
  id: number; /** Whose lines it speaks. */ kind: string; /** The name over them. */ name: string; /** A plain noun for others to call it. */ noun: string; pos: Vector3; yaw: number; size: number; state: string; mood: Mood; you: boolean; wet: boolean;
  /** What it is after, and what is after it. */ prey?: { noun: string; pos: Vector3 } | null; foe?: { noun: string; pos: Vector3; you: boolean } | null;
}
type Lines = Partial<Record<Mood, string[]>>;

/**
 * {prey} {foe} {near} are the real animals it is dealing with; {d} is how many metres off, and {side} which way, from where it is facing.
 * A line is only used when everything it mentions is really there.
 */
const SAY: Record<string, Lines> = {
  school: { calm: ['Match the one beside you. Turn when it turns.', 'Hold the ball. Nobody on the outside for long.', 'Light above, blue below. Keep circling.', 'A pressure on the left flank… only the current.'], flee: ['Flash of silver — tighten {side}, shadow below!', 'Split! Split! Close up behind it!', '{Foe}, {d} metres. Every one of us, turn!'], chase: ['Scatter! Teeth in the middle of us!'] },
  fish: { calm: ['This coral head is mine. That one is yours.', 'Algae, algae, a crumb of shrimp. Good reef.', '{Near} at {d} metres. Not looking at me.'], flee: ['Into the coral! In, in!', 'Something big, {side}. Don\'t be last.', '{Foe}! Zig. Now zag.'] },
  shark: { calm: ['Cruise. Listen. The reef hums and I sort it.', 'Heartbeat {d}m {side}… slow. Not yet.', 'Salt, sun, and one faint thread of something.'], hunt: ['Heartbeat {d}m {side}… low-frequency thrash.', 'Stay under the {prey}. It never looks down.', 'One {prey} swims a little wrong. That one.'], chase: ['Blood in the drift. Closing.', '{d} metres. White muscle. Now.', 'Turn with it. Turn with it. Bite.'], flee: ['Black fins, white eyes, {d} metres. This water is theirs.', 'Too many of them. Break off, go deep.', '{Foe} {side}. I know when I am the small one.'], fight: ['Let them come. I bite better.', 'Pectorals down. Last warning.'] },
  matriarch: { calm: ['Breathe together. Down together.', 'I remember this reef from before you were born, little one.', 'Quiet water. Keep the calf on my lee side.'], hunt: ['Spread out. Ring first, then teeth.', '{Prey}, {d} metres. Wait for the others to be in place.', 'Tighten the wall. One at a time goes through.'], chase: ['Now, daughter. The rest of you hold the wall.'], fight: ['Hold the calf inside the ring. Two flank starboard.', '{Foe}, {d} metres. It does not get past me.', 'Show it the ring. If it stays, hit it.'], flee: ['Up and out. Regroup on me.'] },
  orca: { calm: ['Click, whistle. All here.', 'Surfacing. Three breaths, then down.', '{Near} {side}, {d} metres. Pass the word.'], hunt: ['Lone {prey} ahead — cut its turn, drive it deep.', 'I have the {side} side. Close it.', 'In place. {d} metres. Waiting on you.'], chase: ['Going through! Hold the gap!', 'Tail up, ram low. Mine.'], fight: ['Flank it. I take the {side} side.', '{Foe} at {d} metres. Ram the gills, then turn.', 'Stay off our calf.'], flee: ['Hurt. Falling back to the pod.'] },
  calf: { calm: ['Mother, what does that one taste like?', 'I can hold my breath for almost five minutes.', 'Look, look, I can do the tail thing.'], fight: ['Staying close. Staying close.'], flee: ['Mother! It\'s right there!', 'Swim under her. Stay under her.'] },
  dolphin: { calm: ['Clicks off the sand, clicks off the reef, all clear.', 'Race you to the arch.', 'Something swims {d} metres {side}: {near}. I can hear its bones.', 'Up for air. The sky tastes of salt.'], hunt: ['Clicks bouncing off the reef — {prey} dead ahead!', '{Prey}, {d} metres. Bubble them, bubble them!'], chase: ['Got its echo. Got its tail!'], flee: ['Whistle for the others. Go shallow.'], fight: ['Beak to the ribs. Again.'] },
  whale: { calm: ['A long note. Someone far away will finish it.', 'The deep holds me up. I hold the song.', '{Near}, {d} metres off. Small, and busy.', 'Warm water now. The calves will come here.'], fight: ['Move, or meet the flukes.'], flee: ['Down, and slowly away.'] },
  manta: { calm: ['Open the mouth. Fly through the soup.', 'Lean. Glide. The cleaners are at the next coral head.', 'A roll through the thick of it.'], flee: ['One wing down. Bank, and be gone.', '{Foe} {side}. Fold and turn.'] },
  turtle: { calm: ['Grass here was better forty years ago.', 'North by the pull in my skull. No hurry.', 'Up for one breath. That will do for an hour.'], flee: ['Shell to the teeth. Bank hard.', 'Not today, {foe}. This shell has outlived three of you.'] },
  octopus: { calm: ['Arm four has found a shell. Arm six disagrees.', 'Be rock. Be weed. Be rock.', '{Near} at {d} metres. Match the sand and wait.'], hunt: ['A crab. Eight ways to reach it.', 'Creep. Colour of nothing.'], chase: ['Net the arms. Drop.'], flee: ['Ink! Leave them my shadow and go.', 'Jet, then into a crack. No bones, no problem.'] },
  squid: { calm: ['Stripe, spot, stripe. That was a compliment.', 'Hover. Watch with both eyes, separately.', 'All facing out. All ready to go backwards.'], hunt: ['Two long arms. {d} metres. Wait.'], chase: ['Strike!'], flee: ['Dark flash! Ink! Backwards!', '{Foe}, {side}. Jet!'] },
  'giant-squid': { calm: ['A faint glow, far up. Something heavy is moving.', 'Cold, black, quiet. Good.', 'I can see your light from here, small one.'], hunt: ['{Prey} against the glow. {d} metres. Unroll the long arms.'], chase: ['Hold. Every sucker. Hold.'], fight: ['You came down here. Now stay.'], flee: ['Fill the mantle. Fire.'] },
  crab: { calm: ['Sideways is the only honest direction.', 'A scrap! Mine. Mine. Mine.', 'This crack fits me exactly.', 'Shadow, {d} metres. Claws up, just in case.'], flee: ['Into the crack! Sideways! Sideways!', 'Big thing! Bigger than claws!'] },
  bird: { calm: ['Lift off the cliff. Wings still.', 'Silver under the third wave. Mark it.'], hunt: ['Fish at the top of the ball. Fold and fall.'], chase: ['Straight down. Eyes shut at the last.'] },
  urchin: { calm: ['Shadow. All spines, that way.', 'Forward is wherever the kelp is.'] }, 'sea-lion': { calm: ['This rock is MINE. Bark if you disagree.', 'Roll, dive, roll. The water never gets old.', '{Near}, {d} metres. Does it want to play?'] }, sardine: { calm: ['Turn when they turn.', 'Middle. Middle. Everyone wants the middle.'] },
  chicken: { calm: ['A seed! No. A pebble. A seed!', 'The sea is very large and has no corn in it.'] }, human: { calm: ['Slow heart. Long fins. One breath.', 'They all look at me as if I were the strange one.'] }, jellyfish: { calm: ['Open. Close. Open.'] }, frog: { calm: ['Sit. Sit. Sit. Fly.', 'I remember having a tail.'] },
  butterfly: { calm: ['Sweet, says the left foot.', 'Sun on blue. Wind. Hold on.'] }, dragonfly: { calm: ['Four wings, four opinions, one line.', 'I do not chase. I arrive.'] },
  lion: { calm: ['My ground, as far as the voice carries.', 'The grass moves against the wind over there. {d} metres.', 'Heat. Shade. The pride is close.'], hunt: ['Low. Lower. {Prey} at {d} metres.'], chase: ['Now the claws.'], fight: ['Hyenas, {d} metres. Let them hear who lives here.', 'Come closer and be sorry.'], flee: ['Not this fight. Back to the pride.'] },
  lioness: { calm: ['Ears up. The grass is moving, {d} metres {side}.', 'Sister, you take the left next time.', 'The cubs will eat tonight.'], hunt: ['Wind\'s in our face. Wait till the {prey} drops its head.', 'I go wide. You drive it to me.', '{d} metres. One more bush.'], chase: ['Go! Cut {side}! Cut {side}!', 'It turns left when it tires. Be there.'], fight: ['Shoulder to shoulder. They break first.', '{Foe} at {d} metres. Not one step more.'], flee: ['Leave it. Leave it.'] },
  gazelle: { calm: ['Head down, two bites. Head up.', 'Forty eyes in this herd. Someone is always looking.', 'The wind smells of grass. Only grass.'], flee: ['Jump high. Show it you are fast!', '{Foe}! Zig {side}! Don\'t run straight!', 'It has thirty seconds in it. I have ten minutes.'] },
  hyena: { calm: ['Whoop once: who is there? Whoop twice: come.', 'Lions kill. We finish.'], hunt: ['It limps. Keep walking. It will stop first.'], chase: ['Run it down. We don\'t get tired.'], fight: ['Four of us, and they look full. Push.', 'Circle. Laugh. Make them turn.'], flee: ['Too many manes. Go, go!'] },
  bat: { calm: ['The cave breathes out, and so do we.', 'Call. Wait. Call. The night draws itself.', 'Echo off the acacia: leaf, leaf, branch, sky.'], hunt: ['Echo crisp — two moths banking past the acacia.', 'Soft wingbeat, {d} metres. Speed the calls up.'], chase: ['Buzz. Scoop. Gone.'] },
  trex: { calm: ['Every step, the ferns lie down.', 'Old meat, north. New meat, nearer.', 'The ground tells them I am coming. Good.'], hunt: ['Heavy scent upwind. {Prey}, {d} metres.', 'Stand like a tree. Trees do not hunt.'], chase: ['Jaws first. Everything else follows.'], fight: ['Heavy scent upwind. Territory breached.', 'Another one of me. There is room for one.'], flee: ['This hurts. Walk it off.'] },
  velociraptor: { calm: ['Head tilt. Something small, under the fern.', 'Pack count: all here.', '{Near}, {d} metres. Too big. For now.'], hunt: ['Flank wide through the ferns — cut off the straggler.', 'I am on the {side} side. Wait for the call.', 'Its eyes are on the river. Closer.'], chase: ['Leap! Toe claw down!', 'It turned — {side}! It turned!'], fight: ['Together. Never one at a time.'], flee: ['The big one. Drop it and scatter!', 'Ground\'s shaking. Go!'] },
  pteranodon: { calm: ['Rising air by the mountain. Lean into it.', 'Fish shadows, far down. Patience.', 'Not one wingbeat since the river.'] },
  mosasaurus: { calm: ['Tongue out. The water tastes of something bleeding, somewhere.', 'Dark back, pale belly. No one looks down.'], hunt: ['{Prey} above me, {d} metres. Come up under it.'], chase: ['One sweep of the tail. Done.'], fight: ['My water.'], flee: ['Deep. Deeper.'] },
  hadrosaur: { calm: ['Low note: all well. Pass it on.', 'Soft horsetail here. Calves to the middle.', 'Did the ground move? …Chew. Listen.'], flee: ['Long call! Everybody, to the river!', '{Foe}, {d} metres! Keep the calves inside!'], fight: ['Tail round. Stay behind me.'] },
  triceratops: { calm: ['Horns itch. This tree will do.', 'I have not moved for anyone yet.'], fight: ['Three horns. Pick one.', '{Foe} at {d} metres. Head down.'], flee: ['Enough. We go together.'] },
  xiphactinus: { calm: ['Underbite forward. Swim on.'], flee: ['Big shadow below. Up and apart!'] },
  custom: { calm: ['No one has ever been me before.', 'Everything here is looking at me. Good.', '{Near}, {d} metres. What are you, then?'], hunt: ['New teeth. Let\'s see what they are for.'], chase: ['So this is what they\'re for.'], fight: ['You don\'t have a word for me yet.'], flee: ['First lesson. Run.'] },
  micro: { calm: ['Sun in. Sugar out. Divide on Thursday.', 'Drifting is a direction.', 'Another cell, close. Its light answers mine.', 'One breath in two, up there, is ours.'] },
  atom: { calm: ['Here. Also here. Probably here.', 'I was in a star once. Then a whale.', 'Up one level. Down one level. Light.'] },
  planet: { calm: ['One ocean, wearing five coasts.', 'The Moon leans. I lean back.', 'Something down there is singing.'] },
  star: { calm: ['Eight minutes from now, a reef will be warm.', 'Fall in. Push out. Four billion years of that.', 'Every one of them is made of something like me.'] },
};
/** How far a voice carries: the sea is closer than the plain. */
const FAR = { wet: 46, dry: 80 };
const WEIGHT: Record<Mood, number> = { fight: 5, chase: 4.4, flee: 4, hunt: 3.4, calm: 1 };
const KIND: Record<Mood, Entry['kind']> = { fight: 'defense', chase: 'strike', flee: 'escape', hunt: 'hunt', calm: 'calm' };
const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Turns what the animals nearby are really doing into something they might be thinking. It listens; it never changes what they do. */
export class Voices {
  private R: Rng; private now = 0; private wait = 4; private hot = 0; private readonly spoke = new Map<number, number>(); private readonly used = new Map<string, number>(); private readonly moods = new Map<number, Mood>();
  constructor(private seed: number, private log: Chronicle) { this.R = rng(seed ^ 0x701ce); }
  reset() { this.R = rng(this.seed ^ 0x701ce); this.now = 0; this.wait = 4; this.hot = 0; this.spoke.clear(); this.used.clear(); this.moods.clear(); }

  /** `ears` is only asked for when someone might be about to speak. */
  step(dt: number, ears: () => Ear[]) {
    this.now += dt; this.wait -= dt; this.hot -= dt; if (this.hot > 0) return; this.hot = 0.5; const all = ears(), me = all.find((e) => e.you); if (!me) return; let turned: Ear | null = null, best = 1e9;
    for (const e of all) { const was = this.moods.get(e.id); this.moods.set(e.id, e.mood); if (was === undefined || was === e.mood || e.mood === 'calm') continue; const d = e.pos.distanceTo(me.pos); if (d < (e.wet ? FAR.wet : FAR.dry) * 0.7 && d < best) { best = d; turned = e; } }
    // Something just happened to someone close: they may cut in, but nobody talks over anybody.
    if (turned && this.wait < 4.5 && this.speak(turned, me, all)) { this.wait = 5 + this.R() * 3; return; } if (this.wait > 0) return; this.wait = 5.5 + this.R() * 4;
    const pool = all.map((e) => { const d = e.pos.distanceTo(me.pos), far = e.wet ? FAR.wet : FAR.dry, late = this.now - (this.spoke.get(e.id) ?? -99); return { e, w: d > far || late < 20 ? 0 : WEIGHT[e.mood] * (1.15 - d / far) * (e.you ? 0.7 : 1) * (0.4 + this.R()) }; }).filter((p) => p.w > 0).sort((a, b) => b.w - a.w); for (const p of pool.slice(0, 5)) if (this.speak(p.e, me, all)) return;
  }
  /** Which way something is from where this one is looking. */
  private side(e: Ear, at: Vector3) { const a = wrapPi(Math.atan2(-(at.x - e.pos.x), -(at.z - e.pos.z)) - e.yaw), sea = e.wet; return Math.abs(a) < 0.5 ? 'ahead' : Math.abs(a) > 2.5 ? (sea ? 'astern' : 'behind') : a > 0 ? (sea ? 'port' : 'left') : sea ? 'starboard' : 'right'; }
  private speak(e: Ear, me: Ear, all: Ear[]) {
    const lines = SAY[e.kind]?.[e.mood] ?? SAY[e.kind]?.calm; if (!lines) return false; let near: Ear | null = null, nd = e.wet ? 40 : 70; for (const o of all) { if (o === e || o.noun === e.noun) continue; const d = o.pos.distanceTo(e.pos); if (d < nd) { nd = d; near = o; } }
    const ok = lines.filter((l) => { const need = (w: string) => l.includes(`{${w}}`) || l.includes(`{${Cap(w)}}`); if (need('prey') && !e.prey) return false; if (need('foe') && !e.foe) return false; if (need('near') && !near) return false; if ((need('d') || need('side')) && !(e.prey ?? e.foe ?? near)) return false; if (/Lone |One \{/.test(l) && e.prey?.noun === 'baitball') return false; return this.now - (this.used.get(l) ?? -99) > 45; }); if (!ok.length) return false;
    const line = ok[Math.floor(this.R() * ok.length)], says = (w: string) => line.toLowerCase().includes(`{${w}}`), to = says('prey') ? e.prey! : says('foe') ? e.foe! : says('near') ? near! : e.prey ?? e.foe ?? near, d = to ? Math.max(1, Math.round(to.pos.distanceTo(e.pos))) : 0, side = to ? this.side(e, to.pos) : '', words: Record<string, string> = { prey: e.prey?.noun ?? '', foe: e.foe?.noun ?? '', near: near?.noun ?? '', d: String(d), side };
    const text = line.replace(/\{(\w+)\}/g, (_, k: string) => { const v = words[k.toLowerCase()] ?? ''; return k[0] === k[0].toLowerCase() ? v : Cap(v); }).replace(/\bthe (ahead|astern|behind) side\b/, 'the near side').replace(/\b1 metres/, '1 metre').replace(/^1 metres/, '1 metre');
    this.used.set(line, this.now); this.spoke.set(e.id, this.now); this.log.voice(e.name, text, KIND[e.mood], { id: e.id, kind: e.kind, mood: e.mood, state: e.state, distance: +e.pos.distanceTo(me.pos).toFixed(1), you: e.you }); return true;
  }
}
