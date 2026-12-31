/** Everything one player can say to another. The server knows only these ids and passes nothing else on, so there is no way to type to anybody. */
export const QUICK_CHAT = [
  { id: 'ahoy', text: 'Ahoy!', icon: '👋' },
  { id: 'follow', text: 'Follow me!', icon: '🐬' },
  { id: 'hunt', text: 'Let’s hunt!', icon: '🦈' },
  { id: 'wonder', text: 'Look at this wonder!', icon: '✨' },
  { id: 'awesome', text: 'Awesome!', icon: '🤩' },
  { id: 'watchout', text: 'Watch out!', icon: '⚠️' },
  { id: 'race', text: 'Want to race?', icon: '🏁' },
  { id: 'dive', text: 'Let’s dive deep!', icon: '🌊' },
  { id: 'jump', text: 'Big jump!', icon: '💦' },
  { id: 'podup', text: 'Pod up!', icon: '🐳' },
  { id: 'cool', text: 'So cool!', icon: '😎' },
  { id: 'bye', text: 'Bye for now!', icon: '🐚' },
] as const;
export type QuickChatId = (typeof QUICK_CHAT)[number]['id'];
export type QuickChat = (typeof QUICK_CHAT)[number];
const BY_ID: ReadonlyMap<string, QuickChat> = new Map(QUICK_CHAT.map((q) => [q.id, q]));
/** @returns the phrase, or null for anything that is not exactly one of them. */
export const quickChat = (id: unknown): QuickChat | null => (typeof id === 'string' ? BY_ID.get(id) ?? null : null);
