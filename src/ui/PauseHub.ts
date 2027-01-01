import './v12.css';
import { PAD_ICON } from './PadToast';
import { GOD_ICON } from './Deck';
import { svg } from './glyphs';
import { BEAST, CAMERA, COMPASS, SPARKLE, TROPHY } from './icons';
import { BOOK } from './Rail';
import { MAP_ICON, SONAR_ICON } from './ExplorationHUD';
import { PAW } from './AnimalHud';
import { navHint } from './xbox';
import { LENS } from '../micro/MicroHUD';
import { DISK } from '../survival/icons';
import { FLAG, HOME, MEDAL } from '../progression/Board';
import { updates, type FeatureId } from '../core/updates';
import { MICROBE_ICON } from '../microbe/MicrobeHUD';
import { ModeSwitch } from '../survival/ModeSwitch';

export const CLOUD = svg('<path d="M7 18.500a4.500 4.500 0 0 1-.6-8.960 6 6 0 0 1 11.500 1.260A3.900 3.900 0 0 1 17.500 18.500z"/>');
export const GEAR = svg('<circle cx="12" cy="12" r="3.200"/><path d="M12 3.500v2.600M12 17.900v2.600M3.500 12h2.600M17.900 12h2.600M6 6l1.850 1.850M16.150 16.150 18 18M18 6l-1.850 1.850M7.850 16.150 6 18"/>');
const PLAY = svg('<path d="M8 5.500v13l10-6.500z"/>'), FLASK = svg('<path d="M9.500 3v6L4.500 18a2 2 0 0 0 1.800 3h11.400a2 2 0 0 0 1.800-3l-5-9V3M8 3h8M7 15h10"/>'), GLOBE = svg('<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c-5.500 5-5.500 12 0 17M12 3.500c5.500 5 5.500 12 0 17"/>'), LESSON = svg('<path d="M3 9.500 12 5l9 4.500-9 4.500zM7 12v4.500c3 2.500 7 2.500 10 0V12M21 9.500V15"/>');
const TALK = svg('<path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500z"/><path d="M8 10h.010M12 10h.010M16 10h.010"/>'), LADDER = svg('<circle cx="12" cy="5" r="2.800"/><circle cx="12" cy="12.500" r="1.900"/><circle cx="12" cy="18.500" r="1.100"/>');
const JOURNAL = svg('<path d="M5 4.500h9.500a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9.500M8.500 8h5"/>'), SOUND = svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'), DARK = svg('<path d="M3 12c4-6 14-6 18 0-4 6-14 6-18 0z"/><circle cx="12" cy="12" r="2.500"/><path d="m4 20 16-16"/>');

export type HubCard = 'resume' | 'settings' | 'log' | 'trophies' | 'photo' | 'guide' | 'lab' | 'travel' | 'map' | 'news' | 'tutorial' | 'worldmap' | 'micro' | 'saves' | 'animals' | 'account' | 'quests' | 'levels' | 'den' | 'microbe';
export type HubExtra = 'journal' | 'mute' | 'god' | 'dark' | 'boss' | 'ping' | 'feed' | 'scales';
const CARDS: [HubCard, string, string, string][] = [
  ['resume', PLAY, 'Resume', 'The water is waiting'], ['settings', GEAR, 'Controls & Settings', 'Keys, camera, invert, rumble'], ['log', COMPASS, 'Explorer’s Log', 'Collectibles and landmarks'],
  ['trophies', TROPHY, 'Trophy Reef', 'Milestones, trails and crowns'], ['photo', CAMERA, 'Photo Mode', 'Stop time and frame the shot'], ['guide', BOOK, 'Field Guide', 'About the animal you are'],
  ['lab', FLASK, 'Creature Lab', 'Design an animal and be it'], ['travel', GLOBE, 'World & Era Travel', ''], ['map', PAD_ICON, 'Controller Map', 'Every button at a glance'],
  ['news', SPARKLE, 'What’s New', 'In version 13'], ['tutorial', LESSON, 'Replay Tutorial', 'Five quick steps'], ['worldmap', MAP_ICON, 'World Map', 'Eight seas, fifteen discoveries'],
  ['micro', LENS, 'Micro-Lens', 'Zoom from whatever is near you down to its atoms'],
  ['animals', PAW, 'Animals', 'Be any of them, or start young'],
];
const EXTRAS: [HubExtra, string, string][] = [['journal', JOURNAL, 'Journal'], ['mute', SOUND, 'Sound on'], ['god', GOD_ICON, 'God mode'], ['dark', DARK, 'Abyss'], ['boss', BEAST, 'Leviathan'],
  /* on a phone these have no button of their own on the screen */ ['ping', SONAR_ICON, 'Sonar ping'], ['feed', TALK, 'Wild feed'], ['scales', LADDER, 'Scales']];

