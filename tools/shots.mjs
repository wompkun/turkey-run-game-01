// Takes the 4 screenshots with headless Chromium from the Playwright cache
// and converts them to JPEG (≤256 KiB each) with PIL.
// Run: node tools/shots.mjs
// Shots: 1-start (title), 2-play (mid-chase), 3-dodge (oven/knife), 4-end (escaped).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const here = fileURLToPath(new URL('..', import.meta.url));
const chrome = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const shots = [
  { name: '1-start.jpg', shot: 'start' },
  { name: '2-play.jpg', shot: 'play' },
  { name: '3-dodge.jpg', shot: 'dodge' },
  { name: '4-end.jpg', shot: 'end' },
];

async function waitForServer(port, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return true;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  return false;
}

const server = spawn(process.execPath, [join(here, 'tools', 'serve.mjs'), '--port', '8091'], {
  cwd: here, stdio: 'ignore',
});
try {
  if (!await waitForServer(8091)) throw new Error('server did not come up');
  for (const s of shots) {
    const png = `/tmp/gobble-${s.shot}.png`;
    const url = `http://127.0.0.1:8091/?shot=${s.shot}&seed=7`;
    execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      '--window-size=1280,720', '--force-device-scale-factor=1',
      '--virtual-time-budget=15000', `--screenshot=${png}`, url,
    ], { stdio: 'inherit', timeout: 120000 });
    // PNG -> JPEG quality 85, check the size cap.
    execFileSync('python3', ['-c',
      `from PIL import Image; im = Image.open(${JSON.stringify(png)}).convert('RGB'); ` +
      `im.save(${JSON.stringify(join(here, 'screenshots', s.name))}, 'JPEG', quality=85)`,
    ], { stdio: 'inherit' });
    const st = statSync(join(here, 'screenshots', s.name));
    console.log(`${s.name}: ${st.size} bytes ${st.size <= 262144 ? 'OK' : 'OVER 256 KiB!'}`);
  }
} finally {
  server.kill();
}
console.log('done');
