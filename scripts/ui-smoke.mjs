#!/usr/bin/env node
/**
 * Zero-dependency headless browser UI smoke test (DESIGN_SYSTEM §9 & DS-11).
 * Serves `dist/` locally on an ephemeral port and drives Edge/Chrome via CDP to verify:
 *  - Zero uncaught exceptions or console errors across Tablet and Phone (down to 360px)
 *  - Zero horizontal overflow across core views (Dashboard, Calendar, To-dos, Shopping, Timer, Meds, Settings)
 *  - Touch targets >= 44px across the shared frame and settings tabs
 *  - Active tab after resize, long names, compact actions and sheet focus
 *  - Opaque dialog surface (`--sheet`) even in glass themes (`aurora` dark)
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const DIST_DIR = resolve(process.cwd(), 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function findBrowser() {
  const candidates = [
    process.env.CHROME_BIN,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

function startStaticServer() {
  return new Promise((resolveServer, reject) => {
    const server = createServer((req, res) => {
      const rawUrl = (req.url ?? '/').split('?')[0];
      // Support /demo/ route just like production PWA by serving index.html
      let rel = rawUrl.replace(/^\/demo(?=\/|$)/, '') || '/';
      if (rel === '/') rel = '/index.html';
      let filePath = join(DIST_DIR, rel);
      if (!filePath.startsWith(DIST_DIR) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = join(DIST_DIR, 'index.html');
      }
      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
      res.end(readFileSync(filePath));
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, port: addr.port });
    });
  });
}

function launchBrowser(bin, userDataDir) {
  return new Promise((resolveBrowser, reject) => {
    const proc = spawn(
      bin,
      [
        '--headless=new',
        '--remote-debugging-port=0',
        // A Windows Edge relaunch detaches the DevTools stderr pipe.
        '--edge-skip-compat-layer-relaunch',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-background-networking',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
    );

    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Timed out waiting for DevTools WebSocket. stderr:\n${stderr}`));
    }, 15_000);

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolveBrowser({ proc, wsUrl: match[1] });
      }
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (!stderr.includes('DevTools listening on')) {
        reject(new Error(`Browser exited early (code ${code}). stderr:\n${stderr}`));
      }
    });
  });
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${msg.error.code}: ${msg.error.message}`));
      else p.resolve(msg.result);
    } else if (msg.method) {
      const fns = listeners.get(msg.method);
      if (fns) for (const fn of fns) fn(msg.params, msg.sessionId);
    }
  });

  return {
    send(method, params = {}, sessionId) {
      const id = nextId++;
      return new Promise((resolveMsg, rejectMsg) => {
        pending.set(id, { resolve: resolveMsg, reject: rejectMsg });
        const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
        ws.send(JSON.stringify(payload));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method).add(fn);
    },
    close() {
      ws.close();
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(cdp, sessionId, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (res.exceptionDetails) {
    throw new Error(`Page eval error: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description ?? ''}`);
  }
  return res.result?.value;
}

async function checkFrame(cdp, sessionId, cfg, mod) {
  const evaluate = (source) =>
    evalJs(
      cdp,
      sessionId,
      `(async () => {
    const find = (selector) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error('Missing ' + selector);
      return el;
    };
    const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const click = async selector => { find(selector).click(); await paint(); };
    ${source}
  })()`,
    );
  const resize = async (width, height) => {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, mobile: cfg.mobile, deviceScaleFactor: 1 }, sessionId);
    await evaluate('await paint()');
  };
  if (mod === 'shopping') {
    await evaluate(`
      const state = () => JSON.parse(localStorage.getItem('fc.shopping')).list;
      await click('.shop-clear-btn');
      await click('.confirm-actions .danger');
      if (state().length !== 1 || state()[0].itemId !== 'ext:flatshare:missing')
        throw new Error('Clearing removed an unavailable shopping item');
      await click('.app-toast-action button');
      if (state().length !== 2) throw new Error('Shopping undo failed');
      if (innerWidth <= 760) await click('.shop-switch button:last-child');
      await click('.module-nav [data-module="dashboard"]');
      for (let i=0;i<80 && !document.querySelector('.dw-shop-item[aria-hidden="false"]');i++) await paint();
      const item = find('.dw-shop-item[aria-hidden="false"]');
      if(item.offsetHeight < 44 || !item.ariaLabel.includes('2')) throw new Error('Missing shopping quantity or small target');
      await click('.dw-shop .dw-head');
      for (let i=0;i<80 && !document.querySelector('.shop-list');i++) await paint();
      if (!find('.shop-list').offsetWidth || state().length !== 2) throw new Error('Widget did not open the shopping list');
    `);
  }
  if (mod === 'timer') {
    await evaluate(`
      const state = () => JSON.parse(localStorage.getItem('fc.timer')||'{"activeTimers":[],"sessions":[]}');
      const svg = find('.tm-disc svg'), box = svg.getBoundingClientRect();
      svg.setPointerCapture=()=>{};
      const send=(type,min)=>{const a=min/60*Math.PI*2,r=box.width*0.4;svg.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,button:0,clientX:box.left+box.width/2+Math.sin(a)*r,clientY:box.top+box.height/2-Math.cos(a)*r}))};
      send('pointerdown',15);send('pointermove',20);await paint();
      if(state().activeTimers.length) throw new Error('Timer started before the disc was let go');
      send('pointerup',20);await paint();await paint();
      if(state().activeTimers.length) throw new Error('Letting the disc go must only set the time');
      await click('.tm-go');await paint();
      if(state().activeTimers.length!==1||state().activeTimers[0].totalSec!==1200) throw new Error('Start did not use the 20 minutes that were set');
      for(const el of document.querySelectorAll('.tm-controls button,.tm-hub')){
        const r=el.getBoundingClientRect();
        if(r.width<44||r.height<44||r.bottom>innerHeight+1||r.top<0) throw new Error('Timer action too small or out of view: '+el.textContent);
      }
      const running=state().activeTimers[0].id;
      await click('.tm-quick');
      if(state().activeTimers[0].id!==running) throw new Error('A quick start replaced the running timer without asking');
      await click('.confirm-actions .danger');
      if(state().activeTimers.length!==1||state().activeTimers[0].id===running) throw new Error('Replacing the timer failed');
      await click('.tm-cancel');
      if(state().activeTimers.length) throw new Error('Cancelling failed');
      await click('.app-toast-action button');
      if(state().activeTimers.length!==1) throw new Error('Undo of cancelling failed');
      await click('.tm-cancel');
    `);
  }
  if (mod === 'cycle') {
    await evaluate(`
      if(document.querySelector('.cyc-rings')) throw new Error('Cycle data visible before a profile was chosen');
      const logs=()=>JSON.parse(localStorage.getItem('fc.cycle')||'{"logs":[]}').logs;
      for(let i=0;i<120&&!document.querySelector('.cyc-private-card');i++) await paint();
      await click('.cyc-private-card');
      const drop=find('.cyc-drop');
      drop.setPointerCapture=()=>{};
      const box=drop.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
      const send=(type,dy)=>drop.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,button:0,clientX:x,clientY:y-dy}));
      send('pointerdown',0);send('pointermove',4);send('pointermove',72);await paint();
      if(logs().length) throw new Error('The drop saved before it was let go');
      send('pointerup',72);await paint();
      if(logs().length!==1||logs()[0].flow!=='medium') throw new Error('Pulling the drop did not record the bleeding');
      if(document.querySelectorAll('.cyc-ring').length!==1) throw new Error('First start does not form a ring');
      await click('.app-toast-action button');
      if(logs().length||document.querySelector('.cyc-ring')) throw new Error('Undo keeps the recorded bleeding');
      const small=[...document.querySelectorAll('.cyc-mod button')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
      if(small.length) throw new Error('Small cycle touch target: '+small[0].textContent);
      const scroll=find('.cyc-scroll');
      if(scroll.scrollWidth>scroll.clientWidth+1) throw new Error('Cycle view wider than its viewport');
    `);
  }
  if (mod === 'health') {
    await evaluate(`
      const state=()=>JSON.parse(localStorage.getItem('fc.health'));
      const teeth=()=>state().checkups.find(c=>c.id==='teeth');
      const area=find('.hlth-mod');
      if(area.textContent.includes('Geheimer')) throw new Error('A private entry shows its title on the start page');
      const fits=()=>{
        const scroll=find('.hlth-scroll');
        if(scroll.scrollWidth>scroll.clientWidth+1) throw new Error('Health view wider than its viewport');
        const small=[...scroll.querySelectorAll('button,a,.switch')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
        if(small.length) throw new Error('Small health touch target: '+(small[0].textContent||small[0].className));
      };
      await click('.hlth-item .hlth-row');
      if(!document.querySelector('.hlth-family .hlth-dot.on')) throw new Error('The figure does not answer the row');
      fits();
      await click('.hlth-family > button');
      if(!find('.hlth-blood').textContent.includes('A+')) throw new Error('Blood type missing in the own area');
      fits();
      const due=teeth().dueDate;
      await click('.hlth-say .hlth-actions .btn:not(.primary)');
      find('.hlth-sheet form').requestSubmit();
      await new Promise(r=>setTimeout(r,700));
      if(teeth().dueDate===due||teeth().visits?.length!==1) throw new Error('A visit does not count on');
      await click('.app-toast-action button');
      if(teeth().dueDate!==due||teeth().visits?.length) throw new Error('Undo keeps the visit');
    `);
  }
  if (mod === 'weather') {
    await evaluate(`
      const board=find('.wx-scroll');
      if(board.scrollWidth>board.clientWidth+1) throw new Error('Weather board wider than its viewport');
      const days=[...document.querySelectorAll('.wx-wd')];
      const summaries=[...document.querySelectorAll('.wx-summary')];
      if(days.length!==7||summaries.length!==6)throw new Error('Missing forecast days or cards');
      if(summaries.some(card=>!card.querySelector('.wx-tile-head > .wx-summary-name:first-child')))throw new Error('Weather card must start with its title');
      const headOffsets=summaries.map(card=>card.querySelector('.wx-tile-head').getBoundingClientRect().top-card.getBoundingClientRect().top);
      if(Math.max(...headOffsets)-Math.min(...headOffsets)>1)throw new Error('Misaligned weather headers without air quality data');
      if(Math.min(...[...days,...summaries,find('.wx-tl-col')].map(e=>Math.min(e.offsetWidth,e.offsetHeight)))<44)throw new Error('Small weather touch target');
      if(days[1].getBoundingClientRect().bottom>board.getBoundingClientRect().bottom)throw new Error('Tomorrow not in the first viewport');
      if(innerWidth>=1180&&board.scrollHeight>board.clientHeight+1)throw new Error('Weather board exceeds tablet viewport');
      days[1].click();await paint();
      if(!find('.wx-tiles').getAttribute('aria-label').includes('Morgen')||!find('.wx-summary.wx-tile-precip').textContent.includes('0,0')) throw new Error('Weather date mismatch');
      await click('.wx-summary.wx-tile-wind');
      find('dialog .wx-tile-wind .wx-tile-head > h3:first-child');
      await click('.wx-detail-head button');
      await click('.wx-now-reset');
      const nowText=find('.wx-now-read').innerText,cardHeight=find('.wx-now').offsetHeight;
      document.querySelectorAll('.wx-tl-col')[3].click();await paint();
      if(find('.wx-now-read').innerText===nowText||!find('.wx-now-reset').matches('.back'))throw new Error('Weather window does not follow the chosen hour');
      if(find('.wx-now').offsetHeight!==cardHeight)throw new Error('Weather window changes its height with the hour');
      await click('.wx-now-reset');
      if(find('.wx-now-read').innerText!==nowText)throw new Error('Weather window did not return to now');
      if(find('.wx-wd.on')!==days[0])throw new Error('Weather did not return to today');
    `);
  }
  if (mod === 'cleaning') {
    await evaluate(`
      const logs=()=>JSON.parse(localStorage.getItem('fc.cleaning')||'{"logs":[]}').logs;
      const row=find('.cl-row');
      row.setPointerCapture=()=>{};
      const box=row.getBoundingClientRect();
      const send=(type,part)=>row.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerId:7,button:0,clientX:box.left+box.width*part,clientY:box.top+box.height/2}));
      send('pointerdown',.05);send('pointermove',.3);send('pointerup',.3);await paint();
      if(document.querySelector('.cl-who')) throw new Error('A short wipe already finished the chore');
      send('pointerdown',.05);for(let x=.1;x<.95;x+=.1)send('pointermove',x);send('pointerup',.95);await paint();
      if(logs().length) throw new Error('Saved before anyone said who it was');
      await click('.cl-who-btn');
      for(let i=0;i<80&&!logs().length;i++) await paint();
      if(logs().length!==1||!document.querySelector('.cl-log')) throw new Error('Wiping did not complete the chore');
      await click('.app-toast-action button');
      if(logs().length||document.querySelector('.cl-log')) throw new Error('Undo keeps the completed chore');
      const small=[...document.querySelectorAll('.cl-mod button')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
      if(small.length) throw new Error('Small cleaning touch target: '+small[0].className);
      const scroll=find('.cl-scroll');
      if(scroll.scrollWidth>scroll.clientWidth+1) throw new Error('Cleaning view wider than its viewport');
    `);
  }
  if (mod === 'study') {
    await evaluate(`
      const wait=async test=>{for(let i=0;i<120&&!test();i++) await paint();if(!test()) throw new Error('Study timeout: '+test)};
      const store=()=>JSON.parse(localStorage.getItem('fc.study')).deadlines;
      const card=(id)=>document.querySelector('.std-due[data-id='+id+']');
      const head=()=>find('.std-head h2').textContent;
      const small=[...document.querySelectorAll('.std-mod button')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
      if(small.length) throw new Error('Small study touch target: '+small[0].className);
      const fits=()=>{const s=find('.std-scroll');if(s.scrollWidth>s.clientWidth+1) throw new Error('Study wider than the viewport')};
      fits();
      if(!document.querySelector('.std-crunch-line')?.textContent.includes('3 Sachen')) throw new Error('Tight weeks not named');
      const before=localStorage.getItem('fc.study');
      const start=head();
      const top=find('.std-strip').getBoundingClientRect().top;
      const seg=[...document.querySelectorAll('.member-seg')];
      if(seg.length){
        seg[2].click();
        await wait(()=>document.querySelector('.std-empty'));
        seg[0].click();
        await wait(()=>document.querySelector('.std-strip svg'));
      }
      const strip=find('.std-strip-track');
      strip.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
      await wait(()=>head()!==start);
      if(Math.abs(find('.std-strip').getBoundingClientRect().top-top)>1) throw new Error('The strip moves away while looking ahead');
      strip.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));
      await wait(()=>head()===start);
      card('algo').querySelector('.std-due-main').click();
      await wait(()=>card('algo')?.classList.contains('is-picked'));
      if(localStorage.getItem('fc.study')!==before) throw new Error('Looking ahead changed data');
      fits();
      card('algo').querySelector('.std-start button').click();
      await wait(()=>store().find(d=>d.id==='algo').startOn);
      for(const id of ['algo','ana']){await wait(()=>card(id));card(id).querySelector('.std-check').click();await wait(()=>store().find(d=>d.id===id).done)}
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches) await wait(()=>document.querySelector('.std-hat'));
      document.querySelectorAll('.std-mod [role=tab]')[1].click();
      await wait(()=>document.querySelector('.std-term'));
      fits();
      document.querySelectorAll('.std-mod [role=tab]')[0].click();
      await wait(()=>document.querySelector('.std-strip'));
    `);
  }
  if (mod === 'prepping') {
    await evaluate(`
      const wait=async test=>{for(let i=0;i<120&&!test();i++) await paint();if(!test()) throw new Error('Prepping timeout: '+test)};
      const say=()=>find('.prep-answer h2').textContent;
      const store=()=>JSON.parse(localStorage.getItem('fc.prepping'));
      if(!say().startsWith('5 Tage')) throw new Error('Wrong days: '+say());
      const small=[...document.querySelectorAll('.prep-mod button,.prep-mod input')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
      if(small.length) throw new Error('Small prepping touch target: '+small[0].className);
      const fits=()=>{const s=find('.prep-scroll');if(s.scrollWidth>s.clientWidth+1) throw new Error('Prepping wider than the viewport')};
      fits();
      const before=localStorage.getItem('fc.prepping');
      const slider=find('.prep-slider input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,'8');
      slider.dispatchEvent(new Event('input',{bubbles:true}));
      await wait(()=>say().startsWith('Nach 8 Tagen'));
      if(document.querySelector('.prep-room[data-area=water]').classList.contains('lit')) throw new Error('Water is still there after 8 days');
      if(localStorage.getItem('fc.prepping')!==before) throw new Error('Looking ahead changed data');
      await click('.prep-slider-marks button');
      await wait(()=>say().startsWith('5 Tage'));
      await click('.prep-lane[data-area=water]');
      await wait(()=>document.querySelector('.prep-area-modal .prep-row'));
      const plus=document.querySelectorAll('.prep-area-modal .prep-stepper button')[1];
      plus.click();
      await wait(()=>store().items[0].quantity===26);
      await click('.prep-area-modal .event-editor-head .icon-btn');
      await wait(()=>!document.querySelector('.prep-area-modal'));
      document.querySelectorAll('.prep-mod [role=tab]')[1].click();
      await wait(()=>document.querySelector('.prep-checklist'));
      fits();
      const smallList=[...document.querySelectorAll('.prep-checklist button,.prep-checklist input,.prep-checklist a')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
      if(smallList.length) throw new Error('Small checklist touch target: '+smallList[0].className);
      // Wide screens show every point at once and open an area as a dialog, a phone unfolds it in place.
      const inPlace=!!document.querySelector('.prep-group h3 [aria-expanded]');
      const list=inPlace?'.prep-checklist ':'.prep-area-modal ';
      if(!inPlace){
        if(document.querySelectorAll('.prep-points li').length<30) throw new Error('The checklist hides recommendations');
        const tops=[...document.querySelectorAll('.prep-group')].map(c=>Math.round(c.getBoundingClientRect().top));
        if(tops[0]!==tops[1]) throw new Error('Checklist cards are not aligned');
      }
      const area=async id=>{
        if(!inPlace&&document.querySelector('.prep-area-modal')){await click('.prep-area-modal .event-editor-head .icon-btn');await wait(()=>!document.querySelector('.prep-area-modal'))}
        if(!document.querySelector('.prep-group.open[data-area='+id+']')) await click('.prep-group[data-area='+id+'] h3 button');
        await wait(()=>document.querySelector(list+'.prep-slot'));
      };
      await area('food');
      const amount=find(list+'[data-slot=chk-food-grain] .prep-slot-amount').textContent;
      if(amount!=='4,5 von 6,6 kg') throw new Error('Wrong official amount: '+amount);
      await area('warmth');
      await click(list+'[data-slot=chk-fire-safety] .prep-slot-main');
      await wait(()=>document.querySelector('[data-part="chk-fire-safety:smoke"]'));
      await click('[data-part="chk-fire-safety:smoke"]');
      await wait(()=>store().checkedIds.includes('chk-fire-safety:smoke'));
      fits();
      if(!inPlace){await click('.prep-area-modal .event-editor-head .icon-btn');await wait(()=>!document.querySelector('.prep-area-modal'))}
      document.querySelectorAll('.prep-mod [role=tab]')[2].click();
      await wait(()=>document.querySelector('.prep-emergency'));
      fits();
      const numbers=find('.prep-numbers').getBoundingClientRect();
      if(numbers.bottom>innerHeight) throw new Error('Emergency numbers need scrolling');
      if(document.querySelector('.prep-now')) throw new Error('An emergency is chosen before anybody said so');
      await click('.prep-events [data-event=blackout]');
      await wait(()=>document.querySelector('.prep-now'));
      if(!find('.prep-now').textContent.includes('Flur EG')) throw new Error('The guide does not say where the fuse box is');
      fits();
      const title=()=>find('.prep-now h3').textContent;
      const firstStep=title();
      await click('.prep-now-actions .btn.primary');
      await wait(()=>title()!==firstStep);
      if(!store().scenarioChecked.includes('blackout:fuse')) throw new Error('The step was not ticked');
      await click('.prep-strip button');
      await wait(()=>title()===firstStep);
      await click('.prep-now-actions [aria-pressed=true]');
      if(store().scenarioChecked.length) throw new Error('The tick cannot be taken back');
      document.querySelectorAll('.prep-mod [role=tab]')[0].click();
      await wait(()=>document.querySelector('.prep-stock'));
    `);
  }
  if (mod === 'reminders') {
    await evaluate(`
      const item=()=>JSON.parse(localStorage.getItem('fc.reminders')).items.find(i=>i.id==='gas');
      const due=item().dueDate;
      const wait=async test=>{for(let i=0;i<120&&!test();i++) await paint();if(!test()) throw new Error('Reminder timeout: '+test)};
      const awake=()=>[...document.querySelectorAll('.rm-card')].map(el=>el.dataset.reminder).join();
      if(awake()!=='gas') throw new Error('Wrong reminders awake: '+awake());
      const small=[...document.querySelectorAll('.rm-mod button,.rm-mod input')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
      if(small.length) throw new Error('Small reminder touch target: '+small[0].className);
      const scroll=find('.rm-scroll');
      if(scroll.scrollWidth>scroll.clientWidth+1) throw new Error('Reminders wider than the viewport');
      const sleeper=find('li[data-sleeper=car]'), bed=find('.rm-bed');
      const before=localStorage.getItem('fc.reminders');
      bed.setPointerCapture=()=>{};
      const at=sleeper.getBoundingClientRect(), x=at.left+at.width/2, y=at.top+at.height-20;
      const pull=(type,up)=>sleeper.querySelector('.rm-sleeper-text').dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerId:9,button:0,clientX:x,clientY:y-up}));
      const lift=()=>Number(sleeper.style.getPropertyValue('--lift')||0);
      pull('pointerdown',0);pull('pointermove',20);pull('pointermove',80);
      await wait(()=>lift()>.95);
      pull('pointerup',80);
      await wait(()=>!lift());
      if(document.querySelector('.rm-dialog-body')) throw new Error('Looking under the blanket opened a dialog');
      await new Promise(resolve=>setTimeout(resolve,80));
      await click('li[data-sleeper=car] button');
      await wait(()=>lift()>.95);
      await click('li[data-sleeper=car] button');
      await wait(()=>document.querySelector('.rm-dialog-body'));
      if(localStorage.getItem('fc.reminders')!==before) throw new Error('Looking under the blanket changed something');
      await click('.rm-dialog-head .icon-btn');
      await wait(()=>!document.querySelector('.rm-dialog-body'));
      const slider=find('.rm-time-track input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,'26');
      slider.dispatchEvent(new Event('input',{bubbles:true}));
      await wait(()=>awake()==='car');
      if(document.querySelector('.rm-card-actions .btn')) throw new Error('Looking ahead offers actions');
      await click('.rm-time > .btn');
      await wait(()=>awake()==='gas');
      find('.rm-card-actions .btn:nth-child(2)').click();
      await wait(()=>document.querySelector('.rm-dialog-body .btn.primary'));
      if(item().dueDate!==due) throw new Error('Saved before the next date was confirmed');
      await click('.rm-dialog-body .btn.primary');
      await wait(()=>item().dueDate>due&&!document.querySelector('.rm-card'));
      await click('.app-toast-action button');
      await wait(()=>item().dueDate===due&&awake()==='gas');
    `);
  }
  if (mod === 'flatshare') {
    await evaluate(`
      const board=find('.wg-scroll');
      if(board.scrollWidth>board.clientWidth+1) throw new Error('WG board overflows horizontally');
      const statuses=[...document.querySelectorAll('.wg-presence-cur')];
      if(statuses.length!==3||statuses.some(el=>el.textContent.trim()!=='Kein Status')) throw new Error('Missing WG status was inferred');
      if(document.querySelectorAll('.wg-item.is-note').length!==2) throw new Error('WG notes missing');
      if(document.querySelectorAll('.wg-item.is-note .wg-reply').length!==4) throw new Error('WG notes cannot be answered');
      const line=find('.wg-level-canvas');
      if(line.getBoundingClientRect().bottom>board.getBoundingClientRect().bottom) throw new Error('WG level below the fold');
      const small=[...document.querySelectorAll('.wg-mod button')].filter(b=>b.offsetWidth<44||b.offsetHeight<44);
      if(small.length) throw new Error('Small WG touch target: '+small[0].className);
      const wg=()=>JSON.parse(localStorage.getItem('fc.flatshare'));
      const box=line.parentElement.getBoundingClientRect();
      const pull=(type,dy)=>line.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:'touch',clientX:box.left+box.width*.7,clientY:box.top+110+dy}));
      line.setPointerCapture=()=>{};
      pull('pointerdown',0); pull('pointermove',30); pull('pointermove',60); pull('pointerup',60); await paint();
      if(!document.querySelector('.wg-talk.is-draft')) throw new Error('Pulling the WG level proposes nothing');
      if(wg().notes.length!==2) throw new Error('WG announcement stored before its reason');
      await click('.wg-reasons .wg-reply');
      const who=document.querySelector('.wg-ask [role=radio]');
      if(who){ who.click(); await paint(); }
      const said=wg().notes.find(n=>n.level);
      if(said?.level!=='quiet'||said.to<=said.from) throw new Error('WG announcement not stored');
      await click('.wg-presence-card');
      if(document.querySelectorAll('.wg-pres-btn').length!==6) throw new Error('Missing WG status options');
      await click('.wg-pres-btn:first-child');
      if(!find('.wg-presence-cur').textContent.includes('Zuhause')) throw new Error('WG status unchanged');
      await click('.wg-head-face');
      if(!find('.wg-place.is-out .wg-presence-cur').textContent.includes('Unterwegs')) throw new Error('WG head did not leave');
      await click('.wg-more-supplies');
      const list=find('.wg-manager .wg-dialog-body');
      if(list.scrollWidth>list.clientWidth+1) throw new Error('WG manager overflows horizontally');
      await click('.wg-manager header .icon-btn:last-child');
    `);
  }
  if (mod === 'training') {
    // The store: the real Wapp with the sample family, and a design that nobody keeps.
    await evaluate(`
      const until=async(test,what)=>{for(let i=0;i<900&&!test();i++) await paint();if(!test()) throw new Error('Store timeout: '+what)};
      const named=(text,root=document)=>[...root.querySelectorAll('button')].find(b=>b.offsetWidth&&((b.ariaLabel||'')+b.textContent).includes(text));
      const before=JSON.stringify(Object.entries(localStorage).sort());
      const open=async()=>{
        if(!named('Wapp hinzufügen')) [...document.querySelectorAll('.module-nav button')].at(-1).click();
        await until(()=>named('Wapp hinzufügen'),'entry');
        named('Wapp hinzufügen').click();
        await until(()=>document.querySelector('.ws-head-tabs'),'store');
      };
      await open();
      const store=find('.wapp-store-modal');
      const small=[...store.querySelectorAll('button')].filter(b=>b.offsetWidth&&!b.closest('.vtabs')&&(b.offsetWidth<44||b.offsetHeight<44));
      if(small.length) throw new Error('Small store target: '+small[0].outerHTML.slice(0,90));
      if(document.querySelector('.ws-window')){
        named('Ausprobieren',store).click();
        await until(()=>document.querySelector('.ws-try-stage[data-state=ready]'),'sample family');
        const inside=find('.ws-try iframe').contentDocument;
        if(inside.querySelector('.module-nav,.demo-bar')) throw new Error('The sample shows more than its Wapp');
        named('Zurück',find('.ws-try-bar')).click();await paint();
        named('Zurück',store).click();await paint();
      }
      named('Designs',store).click();await paint();
      named('Anprobieren',store).click();
      await until(()=>document.querySelector('.ds-fit'),'fitting');
      const own=document.documentElement.dataset.style;
      find('.ds-fit-item:not(.active)').click();
      await until(()=>document.documentElement.dataset.style!==own,'other design');
      find('.ds-fit-back').click();
      await until(()=>document.querySelector('.wapp-store-modal')&&document.documentElement.dataset.style===own,'own design');
      const after=JSON.stringify(Object.entries(localStorage).filter(([k])=>k!=='fc.module').sort());
      if(after!==JSON.stringify(JSON.parse(before).filter(([k])=>k!=='fc.module'))) throw new Error('Trying changed stored data: '+Object.keys(localStorage).filter(k=>k!=='fc.module'&&!before.includes(JSON.stringify([k,localStorage[k]]))));
      find('.ws-head-end .ws-circle').click();
      await until(()=>!document.querySelector('.wapp-store-modal'),'close');
    `);
  }
  if (mod === 'dashboard') {
    await evaluate(`
      if(find('.w-pr').classList.contains('is-lit')) throw new Error('Presence was guessed');
      await click('.w-pr-head');
      if(!find('.w-pr').classList.contains('is-lit')) throw new Error('Nobody came home');
      if([...document.querySelectorAll('.w-pr-head')].some(b=>b.offsetWidth<44||b.offsetHeight<44)) throw new Error('Small presence target');
      await click('.w-pr-open');
      if(document.querySelectorAll('.w-prd-row').length<3) throw new Error('Presence dialog incomplete');
      await click('.w-prd-row');
      await click('.w-prd-clear');
      if(find('.w-pr').classList.contains('is-lit')) throw new Error('Presence cannot be taken back');
      await click('.w-prd .icon-btn');
      await new Promise(r=>setTimeout(r,250));
      if(document.querySelector('.w-prd')) throw new Error('Presence dialog stays open');
    `);
    if (!cfg.mobile) {
      // 20 cells fill a portrait matrix. In landscape the last tile must be
      // reachable on a second screen without changing the saved layout.
      const saved = await evaluate("return localStorage.getItem('fc.dashboard')");
      for (const [width, height] of [
        [1024, 768],
        [768, 1024],
        [1024, 768],
      ]) {
        await resize(width, height);
        const actual = await evaluate(`
          await paint();
          const ids = [];
          const readScreen = () => {
            const grid = find('.dash.matrix');
            const r = grid.getBoundingClientRect();
            if (grid.scrollHeight > grid.clientHeight + 1) throw new Error('Matrix scrolls');
            for (const tile of grid.querySelectorAll(':scope > [data-wid]')) {
              const b = tile.getBoundingClientRect();
              if (b.top < r.top-1 || b.left < r.left-1 || b.right > r.right+1 || b.bottom > r.bottom+1)
                throw new Error('Partial widget on tablet: '+tile.dataset.wid);
              ids.push(tile.dataset.wid);
            }
          };
          readScreen();
          const pager = document.querySelector('.dash-screens');
          if (innerWidth > innerHeight) {
            await click('.dash-screens button:last-child');
            readScreen();
            await click('.dash-screens button:first-child');
          } else if (pager) throw new Error('20 cells should fit in portrait');
          return {ids:ids.sort(), layout:localStorage.getItem('fc.dashboard')};
        `);
        if (
          actual.layout !== saved ||
          actual.ids.join() !==
            JSON.parse(saved)
              .map((w) => w.id)
              .sort()
              .join()
        )
          throw new Error('Dashboard rotation changed or lost widgets');
      }
      await resize(cfg.width, cfg.height);
    }
    await evaluate(`
      const state = () => JSON.parse(localStorage.getItem('fc.meds'));
      if (find('.dash').innerText.includes('Outside') || !find('.dw-meds-sum').innerText.includes('0/2'))
        throw new Error('Medication participant filter lost on dashboard');
      await click('.topbar-right .icon-btn:first-child');
      const row = find('.dash.editing .dw-med-row');
      row.focus();
      if (document.activeElement === row || !row.closest('[inert]')) throw new Error('Live control reachable in dashboard editor');
      await click('.dash-toolbar .primary');
      await click('.dw-med-slot:nth-child(3)');
      for (let i=0;i<80 && !document.querySelector('.med-box-dose');i++) await paint();
      if (!find('.med-box-dose').innerText.includes('Evening') || state().logs.length)
        throw new Error('Widget did not open the selected dose read-only');
      await click('.module-nav [data-module="dashboard"]');
      for (let i=0;i<80 && !document.querySelector('.dash');i++) await paint();
      const tile = find('.dash .dw-meds');
      tile.focus();
      if (document.activeElement !== tile) throw new Error('Widget is unreachable by keyboard');
      tile.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      for (let i=0;i<80 && !document.querySelector('.med-box-dose');i++) await paint();
      if (!find('.med-box-dose').innerText.includes('Morning')) throw new Error('Expected automatic first pending slot');
      const initialMeds = JSON.stringify(state());
      const tabs = [...document.querySelectorAll('.med-mod .vtabs-btn')];
      if (tabs.length !== 2 || tabs.some(tab=>tab.textContent.includes('Verlauf'))) throw new Error('History must stay outside the tab list');
      await click('.med-date button:last-child');
      if (document.querySelector('.med-box-dose button') || !find('.med-preview')) throw new Error('Future date must be read only');
      await click('.med-return');
      await click('.med-mod .vtabs-btn:last-child');
      find('.med-plan-grid');
      await click('.med-bmp-trigger');
      if (document.querySelector('dialog[open]') || !find('.app-toast.tone-info'))
        throw new Error('Ambiguous medication import must request a person before scanning');
      await click('.app-toast-close');
      await click('.med-history-trigger');
      find('dialog[open] .med-dots-strip');
      await click('.med-history-dialog .icon-btn');
      for (let i=0;i<50 && document.querySelector('.med-history-dialog');i++) await paint();
      if (document.querySelector('.med-history-dialog') || tabs[1].getAttribute('aria-selected') !== 'true')
        throw new Error('Closing history lost the plan context');
      await click('.med-mod .vtabs-btn:first-of-type');
      if (JSON.stringify(state()) !== initialMeds) throw new Error('Navigation changed doses or supplies');
      const confirm = '.med-box-dose .med-pack';
      await click(confirm);
      await click(confirm);
      if (!find('.med-box-dose').innerText.includes('Morning') || state().logs.length !== 1 ||
          state().logs[0].medId !== 'morning' || state().medications[0].stock.remaining !== 9)
        throw new Error('Repeated confirmation affected the wrong dose or stock');
      await click('.app-toast .link');
      if (state().logs.length || state().medications[0].stock.remaining !== 10)
        throw new Error('Dose undo failed');
      await click('.med-mod .wapp-primary-btn');
      const name = find('.med-editor .event-editor-grid input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(name, 'Test');
      name.dispatchEvent(new Event('input', { bubbles: true }));
      await paint();
      const save = find('.med-editor .event-editor-foot .primary');
      if (!save.disabled || document.querySelectorAll('.med-member-pills .chip').length !== 2)
        throw new Error('Restricted medication allowed without an eligible participant');
      await click('.med-member-pills .chip:first-child');
      if (save.disabled) throw new Error('Cannot save a valid medication');
      await click('.med-editor .event-editor-head .icon-btn');
      await click('.module-nav [data-module="dashboard"]');
      for (let i=0;i<80 && !document.querySelector('.dash');i++) await paint();
      find('.dash');
      await click('.topbar-right .icon-btn:first-child');
      const finishPageDialog = async () => {
        await click('.dash-page-dialog form .primary');
        for (let i=0;i<80 && document.querySelector('.dash-page-dialog');i++) await paint();
      };
      await click('.dash-more');
      await click('.dash-add-page');
      const input = find('.dash-page-dialog input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Haushalt');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await paint();
      await finishPageDialog();
      if (find('.dash-page-tabs [aria-selected="true"]').textContent !== 'Haushalt' || document.querySelector('.dash .dw'))
        throw new Error('Expected a new empty dashboard page');
      await click('.dash-more');
      await click('.dash-delete-page');
      await finishPageDialog();
      if (document.querySelector('.dash-page-tabs') || !document.querySelector('.dash .dw-meds'))
        throw new Error('Deleting the empty page did not return to the original layout');
      await click('.dash-toolbar .primary');
    `);
  }
  if (!cfg.mobile && mod === 'calendar') {
    await evaluate(`
      if (!document.querySelector('.ov-row.is-open .ov-day.today')) throw new Error('Calendar should start with the current week open');
      if (find('.ov-tape').scrollHeight <= find('.ov-tape').clientHeight) throw new Error('The month is missing around the open week');
      const rows = Math.max(1, document.querySelectorAll('.ov-face').length);
      if (find('.ov-day.today').querySelectorAll('.ov-lane').length !== rows && !document.querySelector('.ov-day.today .ov-together'))
        throw new Error('Open week without a row for everybody');
      await click('.ov-day.today .ov-date');
      if (!document.querySelector('.ov-day.today.on') || document.querySelectorAll('.ov-day.slim').length !== 6)
        throw new Error('Tapped day did not unfold');
      if (find('.ov-hours').offsetHeight < 44) throw new Error('Small target to the hours');
      await click('.ov-day.today .ov-date');
      if (document.querySelector('.ov-day.on')) throw new Error('Day did not close again');
      await click('.ov-kw');
      if (document.querySelector('.ov-row.is-open')) throw new Error('Week did not close');
      const week = find('.ov-row .month-cell.today').closest('.ov-row').querySelector('.month-wk');
      week.click();
      await paint();
      if (!document.querySelector('.ov-row.is-open .ov-day.today')) throw new Error('Week did not open again');
      await click('.ov-day.today .ov-date');
      await click('.ov-hours');
      await click('.tg-dayhead.today');
      if (!document.querySelector('.ov-day.today.on')) throw new Error('Day head should lead to the open day');
    `);
  }
  if (cfg.mobile && mod === 'calendar') {
    await evaluate(`
      const tabs = [...document.querySelectorAll('.cal-views-group .vtabs-btn')];
      if (tabs.length !== 4) throw new Error('Calendar should have four tabs');
      if (!document.querySelector('.overview-phone .is-picked .month-cell.today')) throw new Error('Phone overview should start with this week');
      if (find('.overview-phone .is-mini .month-cell').offsetHeight < 44) throw new Error('Small day target in the phone month');
      if (find('.agenda .agenda-date').offsetHeight < 44) throw new Error('Small agenda date target');
      if (find('.cal-toolbar').getBoundingClientRect().height > 64) throw new Error('Mobile calendar toolbar wrapped onto 2 rows');
      const todayX=find('.cal-today-btn').getBoundingClientRect().x;
      if (document.querySelector('.cal-toolbar .wapp-more')) await click('.cal-toolbar .wapp-more');
      await click('.cal-toolbar .cal-step-btn[aria-label*="Nächster"], .cal-toolbar .cal-step-btn[aria-label*="Next"]');
      if (find('.cal-today-btn').getAttribute('aria-pressed')!=='false'||Math.abs(find('.cal-today-btn').getBoundingClientRect().x-todayX)>1) throw new Error('Unstable calendar controls');
      await click('.cal-today-btn');
      const list = find('.week-agenda .agenda');
      const day = () => {
        const edge = list.getBoundingClientRect().top + 40;
        return [...list.querySelectorAll('[data-day]')].find((d) => d.getBoundingClientRect().bottom > edge).dataset.day;
      };
      const rest = () => new Promise((resolve) => setTimeout(resolve, 400));
      const first = day();
      for (let i = 0; i < 6; i++) { list.scrollTop = list.scrollHeight; await rest(); }
      if (new Date(day()) - new Date(first) < 60 * 86400000) throw new Error('Phone overview list ends too early: ' + day());
      if (!document.querySelector('.is-picked .month-cell.at')) throw new Error('Month does not follow the list');
      await click('.cal-today-btn');
      await rest();
      if (day() !== first) throw new Error('Today does not lead back in the list: ' + day());
      for (let i = 0; i < 6; i++) { list.scrollTop = 0; await rest(); }
      if (new Date(first) - new Date(day()) < 40 * 86400000) throw new Error('Phone overview list does not go back: ' + day());
      await click('.cal-today-btn');
      await rest();
      if (find('.cal-today-btn').getAttribute('aria-pressed')!=='true')
        throw new Error('Calendar did not return to today');
      await click('.member-drop-btn');
      await click('.member-drop-row:last-child .member-drop-item');
      await click('.member-drop-btn');
      const menu = find('.member-drop-menu').getBoundingClientRect();
      const name = find('.member-drop-row:last-child .member-drop-item-name');
      const title = find('.cal-topbar .title');
      if (menu.left < 0 || menu.right > innerWidth || name.scrollWidth > name.clientWidth)
        throw new Error('Calendar person menu clipped');
      if (title.scrollWidth > title.clientWidth + 1 && title.dataset.fade !== 'right')
        throw new Error('Overflowing calendar title missing right fade');
      await click('.member-drop-btn');
      const headerH = find('.cal-topbar').getBoundingClientRect().height;
      await click('.agenda .agenda-date');
      const dayTitle = find('.cal-topbar .title');
      if (Math.abs(find('.cal-topbar').getBoundingClientRect().height - headerH) > 2)
        throw new Error('Calendar header height jumped in day view');
      if (dayTitle.scrollWidth > dayTitle.clientWidth + 1 && dayTitle.dataset.fade !== 'right')
        throw new Error('Overflowing day title missing right fade');
    `);
  }
  if (mod === 'pinboard') {
    await evaluate(`
      await paint();
      const board=find('.todo-canvas');
      const check=find('.note-check');
      if(board.scrollWidth>board.clientWidth+1||Math.min(check.offsetWidth,check.offsetHeight)<44)
        throw new Error('Unreachable note or small target');
      const note=find('.note-edit'),slot=note.closest('[data-note]');
      const left=slot.offsetLeft;
      note.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
      await paint();
      if(slot.offsetLeft<=left)throw new Error('Cannot move note by keyboard');
      await click('.note-check');
      if(document.querySelector('.todo-editor')||document.querySelectorAll('.note-check').length!==1)throw new Error('Wrong note action');
      await click('.app-toast-action button');
      if(document.querySelectorAll('.note-check').length!==2)throw new Error('Note undo failed');
    `);
  }
  if (cfg.mobile && mod === 'pinboard') {
    await evaluate(`
      if (find('.wapp-primary-btn').offsetWidth < 44)
        throw new Error('Pinboard primary action squeezed');
      if (innerWidth <= 360) {
        await click('.wapp-more');
        if (!find('.wapp-extra-items .todo-history-btn')) throw new Error('History action unreachable');
        await click('.wapp-more');
      }
      await click('.vtabs-btn:nth-of-type(2)');
      await paint();
      if (!find('.fact-board')) throw new Error('Pinboard category view missing');
      if (find('.phone-nav-btn[data-module="myday"]').offsetWidth < 44) throw new Error('Missing direct My Day navigation');
      const field = find('.phone-nav-current');
      if (field.dataset.module !== 'pinboard' || field.scrollWidth > field.clientWidth + 1)
        throw new Error('Bottom bar must name the current Wapp');
      find('.phone-nav-wapps').focus();
      await click('.phone-nav-wapps');
      if (find('.wapps-sheet').getBoundingClientRect().bottom > find('.module-nav-phone').getBoundingClientRect().top + 1)
        throw new Error('Wapps sheet covers the bottom bar');
      const close = find('.wapps-sheet-close');
      if (!close.matches(':focus') || close.offsetWidth < 44 || close.offsetHeight < 44)
        throw new Error('Invalid Wapps sheet focus or close target');
    `);
    const key = async (key, code, modifiers = 0) => {
      for (const type of ['keyDown', 'keyUp']) {
        await cdp.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, modifiers }, sessionId);
      }
    };
    await key('Tab', 9, 8);
    await evaluate("find('.wapps-sheet-tile:last-child:focus')");
    await key('Tab', 9);
    await evaluate("find('.wapps-sheet-close:focus')");
    await key('Escape', 27);
    await evaluate("await paint();find('.phone-nav-wapps:focus');await click('.phone-nav-wapps')");
    await resize(1024, 768);
    // Rail: the open Wapp is visible and the last place stays inside. Too little height turns "+" into "All" with the same tiles.
    const checkRail = `
      for (let i=0;i<30;i++) await paint();
      const box = find('.module-nav-scroll').getBoundingClientRect();
      const open = find('.module-nav-scroll .module-btn.active').getBoundingClientRect();
      if (open.top < box.top - 1 || open.bottom > box.bottom + 1) throw new Error('Open Wapp is outside the visible rail');
      const last = find('.module-nav-foot .module-btn').getBoundingClientRect();
      if (last.height < 44 || last.bottom > innerHeight || last.top < box.bottom - 1) throw new Error('Last rail place is not reachable');
    `;
    await evaluate(checkRail);
    await resize(1024, 420);
    await evaluate(
      checkRail +
        "await click('.module-btn-all');find('.wapps-sheet-rail .wapps-sheet-add');find('.wapps-sheet-close:focus');find('.wapps-sheet-tile.active');",
    );
    await key('Escape', 27);
    // Focus returns once the closing animation has ended.
    await evaluate(
      "for (let i=0;i<60 && !document.querySelector('.module-btn-all:focus');i++) await paint();find('.module-btn-all:focus')",
    );
    await resize(cfg.width, cfg.height);
    await evaluate("find('.phone-nav-wapps[aria-expanded=false]')");
    // Swiping the bar opens the neighbour, swiping back returns; neither may trigger the button underneath.
    const swipe = async (dx) => {
      const { x, y } = await evaluate(
        "const r=find('.phone-nav-current').getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}",
      );
      const send = (type, px, buttons) =>
        cdp.send('Input.dispatchMouseEvent', { type, x: px, y, button: 'left', buttons, clickCount: 1 }, sessionId);
      await send('mousePressed', x, 1);
      for (const part of [0.4, 0.8, 1]) await send('mouseMoved', x + dx * part, 1);
      await send('mouseReleased', x + dx, 0);
      return evaluate(`
        for (let i=0;i<40;i++) await paint();
        if (document.querySelector('.wapps-sheet')) throw new Error('Swipe opened the Wapps sheet');
        return find('.shell').dataset.module;
      `);
    };
    const neighbour = await swipe(-60);
    if (neighbour === 'pinboard') throw new Error('Swiping the bottom bar did not change the Wapp');
    const returned = await swipe(60);
    if (returned !== 'pinboard') throw new Error('Swiping back reached ' + returned);
  }
  if (mod === 'waste') {
    await evaluate(`
      const box = find('.waste-day.current .waste-items');
      const actions = [...box.querySelectorAll('.waste-check')];
      const bounds = box.getBoundingClientRect();
      if (actions.length !== 2 || actions.some(btn => btn.offsetHeight < 44 || btn.getBoundingClientRect().bottom > bounds.bottom + 1))
        throw new Error('Second waste action clipped');
      if (actions[0].getAttribute('aria-pressed') !== 'false') throw new Error('Missing open bin');
      await click('.waste-check');
      if (box.querySelectorAll('.waste-check.done').length !== 2) throw new Error('Waste status did not update');
      await click('.waste-more');
      if (!find('.waste-dialog .btn.primary').disabled) throw new Error('Duplicate collection date accepted');
      await click('.waste-dialog .event-editor-foot .btn');
      await click('.waste-manage');
      await click('.waste-bin-foot button:last-child');
      if (document.querySelectorAll('dialog[open]').length !== 1) throw new Error('Waste editor stacked dialogs');
      await click('.waste-editor .icon-btn');
      await click('.waste-dialog .icon-btn');
      for (let i=0;i<80 && document.querySelector('.waste-dialog');i++) await paint();
    `);
  }
  if (!cfg.mobile && mod === 'waste') {
    await evaluate("await click('.vtabs-btn:last-child')");
    await resize(390, 844);
    await evaluate(`
      const strip = find('.vtabs').getBoundingClientRect();
      const tab = find('.vtabs-btn.active:last-child').getBoundingClientRect();
      if (tab.left < strip.left - 1 || tab.right > strip.right + 1) throw new Error('Selected tab lost after resize');
    `);
    await resize(cfg.width, cfg.height);
  }
}

async function main() {
  // One missing file in this list keeps the whole offline worker from installing.
  const offline = JSON.parse(/WAPP_FILES = (\[.*?\]);/s.exec(readFileSync(join(DIST_DIR, 'sw.js'), 'utf8'))[1]);
  const missing = offline.filter((file) => !existsSync(join(DIST_DIR, file)));
  if (missing.length) throw new Error('Offline files missing in the build: ' + missing);
  if (!existsSync(join(DIST_DIR, 'index.html'))) {
    console.error('dist/index.html missing — run `npm run build` before `npm run test:ui`.');
    process.exit(1);
  }

  const browserBin = findBrowser();
  if (!browserBin) {
    console.warn('No Chromium/Edge binary found (set CHROME_BIN to override). Skipping UI smoke test.');
    process.exit(process.argv.includes('--strict') ? 1 : 0);
  }

  const userDataDir = mkdtempSync(join(tmpdir(), 'homewally-ui-smoke-'));
  const { server, port } = await startStaticServer();
  let browser;
  let cdp;
  const failures = [];

  try {
    browser = await launchBrowser(browserBin, userDataDir);
    cdp = await createCdpClient(browser.wsUrl);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

    const pageErrors = [];
    cdp.on('Runtime.exceptionThrown', (params) => {
      pageErrors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? 'Unknown exception');
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
        // Ignore offline/network tile or external forecast fetch errors in isolated preview
        if (/Failed to fetch|ERR_NAME_NOT_RESOLVED|open-meteo|openholidays|openstreetmap/i.test(text)) return;
        pageErrors.push(`console.error: ${text}`);
      }
    });

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Network.setBypassServiceWorker', { bypass: true }, sessionId);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);

    const matrix = [
      { name: 'tablet-wally-light', width: 1440, height: 900, mobile: false, style: 'wally', mode: 'light' },
      { name: 'tablet-aurora-dark', width: 1440, height: 900, mobile: false, style: 'aurora', mode: 'dark' },
      { name: 'phone-wally-light', width: 390, height: 844, mobile: true, style: 'wally', mode: 'light' },
      { name: 'phone-minimum-dark', width: 360, height: 740, mobile: true, style: 'minimum', mode: 'dark' },
    ];

    const modulesToCheck = [
      'dashboard',
      'study', // before others leave a person selected
      'calendar',
      'myday',
      'pinboard',
      'shopping',
      'timer',
      'waste',
      'meds',
      'flatshare',
      'cleaning',
      'reminders',
      'prepping',
      'weather',
      'cycle',
      'training',
      'health',
    ];

    for (const cfg of matrix) {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width: cfg.width, height: cfg.height, deviceScaleFactor: 1, mobile: cfg.mobile },
        sessionId,
      );

      // The public demo does not install all test targets. Seed only this disposable profile.
      // Local calendar dates avoid a UTC day shift in the forecast near midnight.
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() + i);
        const key = date.toLocaleDateString('sv-SE');
        return {
          date: key,
          code: 2,
          min: 11,
          max: 21,
          feelsMin: 10,
          feelsMax: 20,
          rainProb: i ? 10 : 75,
          rainSum: i ? 0 : 2.5,
          rainHours: i ? 0 : 2,
          snowSum: 0,
          uvMax: 6,
          sunrise: key + 'T06:00',
          sunset: key + 'T20:00',
          sunshine: 28800,
          daylight: 50400,
          windMax: 15,
          gustsMax: 24,
          windDir: 225,
        };
      });
      const hours = days.flatMap((day) =>
        Array.from({ length: 24 }, (_, i) => ({
          time: day.date + 'T' + String(i).padStart(2, '0') + ':00',
          temp: 18,
          feels: 17,
          code: 2,
          isDay: i >= 6 && i < 20,
          rainProb: day.rainProb,
          rain: 0,
          snow: 0,
          wind: 12,
          gusts: 20,
          windDir: 225,
          humidity: 57,
          dewPoint: 11,
          pressure: 1010,
          visibility: 12000,
          cloud: 35,
          uv: 3,
        })),
      );
      const dayFromNow = (n) => {
        const date = new Date();
        date.setDate(date.getDate() + n);
        return date.toLocaleDateString('sv-SE');
      };
      const fixture = {
        weather: { places: [{ id: 'home', name: 'Berlin', lat: 52, lon: 13 }] },
        'weather.v3.home': {
          fetchedAt: Date.now(),
          current: { ...hours[new Date().getHours()], precipitation: 0 },
          days,
          hours,
          alerts: [],
          nowcast: null,
          pollen: null,
          air: null,
        },
        'config.v1': {
          schemaVersion: 3,
          settings: { language: 'de', style: cfg.style, installedStyles: ['wally', cfg.style], theme: cfg.mode },
          members: ['Mia', 'Lina', 'Maximilian-Jonathan'].map((name, i) => ({
            id: 'm' + i,
            name,
            color: '#327ac7',
            avatar: { type: 'emoji', value: '🌻' },
          })),
        },
        onboarding: { done: true },
        frame: { clockFace: 'd-light', screensaverMin: 2 },
        games: { enabled: true },
        module: 'dashboard',
        shopping: {
          list: [
            { itemId: 'milk', qty: 2, addedAt: 1 },
            { itemId: 'ext:flatshare:missing', qty: 1, addedAt: 2 },
          ],
        },
        selectedMembers: [],
        timer: { activeTimers: [], sessions: [] },
        'timer.settings': { announceOnFinish: false },
        miniapps: {
          builtInEnabled: {
            pinboard: true,
            shopping: true,
            timer: true,
            meds: true,
            waste: true,
            flatshare: true,
            cleaning: true,
            prepping: true,
            reminders: true,
            weather: true,
            cycle: true,
            training: true,
            health: true,
            study: true,
          },
          builtInMembers: { meds: ['m0', 'm2'], flatshare: ['m0', 'm1', 'm2'] },
        },
        waste: {
          bins: ['Altpapier', 'Gelbe Tonne'].map((name, i) => ({
            id: 'bin' + i,
            name,
            kind: i ? 'plastic' : 'paper',
            active: true,
            schedule: { kind: 'dates', customDates: [days[1].date, days[2].date] },
          })),
          putOut: { ['bin0:' + days[1].date]: new Date().toISOString() },
        },
        cleaning: {
          tasks: [
            {
              id: 'beds',
              title: 'Betten beziehen',
              icon: 'bed',
              frequency: 'biweekly',
              dueDate: '2020-01-01',
              taskAssign: 'open',
              active: true,
            },
          ],
          logs: [],
        },
        training: {
          plan: ['m0', 'm2'].map((memberId, i) => ({
            id: 'plan' + i,
            title: 'Rückenübungen aus der Physiotherapie',
            category: 'mobility',
            weekday: 1,
            perWeek: 3,
            durationMin: 10,
            active: true,
            memberId,
          })),
          logs: [2, 5, 7, 30].map((ago) => ({
            id: 'log' + ago,
            planId: 'plan0',
            title: 'Rückenübungen aus der Physiotherapie',
            date: dayFromNow(-ago),
            category: 'mobility',
            durationMin: 10,
            memberId: 'm0',
            loggedAt: 1,
          })),
        },
        study: {
          courses: ['Algorithmen und Datenstrukturen', 'Analysis II'].map((title, i) => ({
            id: 'course' + i,
            title,
            short: i ? 'Ana' : 'AuD',
            kind: 'lecture',
            color: i ? '#7c3aed' : '#2563eb',
            weekday: i + 1,
            start: '10:00',
            end: '11:30',
            room: 'H14',
            memberId: 'm0',
          })),
          deadlines: [
            ['sheet', 'Übungsblatt 6', 'paper', 0, 1],
            ['algo', 'Klausur Algorithmen', 'exam', 0, 42],
            ['project', 'Projekt', 'project', 0, 43],
            ['ana', 'Klausur Analysis II', 'exam', 1, 45],
          ].map(([id, title, kind, course, days]) => ({
            id,
            title,
            kind,
            courseId: 'course' + course,
            date: dayFromNow(days),
            progress: 0,
            done: false,
            memberId: 'm0',
          })),
          sessions: [],
        },
        presence: {},
        'health.pins': {},
        health: {
          profiles: { m0: { memberId: 'm0', bloodType: 'A+', emergencyOpen: true } },
          vaccines: [],
          allergies: [],
          conditions: [],
          checkups: [
            { id: 'teeth', memberId: 'm0', title: 'Zahnkontrolle', specialty: 'dentist', shared: true },
            { id: 'secret', memberId: 'm1', title: 'Geheimer Anlass', specialty: 'gynUro' },
          ].map((c) => ({ ...c, dueDate: dayFromNow(3), intervalMonths: 6, createdAt: 1 })),
          appointments: [],
        },
        'reminders.settings': { nudgesEnabled: false },
        reminders: {
          entities: [
            { id: 'van', kind: 'caravan', name: 'Wohnwagen', color: '#327ac7', createdAt: 1 },
            { id: 'auto', kind: 'car', name: 'Familienauto', color: '#327ac7', createdAt: 2 },
          ],
          items: [
            { id: 'gas', entityId: 'van', title: 'Gasprüfung', dueDate: dayFromNow(18), task: 'appointment' },
            { id: 'car', entityId: 'auto', title: 'TÜV / HU & AU', dueDate: dayFromNow(200), task: 'appointment' },
          ].map((item) => ({ ...item, interval: '2y', leadDays: 60, active: true, createdAt: 1 })),
          logs: [],
        },
        prepping: {
          items: [
            { slotId: 'chk-water-store', category: 'water', name: 'Wasser', quantity: 20, target: 40, unit: 'L', location: 'cellar' },
            { slotId: 'chk-food-cold', category: 'food', name: 'Eintopf', quantity: 25, target: 25, unit: 'kg', location: 'pantry' },
            { slotId: 'chk-food-staples', category: 'food', name: 'Nudeln', quantity: 9, target: 10, unit: 'Pack', location: 'pantry' },
          ].map((item) => ({ ...item, id: item.slotId, createdAt: 1 })),
          plan: { fuseBox: 'Flur EG' },
        },
        'prepping.settings': { householdOverride: 2 },
        flatshare: {
          notes: ['Paket liegt im Flur', 'Freitag Pasta-Abend in der WG'].map((text, i) => ({
            id: 'n' + i,
            text,
            pinned: i === 0,
            color: i ? 'sky' : 'amber',
            createdAt: Date.now(),
          })),
          supplies: [{ id: 's', name: 'Spülmittel und Spülmaschinentabs', emoji: '🧴', status: 'low' }],
          rules: [],
        },
        dashboard: [
          { id: 'dose', type: 'meds', size: 'm' },
          { id: 'events', type: 'events', size: 'l' },
          { id: 'shop', type: 'shopping', size: 'm' },
          { id: 'who', type: 'presence', size: 'm' },
          ...(!cfg.mobile ? Array.from({ length: 5 }, (_, i) => ({ id: 'clock' + i, type: 'clock', size: 'm' })) : []),
        ],
        meds: {
          medications: ['Morning', 'Evening', 'Outside'].map((name, i) => ({
            id: name.toLowerCase(),
            name,
            memberId: ['m0', 'm2', 'm1'][i],
            active: true,
            createdAt: 1,
            stock: { remaining: 10, perDose: 1, lowThreshold: 1 },
            schedule: { kind: 'daily', slots: [i === 1 ? 'evening' : 'morning'] },
          })),
          logs: [],
        },
        pinboard: ['Offen', 'Zweiter Zettel', 'Erledigt'].map((text, i) => ({
          id: 't' + i,
          text,
          memberIds: ['m2'],
          done: i === 2,
          createdAt: Date.now() - i,
        })),
      };
      const { identifier } = await cdp.send(
        'Page.addScriptToEvaluateOnNewDocument',
        {
          source: `
        if (location.origin === 'http://127.0.0.1:${port}') {
          for (const [key,value] of Object.entries(${JSON.stringify(fixture)})) localStorage.setItem('fc.'+key,JSON.stringify(value));
        }`,
        },
        sessionId,
      );
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` }, sessionId);
      await sleep(500);
      await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }, sessionId);
      await evalJs(
        cdp,
        sessionId,
        `(async()=>{
        for(let i=0;i<80;i++){
          if(document.querySelector('.shell')){
            const boot = document.getElementById('hw-boot');
            const root = document.getElementById('root');
            if (boot) {
              if (!root.inert || root.contains(document.activeElement)) throw new Error('App interactive behind boot screen');
              if (!boot.querySelector('[role="status"]')?.textContent) throw new Error('Missing startup status');
            } else {
              if (root.inert) throw new Error('App still blocked after boot');
              return;
            }
          }
          await new Promise(resolve=>setTimeout(resolve,100));
        }
        throw new Error('HomeWally startup timeout');
      })()`,
      );

      for (const mod of modulesToCheck) {
        // Navigate via tablet rail or mobile bottom bar / Wapps sheet
        const switched = await evalJs(
          cdp,
          sessionId,
          `(async () => {
            const clickMod = (id) => {
              const btn = document.querySelector('.module-btn[data-module="' + id + '"], .phone-nav-btn[data-module="' + id + '"], .wapps-sheet-tile[data-module="' + id + '"]');
              if (btn) { btn.click(); return true; }
              return false;
            };
            if (clickMod(${JSON.stringify(mod)})) return true;
            const moreBtn = document.querySelector('.module-nav-phone button[aria-haspopup="dialog"]');
            if (moreBtn) {
              moreBtn.click();
              await new Promise((r) => setTimeout(r, 120));
              if (clickMod(${JSON.stringify(mod)})) return true;
            }
            return false;
          })()`,
        );
        await sleep(350);
        const reached = await evalJs(cdp, sessionId, "document.querySelector('.shell')?.dataset.module");
        if (!switched || reached !== mod) throw new Error(`[${cfg.name}] Expected ${mod}, reached ${reached}`);

        await checkFrame(cdp, sessionId, cfg, mod);
        const audit = await evalJs(
          cdp,
          sessionId,
          `(() => {
            const overflow = document.documentElement.scrollWidth - window.innerWidth;
            const nav = document.querySelector('.module-nav-phone');
            if(nav && nav.scrollWidth > nav.clientWidth) throw new Error('Bottom navigation clipped');
            if(document.documentElement.dataset.style !== '${cfg.style}' || document.documentElement.dataset.mode !== '${cfg.mode}')
              throw new Error('Unexpected style or mode');
            const smallTargets = [];
            const navButtons = document.querySelectorAll('.module-nav button, .topbar button, .wapp-toolbar button, .vtabs-btn');
            for (const el of navButtons) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (getComputedStyle(el).visibility === 'hidden') continue;
              if (el.offsetWidth < 44 || el.offsetHeight < 44) smallTargets.push({ text: (el.textContent || '').trim().slice(0, 24), w: el.offsetWidth, h: el.offsetHeight });
            }
            return { overflow, smallTargets };
          })()`,
        );

        if (audit.overflow > 2) {
          failures.push(`[${cfg.name}/${mod}] Horizontal overflow: +${audit.overflow}px`);
        }
        if (audit.smallTargets.length > 0) {
          failures.push(`[${cfg.name}/${mod}] Touch targets < 44px: ${JSON.stringify(audit.smallTargets.slice(0, 3))}`);
        }
      }

      // Open Settings and verify opaque modal surface + zero overflow + >= 44px nav items
      const settingsAudit = await evalJs(
        cdp,
        sessionId,
        `(async () => {
          const btn = document.querySelector('button[aria-label="Einstellungen"], button[aria-label="Settings"], header.topbar .topbar-right > .icon-btn:last-child');
          if (!btn) return { opened: false, reason: 'settings-button-not-found' };
          btn.click();
          let modal = null;
          for (let i = 0; i < 20; i++) {
            await new Promise((r) => setTimeout(r, 100));
            modal = document.querySelector('.modal.settings');
            if (modal) break;
          }
          if (!modal) return { opened: false, reason: 'settings-modal-timeout' };
          const bg = getComputedStyle(modal).backgroundColor;
          const alphaMatch = bg.match(/rgba\\([^,]+,[^,]+,[^,]+,\\s*([0-9.]+)\\)/);
          const alpha = alphaMatch ? Number(alphaMatch[1]) : 1;
          let overflow = document.documentElement.scrollWidth - window.innerWidth;
          const smallNav = [];
          if (modal.querySelector('.settings-nav').hidden) {
            modal.querySelector('.settings-head .icon-btn').click();
            await new Promise(requestAnimationFrame);
          }
          for (const el of modal.querySelectorAll('.settings-nav-item, .settings-brand')) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (el.offsetWidth < 44 || el.offsetHeight < 44) smallNav.push({ text: (el.textContent || '').trim().slice(0, 24), w: el.offsetWidth, h: el.offsetHeight });
            const label = el.querySelector('.settings-nav-label');
            if (!label) continue;
            const bounds = label.getBoundingClientRect();
            if (label.scrollWidth > label.clientWidth + 1 || bounds.top < r.top || bounds.bottom > r.bottom) {
              throw new Error('Clipped settings label: ' + label.textContent);
            }
          }
          const search = modal.querySelector('.settings-search');
          const filter = async (value) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, value);
            search.dispatchEvent(new Event('input', { bubbles: true }));
            await new Promise(requestAnimationFrame);
          };
          await filter('Sprachsteuerung');
          if (!modal.querySelector('[data-tab="voice"]')) throw new Error('Settings search lost compound word');
          await filter('');
          modal.querySelector('[data-tab="family"]').click();
          for (let i = 0; i < 20 && !modal.querySelector('.member-edit'); i++) {
            await new Promise((r) => setTimeout(r, 100));
          }
          const body = modal.querySelector('.settings-body');
          if (!body?.querySelector('.member-edit')) return { opened: false, reason: 'family-settings-missing' };
          // A delayed update from another tab must not replace a name mid-edit.
          const key = 'fc.config.v1';
          const before = localStorage.getItem(key);
          const reload = (raw) => {
            localStorage.setItem(key, raw);
            window.dispatchEvent(new StorageEvent('storage', { key, newValue: raw }));
          };
          body.querySelector('.member-list > button.btn').click();
          await new Promise(requestAnimationFrame);
          const snapshot = localStorage.getItem(key);
          const nameInput = body.querySelector('.member-edit .field input');
          nameInput.focus();
          nameInput.select();
          document.execCommand('insertText', false, 'Ana María');
          nameInput.setSelectionRange(2, 2);
          reload(snapshot);
          await new Promise(requestAnimationFrame);
          if (document.activeElement !== nameInput || nameInput.selectionStart !== 2 || nameInput.value !== 'Ana María') {
            throw new Error('Member name or caret changed during external update');
          }
          document.execCommand('insertText', false, 'n');
          nameInput.blur();
          await new Promise(requestAnimationFrame);
          if (JSON.parse(localStorage.getItem(key)).members.at(-1)?.name !== 'Anna María') {
            throw new Error('Edited member name was not saved');
          }
          reload(before);
          await new Promise(requestAnimationFrame);
          overflow = Math.max(overflow, body.scrollWidth - body.clientWidth);
          body.scrollTop = body.scrollHeight;
          if (modal.querySelector('.settings-nav').hidden) {
            modal.querySelector('.settings-head .icon-btn').click();
            await new Promise(requestAnimationFrame);
          }
          modal.querySelector('[data-tab="backup"]').click();
          for (let i = 0; i < 20 && !modal.querySelector('.settings-data'); i++) {
            await new Promise((r) => setTimeout(r, 100));
          }
          if (!modal.querySelector('.settings-data') || modal.querySelector('.settings-body').scrollTop !== 0) {
            return { opened: false, reason: 'backup-not-at-start' };
          }
          const done = modal.querySelector('.settings-head .btn.primary');
          if (${cfg.name === 'tablet-wally-light'}) (${auditPalette.toString()})(modal,done);
          done?.click();
          return { opened: true, alpha, overflow, smallNav };
        })()`,
      );

      if (!settingsAudit.opened) {
        failures.push(`[${cfg.name}/settings] Could not open Settings modal (${settingsAudit.reason ?? 'unknown'})`);
      } else {
        if (settingsAudit.alpha < 0.92) {
          failures.push(`[${cfg.name}/settings] Settings modal not opaque enough (alpha=${settingsAudit.alpha})`);
        }
        if (settingsAudit.overflow > 2) {
          failures.push(`[${cfg.name}/settings] Horizontal overflow in Settings: +${settingsAudit.overflow}px`);
        }
        if (settingsAudit.smallNav.length > 0) {
          failures.push(`[${cfg.name}/settings] Settings nav targets < 44px: ${JSON.stringify(settingsAudit.smallNav.slice(0, 3))}`);
        }
      }
      if (cfg.name === 'tablet-wally-light') {
        await evalJs(
          cdp,
          sessionId,
          `(async () => {
          const click = async selector => {
            for (let i = 0; i < 80; i++) {
              const button = document.querySelector(selector);
              if (button) { button.click(); return; }
              await new Promise(resolve => setTimeout(resolve, 50));
            }
            throw new Error('Missing ' + selector);
          };
          await click('.module-btn[data-module="games"]');
          // the reel turns to the game first, then the big button starts it
          await click('.game-card-mines:not([aria-current="true"])');
          await click('.corner:has(.game-card-mines[aria-current="true"]) .game-start-btn');
          await click('.mines-cell');
          const now = Date.now;
          try {
            Date.now = () => now() + 245000;
            document.dispatchEvent(new Event('visibilitychange'));
            await click('.pf-mode-screensaver');
            await click('.round-pause .primary');
            if (!document.querySelector('.mines-cell.open')) throw new Error('Idle reset lost the active round');
          } finally {
            Date.now = now;
          }
        })()`,
        );
      }
    }

    if (pageErrors.length > 0) {
      failures.push(`Uncaught page/console errors (${pageErrors.length}): ${pageErrors.slice(0, 5).join(' | ')}`);
    }

    if (failures.length > 0) {
      console.error('UI smoke check FAILED:\n' + failures.map((f) => `  - ${f}`).join('\n'));
      process.exitCode = 1;
      return;
    }

    console.log(
      `UI smoke check PASSED (${matrix.length} viewport/theme combinations × ${modulesToCheck.length} views + Settings, 0 errors, 0 overflows).`,
    );
  } finally {
    cdp?.close();
    if (browser?.proc && browser.proc.exitCode === null) {
      const closed = once(browser.proc, 'exit');
      if (browser.proc.kill()) await closed;
    }
    server.close();
    try {
      rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // Windows Edge child processes may briefly hold temp profile handles after exit
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

function auditPalette(modal, button) {
  const document = modal.ownerDocument;
  const getComputedStyle = (node) => document.defaultView.getComputedStyle(node);
  const root = document.documentElement;
  const before = { ...root.dataset };
  const probe = document.createElement('span');
  modal.append(probe);
  const channel = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = (rgb) => rgb.map((v) => channel(v / 255)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0.05);
  const rgb = (color) => color.match(/\d+/g).slice(0, 3).map(Number);
  const token = (name) => {
    probe.style.color = 'var(--' + name + ')';
    return rgb(getComputedStyle(probe).color);
  };
  const check = (name, a, b) => {
    const x = luminance(a),
      y = luminance(b);
    const ratio = Math.max(x / y, y / x);
    if (ratio < 4.5) throw new Error([root.dataset.style, root.dataset.mode, name, ratio, a, b].join(' '));
  };
  try {
    for (const style of ['classic', 'wally', 'aurora', 'minimal', 'clear', 'flow', 'robot', 'minimum']) {
      for (const mode of ['light', 'dark']) {
        Object.assign(root.dataset, { style, mode, theme: mode });
        const sheet = rgb(getComputedStyle(modal).backgroundColor);
        check('muted', token('muted'), sheet);
        check('accent ink', token('accent-ink'), sheet);
        check('selection', token('accent-text'), token('accent'));
        const css = getComputedStyle(button),
          text = rgb(css.color);
        if (css.backgroundImage === 'none') {
          check('button', text, rgb(css.backgroundColor));
          continue;
        }
        const stops = css.backgroundImage.match(/rgb\([^)]+\)/g)?.map(rgb);
        if (!stops || stops.length < 2) throw new Error('Unknown gradient ' + css.backgroundImage);
        for (let i = 1; i < stops.length; i++)
          for (let j = 0; j <= 100; j++)
            check(
              'gradient',
              text,
              stops[i - 1].map((c, k) => c + ((stops[i][k] - c) * j) / 100),
            );
      }
    }
  } finally {
    probe.remove();
    for (const key of ['style', 'mode', 'theme']) {
      if (before[key]) root.dataset[key] = before[key];
      else delete root.dataset[key];
    }
  }
}
