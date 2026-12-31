import './learned-ai.css';
import { learnedAI } from './LearnedAIController';
import type { LearnedAIState } from './types';

const BLURB = 'Neural pod hunting, schooling & chase (ONNX WASM)', BADGE: Record<LearnedAIState, string> = { off: 'Off', loading: 'Loading', active: 'Active', fallback: 'Fallback' };

/** The row in the settings: a switch like the others, and what has become of it. */
export class LearnedAISwitch {
  readonly el = document.createElement('button'); onGesture = () => {};
  constructor() {
    const e = this.el; e.className = 'set-row set-switch lai'; e.dataset.ai = 'learned'; e.setAttribute('role', 'switch'); e.innerHTML = '<span><b>Learned creature AI (beta)<em class="lai-badge"></em></b><small></small></span><i></i>';
    e.addEventListener('click', () => { this.onGesture(); learnedAI.setEnabled(!learnedAI.enabled); }); learnedAI.onChange(() => this.sync()); this.sync();
  }
  private sync() {
    const e = this.el, s = learnedAI.status, b = e.querySelector<HTMLElement>('.lai-badge')!; e.setAttribute('aria-checked', String(s.enabled)); b.textContent = BADGE[s.state]; b.dataset.state = s.state;
    e.querySelector('small')!.textContent = s.state === 'fallback' ? `Classic AI is in charge. ${s.fallbackReason}` : BLURB;
  }
}
