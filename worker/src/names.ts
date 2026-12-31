/** Never allowed, wherever in a name they turn up. Only words that no ordinary word contains belong here. */
const ANYWHERE = ['fuck', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'bastard', 'penis', 'vagina', 'porn', 'dildo', 'asshole', 'jizz', 'retard', 'hitler', 'nazi', 'blowjob', 'handjob', 'tranny', 'twat', 'wetback', 'pussy', 'cocksuck', 'dickhead', 'masturb', 'orgasm', 'molest', 'killyourself', 'bullshit'];
/** Not allowed as a word of their own, but fine inside another: shell, bass, grape, raccoon, torpedo, peacock, titan. */
const ALONE = ['fuk', 'ass', 'asses', 'arse', 'shit', 'shits', 'shitty', 'cum', 'tit', 'tits', 'titty', 'boob', 'boobs', 'boobies', 'cock', 'cocks', 'dick', 'dicks', 'prick', 'anal', 'anus', 'sex', 'sexy', 'rape', 'raped', 'raper', 'rapist', 'hell', 'damn', 'crap', 'piss', 'fag', 'fags', 'homo', 'dyke', 'dykes', 'kike', 'kikes', 'spic', 'spics', 'chink', 'chinks', 'gook', 'gooks', 'coon', 'coons', 'paki', 'pakis', 'negro', 'pedo', 'pedos', 'pedophile', 'wank', 'wanker', 'boner', 'hoe', 'hoes', 'thot', 'kkk', 'suicide', 'kys', 'stfu', 'milf', 'nude', 'nudes', 'hentai'];

const LEET: Record<string, string> = { '0': 'o', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g' };
/** Digits as the letters they stand in for; a 1 may be an i or an l. */
const plain = (s: string, one: 'i' | 'l') => s.toLowerCase().replace(/\d/g, (d) => (d === '1' ? one : LEET[d] ?? d));
/** Any letter may be drawn out, and a double one has to be at least double: `fuuuck` is caught and `Nigeria` is not. */
const stretched = (w: string) => w.replace(/(.)\1*/g, (run, c: string) => (run.length > 1 ? `${c}{${run.length},}` : `${c}+`));

const anywhere = new RegExp(ANYWHERE.map(stretched).join('|'));
const alone = new RegExp(`^(?:${ALONE.map(stretched).join('|')})$`);
/** Joined up it is only rude if the word before does not end in "sh": fish_it, push_it and crash_it are fine. */
const joined = /(?:^|[^aiu])s+h+i+t+/;

export function isRude(name: string) {
  const words = name.split(/_+|(?<=[a-z])(?=[A-Z])/).filter(Boolean);
  // s_h_i_t: letters set apart are read together
  const spelled = name.split(/_+/).filter((w) => w.length === 1).join('');
  return (['i', 'l'] as const).some((one) => {
    const whole = plain(name.replace(/_/g, ''), one);
    if (anywhere.test(whole) || joined.test(whole)) return true;
    return [...words, name.replace(/_/g, ''), spelled].some((w) =>
      /[a-z]/i.test(w) && (alone.test(plain(w, one)) || alone.test(plain(w.replace(/^\d+|\d+$/g, ''), one))));
  });
}

export const USERNAME = /^[a-zA-Z0-9_]{3,16}$/;
