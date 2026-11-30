import { suspendReading, refreshReading } from './app.js?v=17';
import { initDecision } from './decision.js?v=17';

let storage;
try { storage = window.localStorage; } catch { storage = null; }
const decision = initDecision(storage);
const readingPanel = document.getElementById('reading-panel');
const decisionPanel = document.getElementById('decision-panel');
const nav = document.querySelector('.utility-nav');
const links = document.querySelectorAll('[data-mode]');
const skipLink = document.querySelector('.skip-link');
const oldRoutes = ['#reminders', '#judgment', '#tracking', '#breathing'];
let current;

function route() {
  if (oldRoutes.includes(location.hash)) history.replaceState(history.state, '', '#decision');
  const mode = ['#reading', '#trainer'].includes(location.hash) ? 'reading' : 'decision';
  if (mode === current) return;
  if (current === 'reading') suspendReading();
  if (current === 'decision') decision.suspend();

  const reading = mode === 'reading';
  readingPanel.hidden = !reading;
  decisionPanel.hidden = reading;
  nav.hidden = !reading;
  for (const link of links) {
    if (link.dataset.mode === mode) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  skipLink.href = reading ? '#trainer' : '#decision-stage';
  document.title = '瞬读 blink · ' + (reading ? '瞬读默念' : '字与颜色');
  if (current) window.scrollTo(0, 0);
  current = mode;
  if (reading) refreshReading();
  else decision.show();
}

window.addEventListener('hashchange', route);
route();
