import { initDecision } from './decision.js?v=16';

let storage;
try { storage = window.localStorage; } catch { storage = null; }

const oldRoutes = ['#reading', '#reminders', '#judgment', '#tracking', '#breathing'];
function redirectOldRoute() {
  if (oldRoutes.includes(location.hash)) history.replaceState(history.state, '', '#decision');
}
window.addEventListener('hashchange', redirectOldRoute);
redirectOldRoute();
initDecision(storage);
