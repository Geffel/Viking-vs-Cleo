const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const pageCopy = {
  overview: ['Serveröversikt', 'Din arena. Under kontroll.'],
  releases: ['Uppdateringar', 'Välj när nästa version går live.'],
  performance: ['Prestanda', 'Testa, mät och följ serverns kapacitet.'],
  logs: ['Serverloggar', 'Följ vad som händer, rad för rad.'],
};
let model = { state: null, logs: [], connected: false, loading: false, selectedRoot: null };
let pending = false;
let toggleIntent = null;
let page = 'overview';
const text = (selector, value) => { $(selector).textContent = value; };
const visible = (selector, yes) => { $(selector).hidden = !yes; };
const basename = (value) => value?.split(/[\\/]/).filter(Boolean).at(-1) || 'Serverinstallation';
const clock = (value) => new Date(value).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
function uptime(start) {
  if (!start) return '—';
  const seconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
  return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function notice(message) { text('#notice-copy', message); visible('#notice', Boolean(message)); }
function renderResources() {
  const resources = model.state?.resources;
  const number = (value) => Number.isFinite(value) ? value.toLocaleString('sv-SE', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : null;
  text('#metric-cpu', number(resources?.cpuPercent) === null ? '—' : `${number(resources.cpuPercent)} %`);
  text('#metric-memory', number(resources?.memoryBytes) === null ? '—' : `${number(resources.memoryBytes / 1000000)} MB`);
  text('#metric-network', number(resources?.receivedBytesPerSecond) === null ? '—'
    : `↓ ${number(resources.receivedBytesPerSecond / 1000)} · ↑ ${number(resources.sentBytesPerSecond / 1000)}`);
  const messages = {
    stopped: 'Starta servern för att se resursanvändning.',
    paused: 'Mätningen vilar medan fönstret är minimerat eller dolt.',
    sampling: 'Samlar färska mätvärden…',
    live: resources?.cpuPercent === null ? 'RAM visas nu. CPU och nätverk visas efter nästa mätning.' : 'Spelserverns användning · Uppdateras varannan sekund när fönstret visas.',
    unsupported: 'Den här serverversionen saknar resursmätning. Uppdatera spelservern för att visa värden.',
    unavailable: 'Mätvärden kunde inte hämtas. Dölj och visa fönstret igen för ett nytt försök.',
  };
  text('#resource-status', messages[resources?.status] || messages.stopped);
}
function navigate(next) {
  if (!pageCopy[next]) return;
  page = next;
  for (const section of $$('[data-view]')) section.hidden = section.dataset.view !== page;
  for (const button of $$('[data-page]')) {
    const active = button.dataset.page === page;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  }
  text('#page-title', pageCopy[page][0]);
  text('#page-description', pageCopy[page][1]);
  render();
}

const operationNames = {
  start: 'Startar servern och kontrollerar anslutningen…', stop: 'Sparar statistik och stänger servern…',
  restart: 'Sparar och startar om servern…', update: 'Förbereder och installerar releasen. Följ arbetet i loggen.',
  check: 'Kontrollerar GitHub Releases…', perf: 'Startar prestandatestet…', 'perf-stop': 'Stänger testservern…',
  benchmark: 'Mäter serverns prestanda. Resultatet visas i loggen…', install: 'Installerar serverns beroenden…',
  recover: 'Återställer kod från säkerhetskopian…', quit: 'Sparar och avslutar…',
};
function render() {
  const s = model.state;
  const blocked = pending || model.loading || s?.busy;
  const connected = model.connected && Boolean(s);
  const running = Boolean(s?.running);
  const performance = Boolean(s?.performance?.running);
  const recovery = Boolean(s?.pending);
  visible('#welcome', !connected);
  visible('#server-panel', connected);
  visible('#reconnect', Boolean(model.selectedRoot) && !connected);
  text('#select-folder span', model.selectedRoot ? 'Byt serverkatalog' : 'Välj serverkatalog');
  $('#select-folder').disabled = Boolean(blocked || running || performance);
  $('#welcome-select').disabled = Boolean(blocked);
  $('#reconnect').disabled = Boolean(blocked);
  text('#sidebar-root', basename(s?.root || model.selectedRoot));
  $('#sidebar-root').title = s?.root || model.selectedRoot || '';
  text('#connection-label', connected ? 'Installation ansluten' : 'Ingen anslutning');
  $('#connection-dot').classList.toggle('green', connected);
  $('#connection-pill').classList.toggle('live', connected);
  text('#connection-text', connected ? basename(s.root) : 'Välj installation');
  text('#app-version', `v${model.version || '0.1.0'} · WINDOWS`);
  text('#server-status', s?.ready ? 'Servern är igång' : running ? 'Startar / stänger' : 'Servern är stoppad');
  text('#server-status-copy', s?.ready ? 'Arenan är öppen för spelare på ditt nätverk.' : running ? 'Väntar på bekräftelse från serverprocessen.' : 'Starta servern när det är dags att spela.');
  $('#server-light').classList.toggle('running', Boolean(s?.ready));
  text('#server-pid', s?.pid ? `PID ${s.pid}` : 'OFFLINE');
  text('#metric-port', s?.port ?? '—');
  text('#metric-uptime', uptime(s?.startedAt));
  text('#metric-version', s?.release.current || 'Ej versionsmärkt');
  text('#metric-release-note', s?.release.current?.startsWith('Git ') ? 'Git-installation' : 'GitHub Releases');
  renderResources();
  text('#data-path', s?.dataDir || 'Ingen server vald');
  $('#data-path').title = s?.dataDir || '';
  text('#overview-release', s?.release.error ? 'Kontrollen misslyckades. Se Uppdateringar för detaljer.'
    : s?.release.available ? `${s.release.latest} finns att installera.` : s?.release.reason || 'Kontrollera GitHub för att se om en ny version finns.');
  text('#installed-version', s?.release.current || '—');
  text('#latest-version', s?.release.latest || (s?.release.checkedAt ? 'Ingen release' : 'Ej kontrollerad'));
  text('#release-status', s?.release.error || s?.release.reason || (connected ? 'Sök efter en ny publicerad version.' : 'Anslut en server för att kontrollera uppdateringar.'));
  text('#last-checked', s?.release.checkedAt ? `Kontrollerad ${clock(s.release.checkedAt)}` : '');
  visible('#release-dot', Boolean(s?.release.available));
  $('#watch-toggle').checked = toggleIntent?.key === 'watch' ? toggleIntent.value : Boolean(s?.watch);
  $('#auto-toggle').checked = toggleIntent?.key === 'auto' ? toggleIntent.value : Boolean(s?.autoUpdate);
  $('#watch-toggle').disabled = !connected || blocked;
  $('#auto-toggle').disabled = !connected || blocked || recovery;
  text('#repository', s?.repository || 'Ingen server vald');
  text('#runtime-label', connected ? `NODE ${s.runtime} · LOKAL SERVERHANTERING` : 'LOKAL SERVERHANTERING');
  text('#nightly-label', connected ? (s.nightlyRestart ? `NATTLIG OMSTART ${s.nightlyRestart}` : 'NATTLIG OMSTART AV') : 'Spara. Uppdatera. Spela.');
  if (document.activeElement !== $('#restart-time')) $('#restart-time').value = s?.nightlyRestart || '';
  $('#restart-time').disabled = !connected || blocked;
  $('#save-schedule').disabled = !connected || blocked || !/^([01]\d|2[0-3]):[0-5]\d$/.test($('#restart-time').value);
  $('#disable-schedule').disabled = !connected || blocked || !s?.nightlyRestart;
  text('#performance-status', performance ? `Testservern kör på port ${s.performance.port || '…'}` : 'Testservern är stoppad');
  visible('#busy-banner', Boolean(blocked));
  text('#busy-copy', model.loading ? 'Ansluter till serverinstallationen…' : operationNames[s?.operation] || 'Arbetar…');
  visible('#recovery-banner', recovery);
  text('#recovery-copy', recovery ? (s.pending.phase === 'activating' ? 'Aktivering avbröts. Läs återställningsguiden innan servern startas.' : `Avbruten uppdatering: ${s.pending.phase}. Återställ innan servern startas.`) : '');
  visible('#dependencies', connected && !s.dependenciesReady && page !== 'logs');

  for (const button of $$('[data-command]')) {
    const command = button.dataset.command;
    let enabled = connected && !blocked;
    if (['start', 'restart', 'update', 'perf', 'benchmark', 'install'].includes(command) && recovery) enabled = false;
    if (command === 'start') enabled &&= !running && s.dependenciesReady;
    if (['stop', 'restart'].includes(command)) enabled &&= running;
    if (command === 'update') enabled &&= s.release.available && !performance;
    if (command === 'perf') enabled &&= s.dependenciesReady;
    if (command === 'perf-stop') enabled &&= performance;
    if (command === 'install') enabled &&= !running && !performance;
    if (command === 'recover') enabled &&= recovery && !running && !performance && s.pending.phase !== 'activating';
    button.disabled = !enabled;
  }
  for (const button of $$('[data-open]')) {
    const kind = button.dataset.open;
    button.disabled = kind !== 'help' && (!connected || (kind === 'game' && !s?.ready));
  }
  renderLogs();
}

function logLine(entry, recent = false) {
  const row = document.createElement('div');
  row.className = recent ? 'recent-line' : `log-line${/FEL:|Serverfel|misslyckades/i.test(entry.message) ? ' error' : ''}`;
  const time = document.createElement('time');
  time.textContent = clock(entry.time);
  const message = document.createElement('span');
  message.textContent = entry.message.replace(/^\[[\d\s\-:/]+\]\s*/, '');
  row.append(time, message);
  return row;
}
function renderLogs() {
  const recent = $('#recent-log');
  recent.replaceChildren();
  if (!model.logs.length) {
    const empty = document.createElement('p'); empty.className = 'muted';
    empty.textContent = 'Aktivitet visas när du ansluter en server.'; recent.append(empty);
  } else for (const entry of model.logs.slice(-3).reverse()) recent.append(logLine(entry, true));
  const output = $('#log-output');
  const previous = output.scrollTop;
  const filter = $('#log-filter').value.toLocaleLowerCase('sv-SE');
  output.replaceChildren();
  const entries = model.logs.filter((entry) => entry.message.toLocaleLowerCase('sv-SE').includes(filter));
  for (const entry of entries) output.append(logLine(entry));
  if (!entries.length) { const empty = document.createElement('p'); empty.className = 'muted'; empty.textContent = filter ? 'Inga händelser matchar filtret.' : 'Loggen är tom. Välj en serverkatalog för att börja.'; output.append(empty); }
  text('#log-count', `${entries.length} händelser`);
  output.scrollTop = $('#autoscroll').checked ? output.scrollHeight : previous;
}

async function action(name, payload) {
  if (pending) return;
  pending = true;
  if (name === 'command' && /^(watch|auto) (on|off)$/.test(payload)) {
    const [key, value] = payload.split(' ');
    toggleIntent = { key, value: value === 'on' };
  }
  notice('');
  render();
  try {
    model = await window.manager.invoke(name, payload);
    if (name === 'command' && payload === 'benchmark') navigate('logs');
  } catch (error) { notice(error.message); }
  finally { pending = false; toggleIntent = null; render(); }
}

for (const button of $$('[data-page]')) button.addEventListener('click', () => navigate(button.dataset.page));
for (const button of $$('[data-page-link]')) button.addEventListener('click', () => navigate(button.dataset.pageLink));
for (const button of $$('[data-command]')) button.addEventListener('click', () => {
  if (button.dataset.command === 'benchmark') navigate('logs');
  void action('command', button.dataset.command);
});
for (const button of $$('[data-open]')) button.addEventListener('click', () => { void action('open', button.dataset.open); });
$('#select-folder').addEventListener('click', () => { void action('select'); });
$('#welcome-select').addEventListener('click', () => { void action('select'); });
$('#reconnect').addEventListener('click', () => { void action('connect'); });
$('#dismiss-notice').addEventListener('click', () => notice(''));
$('#watch-toggle').addEventListener('change', () => { void action('command', `watch ${$('#watch-toggle').checked ? 'on' : 'off'}`); });
$('#auto-toggle').addEventListener('change', () => { void action('command', `auto ${$('#auto-toggle').checked ? 'on' : 'off'}`); });
$('#save-schedule').addEventListener('click', () => { void action('command', `schedule ${$('#restart-time').value}`); });
$('#disable-schedule').addEventListener('click', () => { void action('command', 'schedule off'); });
$('#restart-time').addEventListener('input', () => render());
$('#log-filter').addEventListener('input', renderLogs);
$('#autoscroll').addEventListener('change', renderLogs);
window.manager.subscribe((event) => {
  if (event.type === 'resources') {
    if (model.state) model.state.resources = event.resources;
    renderResources();
  }
  if (event.type === 'snapshot') {
    if (event.snapshot.state?.lastError && event.snapshot.state.lastError !== model.state?.lastError) notice(event.snapshot.state.lastError);
    model = event.snapshot;
    render();
  }
  if (event.type === 'notice') notice(event.message);
  if (event.type === 'log') {
    model.logs = [...model.logs, event.entry].slice(-500);
    renderLogs();
  }
});
setInterval(() => { if (model.state?.startedAt) text('#metric-uptime', uptime(model.state.startedAt)); }, 1000);
void window.manager.invoke('snapshot').then((value) => { model = value; render(); }).catch((error) => notice(error.message));
