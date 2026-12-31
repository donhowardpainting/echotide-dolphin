/** What the server says when the answer is no, put the way we would say it to a child. The server's own words are left as they are: this only changes how they are shown. */
const SAFE = 'Everything is still safe on this device.', MUDDLED = 'Hmm, the cloud got a little muddled. Please try again soon.';
const KIND: ReadonlyMap<string, string> = new Map([
  ['That username and password do not match.', 'Hmm, that username and password don’t match. Want to try again, or use your recovery code?'],
  ['That username and recovery code do not match.', 'Hmm, that username and recovery code don’t match. Take another look at the code you saved, and try again.'],
  ['That username is taken. Try another.', 'Somebody is already using that username. Can you think of another one?'],
  ['Please pick a friendlier username.', 'Let’s pick a friendlier username. What else could you be called?'],
  ['Usernames are 3 to 16 letters, numbers or _.', 'Usernames need 3 to 16 letters, numbers or _, with no spaces. Want to try another?'],
  ['Passwords are 6 to 128 characters.', 'Passwords need 6 to 128 letters, numbers or symbols. Want to try another?'],
  ['Please sign in again.', 'It’s time to sign in again. Your saves are still on this device.'],
  ['Something went wrong. Please try again.', 'Oh no, something went wrong on our side. It isn’t your fault. Please try again.'],
  ['That is too much data to send at once.', `Your saves are too big to send to the cloud in one go. ${SAFE}`],
  ['That request could not be read.', MUDDLED], ['There is nothing here.', MUDDLED], ['That cannot be done here.', MUDDLED], ['There is no such slot.', MUDDLED],
]);

/** @returns the kind way to say it, or the server's own words if they are new to us. */
export function kindly(said: string): string {
  const known = KIND.get(said); if (known) return known;
  const many = /^Too many (.+)\. Try again in (\d+) (minutes?)\.$/.exec(said); if (many) return `${many[1].startsWith('new accounts') ? 'Lots of new accounts were just made from here.' : 'That was a lot of tries!'} Let’s take a little break. You can try again in ${many[2]} ${many[3]}.`;
  if (said.startsWith('Those saves could not be kept')) return said.includes('damaged') ? 'Something in your saves looks damaged, so the cloud couldn’t keep them this time. Nothing on this device was changed.' : `The cloud couldn’t keep your saves this time. ${SAFE}`;
  return said;
}
