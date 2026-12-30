/** HTML scenes for scripts/explain-images.mjs. Texts live here so DE and EN stay side by side. */
import qrcode from 'qrcode-generator';

const TEXT = {
  de: {
    together: {
      title: 'Eine Wand für alle. Ein Handy für jeden.',
      sub: 'HomeWally hängt als gemeinsames Tablet in Küche oder Flur. Wer mag, nimmt es auf dem eigenen Handy mit.',
      wall: ['Wand-Tablet', 'Für alle im Haushalt: im Vorbeigehen sehen, was heute ansteht.'],
      phone: ['Eigenes Handy', 'Auf eine Person eingestellt: mein Tag, unterwegs abhaken, den Haushalt im Blick.'],
      note: 'Damit Tablet und Handys denselben Stand zeigen, wird einmalig die Familienverbindung eingerichtet.',
    },
    setup: {
      title: 'So verbindest du mehrere Geräte',
      steps: [
        [
          'Admin-Handy einrichten',
          'Am besten das Handy eines Elternteils. Einmalig das eigene Familien-Backend anlegen, dann per QR-Code einladen.',
        ],
        ['Wand-Tablet koppeln', 'QR-Code vom Admin-Handy scannen und den Prüfwert auf beiden Geräten vergleichen.'],
        ['Weitere Handys dazunehmen', 'Genauso koppeln und unter „Wem gehört dieses Gerät?“ die eigene Person wählen.'],
      ],
      roles: ['Rolle: Administration', 'Rolle: Bearbeiten', 'Rolle: Bearbeiten oder Nur lesen'],
    },
    modes: {
      title: 'So lässt sich HomeWally betreiben',
      app: 'Womit öffnest du HomeWally?',
      data: 'Wo liegen die Daten?',
      apps: [
        ['Android-App', 'Empfohlen', 'Voller Funktionsumfang, auch als Startbildschirm fürs Wand-Tablet. Zurzeit im internen Test.'],
        ['Web-App (PWA)', 'Verfügbar', 'Über GitHub Pages im Browser öffnen und installieren. Einzelne Funktionen sind eingeschränkt.'],
      ],
      stores: [
        ['Nur auf dem Gerät', 'Standard', 'Kein Konto, keine Einrichtung. Jedes Gerät führt seinen eigenen Stand.'],
        ['Eigenes Firebase-Projekt', 'Verfügbar', 'Tablet und Handys teilen einen Stand. Die Daten liegen in deinem Projekt bei Google.'],
      ],
      note: 'Beides ist frei kombinierbar. Einen zentralen HomeWally-Server gibt es nicht.',
    },
  },
  en: {
    together: {
      title: 'One wall for everyone. One phone for each.',
      sub: 'HomeWally lives on a shared tablet in the kitchen or hallway. Anyone can also take it along on their own phone.',
      wall: ['Wall tablet', 'For the whole household: see what is on today as you walk past.'],
      phone: ['Your own phone', 'Set to one person: my day, ticking things off on the go, the household at a glance.'],
      note: 'A one-time family connection setup keeps the tablet and phones on the same page.',
    },
    setup: {
      title: 'How to connect several devices',
      steps: [
        ['Set up the admin phone', 'Ideally a parent’s phone. Create the family’s own backend once, then invite others with a QR code.'],
        ['Pair the wall tablet', 'Scan the QR code from the admin phone and compare the code shown on both devices.'],
        ['Add more phones', 'Pair them the same way and pick yourself under “Who uses this device?”.'],
      ],
      roles: ['Role: Administrator', 'Role: Edit', 'Role: Edit or Read only'],
    },
    modes: {
      title: 'Ways to run HomeWally',
      app: 'How do you open HomeWally?',
      data: 'Where does the data live?',
      apps: [
        ['Android app', 'Recommended', 'All features, and it can be the home screen of your wall tablet. Currently in internal testing.'],
        ['Web app (PWA)', 'Available', 'Open it in the browser via GitHub Pages and install it. Some features are limited.'],
      ],
      stores: [
        ['On the device only', 'Default', 'No account, no setup. Each device keeps its own data.'],
        ['Your own Firebase project', 'Available', 'Tablet and phones share the same data. It is stored in your own project at Google.'],
      ],
      note: 'Combine either app with either option. There is no central HomeWally server.',
    },
  },
};

