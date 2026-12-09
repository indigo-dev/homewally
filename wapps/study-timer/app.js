(async function () {
  var HW = window.HomeWally;
  var RING_R = 66;
  var RING_C = 2 * Math.PI * RING_R;

  var CATEGORIES = [
    {
      id: 'kitchen',
      icon: '🍳',
      de: 'Küche',
      en: 'Kitchen',
      presets: [
        { icon: '🫖', de: 'Tee ziehen', en: 'Steep tea', min: 3 },
        { icon: '🥚', de: 'Weiches Ei', en: 'Soft egg', min: 6 },
        { icon: '🍝', de: 'Nudeln', en: 'Pasta', min: 10 },
        { icon: '🍕', de: 'Pizza / Ofen', en: 'Pizza / Oven', min: 15 },
        { icon: '🥘', de: 'Auflauf', en: 'Casserole', min: 30 },
        { icon: '🍰', de: 'Kuchen', en: 'Cake', min: 45 },
      ],
    },
    {
      id: 'focus',
      icon: '🎯',
      de: 'Fokus',
      en: 'Focus',
      presets: [
        { icon: '⚡', de: 'Kurz-Sprint', en: 'Quick sprint', min: 15, pomodoro: true },
        { icon: '🍅', de: 'Pomodoro', en: 'Pomodoro', min: 25, pomodoro: true },
        { icon: '📐', de: 'Mathe lernen', en: 'Maths study', min: 25, pomodoro: true },
        { icon: '📖', de: 'Hausaufgaben', en: 'Homework', min: 30, pomodoro: true },
        { icon: '🧠', de: 'Deep Work', en: 'Deep work', min: 45, pomodoro: true },
        { icon: '☕', de: 'Kurze Pause', en: 'Short break', min: 5 },
      ],
    },
    {
      id: 'family',
      icon: '🏠',
      de: 'Alltag',
      en: 'Family',
      presets: [
        { icon: '🪥', de: 'Zähneputzen', en: 'Brush teeth', min: 3 },
        { icon: '🧹', de: 'Aufräumen', en: 'Tidy up', min: 10 },
        { icon: '📚', de: 'Lesezeit', en: 'Reading time', min: 15 },
        { icon: '🎹', de: 'Instrument üben', en: 'Practice music', min: 20 },
        { icon: '🎮', de: 'Medienzeit', en: 'Screen time', min: 30 },
        { icon: '🧺', de: 'Waschmaschine', en: 'Laundry', min: 60 },
      ],
    },
  ];

  var members = [];
  var activeCategory = 'kitchen';
  var selectedMemberId = '';
  var filterMemberId = '';
  var activeTimers = [];
  var sessions = [];
  var tickHandle = null;

  var isDe = function () {
    return (HW.language || 'de').startsWith('de');
  };

  function tr(de, en) {
    return isDe() ? de : en;
  }

  function todayYmd() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function ymdOf(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fmtClock(sec) {
    var safe = Math.max(0, Math.ceil(sec));
    var h = Math.floor(safe / 3600);
    var m = Math.floor((safe % 3600) / 60);
    var s = safe % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function fmtTimeOfDay(ts) {
    var d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function findMember(id) {
    if (!id) return null;
    for (var i = 0; i < members.length; i++) {
      if (members[i].id === id) return members[i];
    }
    return null;
  }

  function makeAvatar(member, small) {
    var span = document.createElement('span');
    var isEmoji = member.avatar && member.avatar.type === 'emoji' && member.avatar.value;
    span.className = 'tm-av' + (small ? ' sm' : '') + (isEmoji ? ' emoji' : '');
    span.style.setProperty('--m-color', member.color || 'var(--accent)');
    if (isEmoji) {
      span.textContent = member.avatar.value;
    } else {
      var parts = (member.name || '?').trim().split(/\s+/);
      span.textContent = parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : (parts[0] || '?').slice(0, 2).toUpperCase();
    }
    return span;
  }

  function remainingSecondsOf(t) {
    if (t.done) return 0;
    if (t.paused) return Math.max(0, t.remainingSec || 0);
    return Math.max(0, (t.endsAt - Date.now()) / 1000);
  }

  async function persistAll() {
    try {
      await HW.storage.set('activeTimers', activeTimers);
      await HW.storage.set('sessions', sessions);
    } catch (e) {}
    syncWidget();
  }

  function syncWidget() {
    var running = activeTimers
      .filter(function (t) {
        return !t.done;
      })
      .sort(function (a, b) {
        return remainingSecondsOf(a) - remainingSecondsOf(b);
      });
    var today = todayYmd();
    var todaySessions = sessions.filter(function (s) {
      return ymdOf(s.at) === today;
    });
    var todayMin = todaySessions.reduce(function (sum, x) {
      return sum + (x.minutes || 0);
    }, 0);

    if (running.length > 0) {
      var first = running[0];
      var remMin = Math.max(1, Math.ceil(remainingSecondsOf(first) / 60));
      var who = findMember(first.memberId);
      var activeCount = running.filter(function (t) {
        return !t.paused;
      }).length;
      HW.widget.update({
        metric: String(remMin),
        unit: 'min',
        badge:
          activeCount > 1
            ? activeCount + ' ' + tr('aktiv', 'active')
            : first.paused
              ? first.started === false
                ? tr('bereit', 'ready')
                : tr('pausiert', 'paused')
              : tr('läuft', 'running'),
        label: first.icon + ' ' + first.label + (who ? ' · ' + who.name : ''),
        items: running.slice(0, 4).map(function (t) {
          var m = findMember(t.memberId);
          return {
            text: t.icon + ' ' + t.label + (m ? ' (' + m.name + ')' : ''),
            meta: fmtClock(remainingSecondsOf(t)),
          };
        }),
      });
      return;
    }

    HW.widget.update({
      metric: String(todayMin),
      unit: 'min',
      label: todaySessions.length ? tr('Heute erledigt', 'Done today') : tr('Bereit für den nächsten Timer', 'Ready for your next timer'),
      items: sessions.slice(0, 4).map(function (s) {
        var m = findMember(s.memberId);
        var whoName = m ? m.name : s.who || '';
        return {
          text: (s.icon || '⏱️') + ' ' + s.subject + (whoName ? ' · ' + whoName : ''),
          meta: s.minutes + 'm',
        };
      }),
    });
  }

  function startTimer(opts) {
    var mins = Math.max(1, Math.min(180, Math.round(opts.minutes || 15)));
    var totalSec = mins * 60;
    var now = Date.now();
    var autoStart = Boolean(opts.autoStart);
    var item = {
      id: 'tm-' + now + '-' + Math.random().toString(36).slice(2, 6),
      label: (opts.label || '').trim() || tr('Timer', 'Timer'),
      icon: opts.icon || '⏱️',
      category: opts.category || activeCategory,
      memberId: opts.memberId !== undefined ? opts.memberId : selectedMemberId,
      totalSec: totalSec,
      remainingSec: totalSec,
      endsAt: autoStart ? now + totalSec * 1000 : null,
      paused: !autoStart,
      started: autoStart,
      done: false,
      pomodoro: Boolean(opts.pomodoro),
    };
    activeTimers.unshift(item);
    activeTimers = activeTimers.slice(0, 8);
    HW.feedback.sound('select');
    HW.feedback.haptic('tap');
    void persistAll();
    render();
    ensureTick();
  }

  function logCompletedTimer(t, elapsedMinutes) {
    var mins = Math.max(1, Math.round(elapsedMinutes || t.totalSec / 60));
    var member = findMember(t.memberId);
    sessions.unshift({
      id: 'log-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      subject: t.label,
      icon: t.icon,
      category: t.category,
      memberId: t.memberId || '',
      who: member ? member.name : '',
      minutes: mins,
      at: Date.now(),
    });
    sessions = sessions.slice(0, 60);
  }

  function checkCompletions() {
    var changed = false;
    var now = Date.now();
    for (var i = 0; i < activeTimers.length; i++) {
      var t = activeTimers[i];
      if (!t.done && !t.paused && t.endsAt <= now) {
        t.done = true;
        t.remainingSec = 0;
        logCompletedTimer(t, t.totalSec / 60);
        HW.feedback.sound('win');
        HW.feedback.haptic('combo');
        changed = true;
      }
    }
    if (changed) {
      void persistAll();
      render();
    }
    return changed;
  }

  function updateLiveClocks() {
    if (checkCompletions()) return;
    var hasRunning = false;
    activeTimers.forEach(function (t) {
      if (t.done || t.paused) return;
      hasRunning = true;
      var rem = remainingSecondsOf(t);
      var clockEl = document.querySelector('[data-clock-id="' + t.id + '"]');
      if (clockEl) clockEl.textContent = fmtClock(rem);
      var ringEl = document.querySelector('[data-ring-id="' + t.id + '"]');
      if (ringEl) {
        var frac = t.totalSec > 0 ? Math.max(0, Math.min(1, rem / t.totalSec)) : 0;
        ringEl.style.strokeDashoffset = String(RING_C * (1 - frac));
      }
    });
    if (!hasRunning && tickHandle) {
      clearInterval(tickHandle);
      tickHandle = null;
    }
  }

  function ensureTick() {
    var anyRunning = activeTimers.some(function (t) {
      return !t.done && !t.paused;
    });
    if (anyRunning && !tickHandle) {
      tickHandle = setInterval(updateLiveClocks, 500);
    } else if (!anyRunning && tickHandle) {
      clearInterval(tickHandle);
      tickHandle = null;
    }
  }

  var elStage = document.getElementById('active-stage');
  var elCats = document.getElementById('cats');
  var elMembers = document.getElementById('members');
  var elPresets = document.getElementById('presets');
  var elForm = document.getElementById('custom-form');
  var elLabelInput = document.getElementById('label-input');
  var elMinInput = document.getElementById('min-input');
  var elMinUnit = document.getElementById('min-unit');
  var elMinDec = document.getElementById('min-dec');
  var elMinInc = document.getElementById('min-inc');
  var elStartBtn = document.getElementById('start-btn');
  var elLogTitle = document.getElementById('log-title');
  var elTodaySummary = document.getElementById('today-summary');
  var elTodayTotal = document.getElementById('today-total');
  var elMemberStats = document.getElementById('member-stats');
  var elLogFilter = document.getElementById('log-filter');
  var elList = document.getElementById('list');

  function renderActiveStage() {
    elStage.innerHTML = '';
    if (!activeTimers.length) {
      elStage.className = 'tm-stage is-empty';
      var hero = document.createElement('div');
      hero.className = 'tm-hero-empty';
      var orb = document.createElement('span');
      orb.className = 'tm-hero-orb';
      orb.textContent = '⏱️';
      var copy = document.createElement('div');
      var h1 = document.createElement('h1');
      h1.textContent = tr('Kein Timer aktiv', 'No active timer');
      var p = document.createElement('p');
      p.textContent = tr(
        'Starte einen Küchen-, Fokus- oder Alltags-Timer unten – auch mehrere gleichzeitig.',
        'Start a kitchen, focus or family timer below — even multiple at once.',
      );
      copy.appendChild(h1);
      copy.appendChild(p);
      hero.appendChild(orb);
      hero.appendChild(copy);
      elStage.appendChild(hero);
      return;
    }

    elStage.className = 'tm-stage';
    activeTimers.forEach(function (t) {
      var member = findMember(t.memberId);
      var rem = remainingSecondsOf(t);
      var frac = t.totalSec > 0 ? Math.max(0, Math.min(1, rem / t.totalSec)) : 0;

      var card = document.createElement('article');
      card.className = 'tm-card tm-timer-card' + (t.done ? ' is-done' : '');
      if (member && member.color) card.style.setProperty('--t-color', member.color);

      var top = document.createElement('div');
      top.className = 'tm-timer-top';
      var title = document.createElement('div');
      title.className = 'tm-timer-title';
      title.textContent = t.icon + ' ' + t.label;
      top.appendChild(title);

      if (member) {
        var whoTag = document.createElement('span');
        whoTag.className = 'tm-meta';
        whoTag.appendChild(makeAvatar(member, true));
        var nameSpan = document.createElement('span');
        nameSpan.textContent = member.name;
        whoTag.appendChild(nameSpan);
        top.appendChild(whoTag);
      }
      card.appendChild(top);

      var ringWrap = document.createElement('div');
      ringWrap.className = 'tm-ring-wrap';
      var svgNS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'tm-ring');
      svg.setAttribute('viewBox', '0 0 160 160');
      var cBg = document.createElementNS(svgNS, 'circle');
      cBg.setAttribute('class', 'tm-ring-bg');
      cBg.setAttribute('cx', '80');
      cBg.setAttribute('cy', '80');
      cBg.setAttribute('r', String(RING_R));
      var cFg = document.createElementNS(svgNS, 'circle');
      cFg.setAttribute('class', 'tm-ring-fg');
      cFg.setAttribute('data-ring-id', t.id);
      cFg.setAttribute('cx', '80');
      cFg.setAttribute('cy', '80');
      cFg.setAttribute('r', String(RING_R));
      cFg.setAttribute('stroke-dasharray', String(RING_C));
      cFg.setAttribute('stroke-dashoffset', String(t.done ? 0 : RING_C * (1 - frac)));
      svg.appendChild(cBg);
      svg.appendChild(cFg);
      ringWrap.appendChild(svg);

      var center = document.createElement('div');
      center.className = 'tm-ring-center';
      var clock = document.createElement('div');
      clock.className = 'tm-clock';
      clock.setAttribute('data-clock-id', t.id);
      clock.textContent = t.done ? '✓' : fmtClock(rem);
      var ends = document.createElement('div');
      ends.className = 'tm-ends';
      ends.textContent = t.done
        ? tr('Fertig!', 'Done!')
        : t.paused
          ? t.started === false
            ? tr('Bereit', 'Ready')
            : tr('Pausiert', 'Paused')
          : tr('bis ', 'until ') + fmtTimeOfDay(t.endsAt);
      center.appendChild(clock);
      center.appendChild(ends);
      ringWrap.appendChild(center);
      card.appendChild(ringWrap);

      var ctrls = document.createElement('div');
      ctrls.className = 'tm-controls';

      if (t.done) {
        if (t.pomodoro) {
          var brk = document.createElement('button');
          brk.type = 'button';
          brk.className = 'tm-btn sm primary';
          brk.textContent = '☕ ' + tr('5 Min Pause', '5 min break');
          brk.onclick = function () {
            activeTimers = activeTimers.filter(function (x) {
              return x.id !== t.id;
            });
            startTimer({ label: tr('Kurze Pause', 'Short break'), icon: '☕', category: 'focus', memberId: t.memberId, minutes: 5 });
          };
          ctrls.appendChild(brk);
        }
        var okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'tm-btn sm ok';
        okBtn.textContent = tr('Schließen', 'Dismiss');
        okBtn.onclick = function () {
          HW.feedback.sound('select');
          activeTimers = activeTimers.filter(function (x) {
            return x.id !== t.id;
          });
          void persistAll();
          render();
        };
        ctrls.appendChild(okBtn);
      } else {
        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'tm-btn sm ' + (t.paused ? 'primary' : '');
        toggle.textContent = t.paused
          ? t.started === false
            ? '▶ ' + tr('Starten', 'Start')
            : '▶ ' + tr('Weiter', 'Resume')
          : '⏸ ' + tr('Pause', 'Pause');
        toggle.onclick = function () {
          HW.feedback.sound('select');
          HW.feedback.haptic('tap');
          if (t.paused) {
            t.started = true;
            t.paused = false;
            t.endsAt = Date.now() + (t.remainingSec || 0) * 1000;
          } else {
            t.remainingSec = remainingSecondsOf(t);
            t.paused = true;
          }
          void persistAll();
          render();
          ensureTick();
        };
        ctrls.appendChild(toggle);

        var plus = document.createElement('button');
        plus.type = 'button';
        plus.className = 'tm-btn sm';
        plus.textContent = '+5m';
        plus.onclick = function () {
          HW.feedback.sound('select');
          t.totalSec += 300;
          if (t.paused) t.remainingSec = (t.remainingSec || 0) + 300;
          else t.endsAt += 300 * 1000;
          void persistAll();
          render();
        };
        ctrls.appendChild(plus);

        var finish = document.createElement('button');
        finish.type = 'button';
        finish.className = 'tm-btn sm';
        finish.textContent = '✓';
        finish.title = tr('Jetzt abschließen', 'Finish now');
        finish.onclick = function () {
          var elapsedMin = Math.max(1, Math.round((t.totalSec - remainingSecondsOf(t)) / 60));
          logCompletedTimer(t, elapsedMin);
          activeTimers = activeTimers.filter(function (x) {
            return x.id !== t.id;
          });
          HW.feedback.sound('done');
          HW.feedback.haptic('match');
          void persistAll();
          render();
          ensureTick();
        };
        ctrls.appendChild(finish);

        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'tm-btn sm ghost';
        cancel.textContent = '×';
        cancel.title = tr('Abbrechen', 'Cancel');
        cancel.onclick = function () {
          activeTimers = activeTimers.filter(function (x) {
            return x.id !== t.id;
          });
          void persistAll();
          render();
          ensureTick();
        };
        ctrls.appendChild(cancel);
      }

      card.appendChild(ctrls);
      elStage.appendChild(card);
    });
  }

  function renderBuilder() {
    elCats.innerHTML = '';
    CATEGORIES.forEach(function (cat) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tm-chip' + (activeCategory === cat.id ? ' on' : '');
      b.textContent = cat.icon + ' ' + tr(cat.de, cat.en);
      b.onclick = function () {
        HW.feedback.sound('select');
        activeCategory = cat.id;
        renderBuilder();
      };
      elCats.appendChild(b);
    });

    elMembers.innerHTML = '';
    if (members.length) {
      var famChip = document.createElement('button');
      famChip.type = 'button';
      famChip.className = 'tm-chip' + (selectedMemberId === '' ? ' on' : '');
      famChip.textContent = '👨‍👩‍👧 ' + tr('Familie', 'Family');
      famChip.onclick = function () {
        HW.feedback.sound('select');
        selectedMemberId = '';
        renderBuilder();
      };
      elMembers.appendChild(famChip);

      members.forEach(function (mem) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tm-chip member-chip' + (selectedMemberId === mem.id ? ' on' : '');
        b.style.setProperty('--m-color', mem.color || 'var(--accent)');
        b.appendChild(makeAvatar(mem, false));
        var label = document.createElement('span');
        label.textContent = mem.name;
        b.appendChild(label);
        b.onclick = function () {
          HW.feedback.sound('select');
          selectedMemberId = selectedMemberId === mem.id ? '' : mem.id;
          renderBuilder();
        };
        elMembers.appendChild(b);
      });
    }

    var currentCat =
      CATEGORIES.find(function (c) {
        return c.id === activeCategory;
      }) || CATEGORIES[0];

    elPresets.innerHTML = '';
    currentCat.presets.forEach(function (p) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tm-preset';
      var top = document.createElement('div');
      top.className = 'tm-preset-top';
      var ico = document.createElement('span');
      ico.className = 'tm-preset-ico';
      ico.textContent = p.icon;
      var minTag = document.createElement('span');
      minTag.className = 'tm-preset-min';
      minTag.textContent = p.min + ' min';
      top.appendChild(ico);
      top.appendChild(minTag);
      var name = document.createElement('span');
      name.className = 'tm-preset-name';
      name.textContent = tr(p.de, p.en);
      btn.appendChild(top);
      btn.appendChild(name);
      btn.onclick = function () {
        startTimer({
          label: tr(p.de, p.en),
          icon: p.icon,
          category: currentCat.id,
          minutes: p.min,
          pomodoro: Boolean(p.pomodoro),
        });
      };
      elPresets.appendChild(btn);
    });

    elLabelInput.placeholder = tr('Eigener Timer (z. B. Braten, Vokabeln …)', 'Custom timer (e.g. Roast, Vocab …)');
    elMinUnit.textContent = tr('Min.', 'min');
    elStartBtn.textContent = '+ ' + tr('Hinzufügen', 'Add');
  }

  function renderSide() {
    elLogTitle.textContent = tr('Verlauf & Statistik', 'History & stats');
    var today = todayYmd();
    var todaySessions = sessions.filter(function (s) {
      return ymdOf(s.at) === today;
    });
    var todayMin = todaySessions.reduce(function (sum, x) {
      return sum + (x.minutes || 0);
    }, 0);
    elTodaySummary.textContent = tr('Heute abgeschlossen', 'Completed today');
    elTodayTotal.textContent = todayMin + ' ' + tr('Min.', 'min');

    // Per-member today summary pills
    elMemberStats.innerHTML = '';
    var minsByMember = {};
    todaySessions.forEach(function (s) {
      if (!s.memberId) return;
      minsByMember[s.memberId] = (minsByMember[s.memberId] || 0) + (s.minutes || 0);
    });
    members.forEach(function (mem) {
      var m = minsByMember[mem.id];
      if (!m) return;
      var pill = document.createElement('span');
      pill.className = 'tm-stat-pill';
      pill.style.setProperty('--m-color', mem.color || 'var(--accent)');
      pill.appendChild(makeAvatar(mem, true));
      var txt = document.createElement('span');
      txt.textContent = mem.name + ' · ' + m + 'm';
      pill.appendChild(txt);
      elMemberStats.appendChild(pill);
    });

    // Person filter pills
    elLogFilter.innerHTML = '';
    if (members.length > 0 && sessions.length > 0) {
      var allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'tm-chip' + (filterMemberId === '' ? ' on' : '');
      allBtn.textContent = tr('Alle', 'All');
      allBtn.onclick = function () {
        filterMemberId = '';
        renderSide();
      };
      elLogFilter.appendChild(allBtn);

      members.forEach(function (mem) {
        var hasAny = sessions.some(function (s) {
          return s.memberId === mem.id;
        });
        if (!hasAny) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tm-chip member-chip' + (filterMemberId === mem.id ? ' on' : '');
        b.style.setProperty('--m-color', mem.color || 'var(--accent)');
        b.appendChild(makeAvatar(mem, true));
        var n = document.createElement('span');
        n.textContent = mem.name;
        b.appendChild(n);
        b.onclick = function () {
          filterMemberId = filterMemberId === mem.id ? '' : mem.id;
          renderSide();
        };
        elLogFilter.appendChild(b);
      });
    }

    var filtered = filterMemberId
      ? sessions.filter(function (s) {
          return s.memberId === filterMemberId;
        })
      : sessions;

    elList.innerHTML = '';
    if (!filtered.length) {
      var emptyLi = document.createElement('li');
      var span = document.createElement('span');
      span.className = 'tm-meta';
      span.textContent = tr('Noch keine abgeschlossenen Timer.', 'No completed timers yet.');
      emptyLi.appendChild(span);
      elList.appendChild(emptyLi);
      return;
    }

    filtered.slice(0, 25).forEach(function (s) {
      var mem = findMember(s.memberId);
      var li = document.createElement('li');
      if (mem && mem.color) li.style.setProperty('--m-color', mem.color);

      var ico = document.createElement('span');
      ico.className = 'tm-row-ico';
      ico.textContent = s.icon || '⏱️';
      li.appendChild(ico);

      var main = document.createElement('div');
      main.className = 'tm-row-main';
      var title = document.createElement('div');
      title.className = 'tm-row-title';
      title.textContent = s.subject;
      var meta = document.createElement('div');
      meta.className = 'tm-meta';
      if (mem) {
        meta.appendChild(makeAvatar(mem, true));
        var mn = document.createElement('span');
        mn.textContent = mem.name + ' ·';
        meta.appendChild(mn);
      } else if (s.who) {
        var wn = document.createElement('span');
        wn.textContent = s.who + ' ·';
        meta.appendChild(wn);
      }
      var dur = document.createElement('span');
      dur.textContent = s.minutes + ' min · ' + fmtTimeOfDay(s.at);
      meta.appendChild(dur);
      main.appendChild(title);
      main.appendChild(meta);
      li.appendChild(main);

      var actions = document.createElement('div');
      actions.className = 'tm-row-actions';
      var repeat = document.createElement('button');
      repeat.type = 'button';
      repeat.className = 'tm-btn sm';
      repeat.textContent = '↻';
      repeat.title = tr('Nochmal starten', 'Start again');
      repeat.onclick = function () {
        startTimer({
          label: s.subject,
          icon: s.icon || '⏱️',
          category: s.category || 'focus',
          memberId: s.memberId || '',
          minutes: s.minutes,
        });
      };
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'tm-btn sm ghost';
      del.textContent = '×';
      del.title = tr('Eintrag löschen', 'Delete entry');
      del.onclick = function () {
        sessions = sessions.filter(function (x) {
          return x !== s;
        });
        void persistAll();
        renderSide();
      };
      actions.appendChild(repeat);
      actions.appendChild(del);
      li.appendChild(actions);
      elList.appendChild(li);
    });
  }

  function render() {
    renderActiveStage();
    renderBuilder();
    renderSide();
  }

  elMinDec.onclick = function () {
    var v = Math.max(1, (parseInt(elMinInput.value, 10) || 15) - 5);
    elMinInput.value = String(v);
  };
  elMinInc.onclick = function () {
    var v = Math.min(180, (parseInt(elMinInput.value, 10) || 15) + 5);
    elMinInput.value = String(v);
  };
  elForm.onsubmit = function (ev) {
    ev.preventDefault();
    var mins = parseInt(elMinInput.value, 10) || 15;
    var catObj =
      CATEGORIES.find(function (c) {
        return c.id === activeCategory;
      }) || CATEGORIES[0];
    startTimer({
      label: elLabelInput.value.trim() || tr(catObj.de, catObj.en) + '-' + tr('Timer', 'Timer'),
      icon: catObj.icon,
      category: activeCategory,
      minutes: mins,
      pomodoro: activeCategory === 'focus',
    });
    elLabelInput.value = '';
  };

  HW.onThemeChange(function () {
    render();
  });

  try {
    members = (await HW.family.list()) || [];
  } catch (e) {
    members = [];
  }
  try {
    var savedActive = await HW.storage.get('activeTimers');
    if (Array.isArray(savedActive)) activeTimers = savedActive;
  } catch (e) {}
  try {
    var savedSessions = await HW.storage.get('sessions');
    if (Array.isArray(savedSessions)) sessions = savedSessions;
  } catch (e) {}

  checkCompletions();
  syncWidget();
  render();
  ensureTick();
})();