/** The one place everything can be reached from. The sea waits while it is open. */
export class PauseHub {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onPick = (_: HubCard) => {}; onExtra = (_: HubExtra) => {}; /** Explore or Survival. */ readonly mode = new ModeSwitch(); onGesture = () => {}; /** What the sea outside is called, if it has a name of its own. */ place: () => string | null = () => null; private last = ''; private readonly account: HTMLElement;
  constructor(root: HTMLElement) {
    const e = this.el; e.id = 'pause-hub'; e.className = 'sheet hub'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Main menu');
    e.innerHTML = `<div class="sheet-card"><header><h2>ECHOTIDE</h2><p class="hub-who"></p><button class="close" aria-label="Close the menu">×</button></header><div class="hub-cards">${CARDS.map(([id, icon, t, d], i) => `<button class="hub-card" data-hub="${id}"${i ? '' : ' data-nav-first'}>${icon}<span><b>${t}</b><small>${d}</small></span>${id === 'log' ? '<em data-hub-pct>0%</em>' : ''}</button>`).join('')}</div><footer><div class="hub-extras">${EXTRAS.map(([id, icon, t]) => `<button data-extra="${id}">${icon}<span>${t}</span></button>`).join('')}</div></footer></div>`;
    const cards = e.querySelector('.hub-cards')!, saves = document.createElement('button'); saves.className = 'hub-card'; saves.dataset.hub = 'saves'; saves.innerHTML = `${DISK}<span><b>Saves & Slots</b><small>Keep this moment, or go back to one</small></span>`; /* a row of their own under the rest, so nothing anybody knows the way to has moved */ const account = document.createElement('button'); account.className = 'hub-card'; account.dataset.hub = 'account'; account.innerHTML = `${CLOUD}<span><b>Account & Cloud</b><small></small></span>`; this.account = account.querySelector('small')!; this.cloud(null); cards.append(this.mode.el, saves, account); const boss = e.querySelector<HTMLElement>('[data-extra=boss]'); if (boss) boss.dataset.navRight = '#hub-saves'; saves.id = 'hub-saves'; saves.dataset.navRight = '#hub-saves'; this.mode.el.querySelector<HTMLElement>('[data-mode=survival]')!.dataset.navRight = '#hub-saves'; /* left and right stay on the row shared by the Micro-Lens, Animals and Account */ const micro=cards.querySelector<HTMLElement>('[data-hub=micro]')!, animals=cards.querySelector<HTMLElement>('[data-hub=animals]')!; micro.dataset.navRightWide='[data-hub=animals]'; animals.dataset.navLeftWide='[data-hub=micro]'; animals.dataset.navRightWide='[data-hub=account]'; account.dataset.navLeftWide='[data-hub=animals]';
    for (const [id, icon, t, d] of [['quests', FLAG, 'Quest Board', 'Quests and badges'], ['levels', MEDAL, 'Creature Levels', 'How strong is each animal?'], ['den', HOME, 'Home Den', 'A little place that is yours'], ['microbe', MICROBE_ICON.bacterium, 'Microbe Mode', 'Become a bacterium inside a living animal']]) { const b = document.createElement('button'); b.className = 'hub-card pg'; b.dataset.hub = id; b.innerHTML = `${icon}<span><b>${t}</b><small>${d}</small></span>${id === 'quests' ? '<em data-hub-ready hidden>Ready!</em>' : ''}`; cards.append(b); } this.mode.onGesture = () => this.onGesture();
    /* what has not been tried yet says so, until it has or until it is sent away */ const news: [HubCard, () => boolean][] = [['news', () => updates.any], ...([['micro', 'microbe'], ['microbe', 'microbe'], ['lab', 'lab'], ['worldmap', 'travel']] as [HubCard, FeatureId][]).map(([c, f]): [HubCard, () => boolean] => [c, () => updates.isNew(f)])]; for (const [c] of news) { const t = document.createElement('em'); t.className = 'new-tag'; t.textContent = 'New'; t.dataset.new = c; cards.querySelector(`[data-hub=${c}]`)!.append(t); } const mark = () => { for (const [c, on] of news) cards.querySelector<HTMLElement>(`[data-new=${c}]`)!.hidden = !on(); }; updates.onChange(mark); mark();
    e.querySelector('footer')!.append(navHint()); const shut = () => { this.onGesture(); this.toggle(false); }; e.querySelector('.close')!.addEventListener('click', shut); e.addEventListener('pointerdown', (v) => { if (v.target === e) shut(); });
    for (const b of e.querySelectorAll<HTMLElement>('[data-hub]')) b.addEventListener('click', () => { this.onGesture(); this.onPick(b.dataset.hub as HubCard); }); for (const b of e.querySelectorAll<HTMLElement>('[data-extra]')) b.addEventListener('click', () => { this.onGesture(); this.onExtra(b.dataset.extra as HubExtra); }); root.append(e);
  }
  /** Who is signed in, if anyone is. */ cloud(username: string | null) { this.account.textContent = username ? `@${username} · Cloud saves on` : 'Sign in to save & play online'; }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; if (on) this.el.querySelector('.sheet-card')!.scrollTop = 0; this.el.classList.toggle('on', on); this.onToggle(on); }
  frame(o: { who: string; where: string; score: number; pct: number; muted: boolean; god: boolean; dark: boolean; ready: boolean }) {
    if (!this.open) return; o.where = this.place() ?? o.where; const key = JSON.stringify(o); if (key === this.last) return; this.last = key; const q = (s: string) => this.el.querySelector<HTMLElement>(s)!;
    q('.hub-who').textContent = `${o.who}, ${o.where}. ${o.score.toLocaleString('en')} points`; q('[data-hub-pct]').textContent = `${o.pct}%`; q('[data-hub-ready]').hidden = !o.ready; q('[data-hub=travel] small').textContent = `Now in ${o.where}`; q('[data-extra=mute] span').textContent = o.muted ? 'Sound off' : 'Sound on';
    for (const [k, on] of [['mute', o.muted], ['god', o.god], ['dark', o.dark]] as const) q(`[data-extra=${k}]`).setAttribute('aria-pressed', String(on));
  }
}