const CSS = `
*{box-sizing:border-box;margin:0}
body{width:1600px;height:100vh;overflow:hidden;background:#f3f1ec;color:#1d1b3a;font-family:'Segoe UI',system-ui,sans-serif;padding:64px 80px;position:relative}
h1{font-size:54px;line-height:1.12;letter-spacing:-.02em;font-weight:700}
h2{font-size:28px;font-weight:700}
p{font-size:23px;line-height:1.42;color:#4d4a6b}
.tablet{border:14px solid #17152e;border-radius:30px;background:#17152e;overflow:hidden}
.phone{border:9px solid #17152e;border-radius:40px;background:#17152e;overflow:hidden}
.tablet img,.phone img{display:block;width:100%;border-radius:16px}
.phone img{border-radius:30px}
.note{font-size:21px;color:#4d4a6b}
.card{background:#fff;border-radius:24px;padding:30px 32px}
.state{display:inline-block;font-size:18px;font-weight:600;border-radius:8px;padding:5px 12px;background:#e4e1f7;color:#322b7c;white-space:nowrap}
`;
const page = (css, body) => `<!doctype html><meta charset="utf-8"><style>${CSS}${css}</style><body>${body}`;

function together(t, img) {
  return {
    height: 1140,
    html: page(
      `.sub{font-size:26px;margin-top:14px;max-width:1440px}
      .tablet{position:absolute;left:80px;top:248px;width:960px}
      .phone{position:absolute;width:236px;top:300px}
      .p1{left:1092px}.p2{left:1284px;top:356px}
      .cap{position:absolute;top:892px}.cap p{margin-top:6px}
      .note{position:absolute;left:80px;right:80px;bottom:44px;border-top:2px solid #d8d4ca;padding-top:18px}`,
      `<h1>${t.title}</h1><p class="sub">${t.sub}</p>
      <div class="tablet"><img src="${img.wall}"></div>
      <div class="phone p1"><img src="${img.home}"></div><div class="phone p2"><img src="${img.myday}"></div>
      <div class="cap" style="left:80px;width:900px"><h2>${t.wall[0]}</h2><p>${t.wall[1]}</p></div>
      <div class="cap" style="left:1092px;width:440px"><h2>${t.phone[0]}</h2><p>${t.phone[1]}</p></div>
      <p class="note">${t.note}</p>`,
    ),
  };
}

function setup(t, img, icon) {
  // Points to the public website. A real invitation is created by the app and must never end up in an image.
  const code = qrcode(0, 'M');
  code.addData('https://indigo-dev.github.io/homewally/');
  code.make();
  const qr = code.createSvgTag({ cellSize: 5, margin: 10 });
  const visuals = [
    `<div class="phone qr"><div><img src="${icon}" alt="">${qr}</div></div>`,
    `<div class="tablet" style="width:400px"><img src="${img.wall}"></div>`,
    `<div class="phone" style="width:190px"><img src="${img.myday}"></div>`,
  ];
  return {
    height: 880,
    html: page(
      `.row{display:grid;grid-template-columns:repeat(3,1fr);gap:56px;margin-top:44px}
      .vis{height:400px;display:flex;align-items:center;justify-content:center}
      .qr{width:190px;height:372px}.qr>div{height:100%;border-radius:30px;background:#2a2560;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px}.qr img{width:56px;border-radius:12px}.qr svg{width:148px;height:148px;border-radius:12px}
      h2{margin:20px 0 10px}
      .bars{display:grid;grid-template-columns:repeat(3,1fr);gap:56px;position:absolute;left:80px;right:80px;bottom:52px}
      .bars div{border-top:5px solid #1d1b3a;padding-top:12px;font-size:21px;font-weight:600}`,
      `<h1>${t.title}</h1><div class="row">${t.steps
        .map(([h, p], i) => `<div><div class="vis">${visuals[i]}</div><h2>${i + 1}. ${h}</h2><p>${p}</p></div>`)
        .join('')}</div><div class="bars">${t.roles.map((r) => `<div>${r}</div>`).join('')}</div>`,
    ),
  };
}

function modes(t) {
  const card = ([h, s, p]) => `<div class="card"><div class="top"><h2>${h}</h2><span class="state">${s}</span></div><p>${p}</p></div>`;
  return {
    height: 770,
    html: page(
      `h3{font-size:25px;font-weight:600;margin:38px 0 16px}
      .grid{display:grid;gap:24px}.a,.d{grid-template-columns:1fr 1fr}
      .top{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin-bottom:12px}
      .note{margin-top:32px}`,
      `<h1>${t.title}</h1><h3>${t.app}</h3><div class="grid a">${t.apps.map(card).join('')}</div>
      <h3>${t.data}</h3><div class="grid d">${t.stores.map(card).join('')}</div><p class="note">${t.note}</p>`,
    ),
  };
}

export function scenes(lang, img, icon) {
  const t = TEXT[lang];
  return {
    'wall-and-phones': together(t.together, img),
    'getting-started': setup(t.setup, img, icon),
    'operating-modes': modes(t.modes),
  };
}
