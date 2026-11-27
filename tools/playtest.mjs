// Headless play-test: loads the game in Chromium via CDP, presses keys,
// and checks the game actually plays with no console errors.
// Run: node tools/playtest.mjs  (Node 22+ has a built-in WebSocket client.)
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const PORT = 9222;

const server = spawn(process.execPath, ['tools/serve.mjs', '--port', '8092'], { stdio: 'ignore' });
const sleepMs = (ms) => sleep(ms);

async function waitForServer(tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const r = await fetch('http://127.0.0.1:8092/');
      if (r.ok) return true;
    } catch { /* not up */ }
    await sleepMs(250);
  }
  return false;
}

const errors = [];
let chrome;
try {
  if (!await waitForServer()) throw new Error('game server did not come up');
  chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--remote-debugging-port=${PORT}`, '--window-size=1280,720',
    'about:blank',
  ], { stdio: 'ignore' });
  await sleepMs(1500);
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const evals = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`exception: ${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description || ''}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(`eval failed: ${JSON.stringify(r.result.exceptionDetails)}`);
    return r.result?.result?.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:8092/' });
  await sleepMs(1500);
  evals.push(['title screen', await evaluate('window.__gobble?.screen')]);
  evals.push(['canvas size', await evaluate('[document.getElementById("game").width, document.getElementById("game").height].join("x")')]);
  // Start the game with Enter, run right for 3 seconds.
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }))`);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }))`);
  await sleepMs(3000);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }))`);
  evals.push(['screen after run', await evaluate('window.__gobble?.screen')]);
  evals.push(['player x', await evaluate('Math.round(window.__gobble?.player.x)')]);
  evals.push(['score', await evaluate('window.__gobble?.score')]);
  evals.push(['distance m', await evaluate('Math.floor(window.__gobble?.bestDistancePx / 6)')]);
  evals.push(['farmer state', await evaluate('window.__gobble?.farmer.state')]);
  // Sprint + hide + decoy keys, then pause and resume.
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))`);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }))`);
  await sleepMs(1200);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }))`);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }))`);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }))`);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))`);
  await sleepMs(300);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))`);
  evals.push(['player x after sprint', await evaluate('Math.round(window.__gobble?.player.x)')]);
  evals.push(['decoys left', await evaluate('window.__gobble?.mods.decoys')]);
  // Upgrade screen: force a day completion and pick an upgrade by click.
  await evaluate(`window.__gobble.player.x = window.__gobble.route.length - 60`);
  await sleepMs(500);
  evals.push(['screen after gate', await evaluate('window.__gobble?.screen')]);
  evals.push(['upgrade choices', await evaluate('window.__gobble?.upgradeChoices.length')]);
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' }))`);
  await sleepMs(300);
  evals.push(['screen after upgrade', await evaluate('window.__gobble?.screen')]);
  evals.push(['owned upgrades', await evaluate('window.__gobble?.ownedUpgrades.join(",")')]);
  ws.close();
  for (const [k, v] of evals) console.log(`${k}: ${v}`);
  console.log(errors.length === 0 ? 'CONSOLE ERRORS: none' : `CONSOLE ERRORS:\n${errors.join('\n')}`);
  const ok = evals.find(([k]) => k === 'screen after run')[1] === 'play'
    && evals.find(([k]) => k === 'player x')[1] > 200
    && evals.find(([k]) => k === 'screen after gate')[1] === 'upgrade'
    && evals.find(([k]) => k === 'screen after upgrade')[1] === 'play'
    && errors.length === 0;
  console.log(ok ? 'PLAYTEST: PASS' : 'PLAYTEST: FAIL');
  process.exitCode = ok ? 0 : 1;
} finally {
  if (chrome) chrome.kill();
  server.kill();
}
