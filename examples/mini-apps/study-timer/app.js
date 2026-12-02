(async function () {
  var HW = window.HomeWally;
  var PRESETS = [15, 25, 45];
  var presetMin = 25;
  var remainingSec = presetMin * 60;
  var running = false;
  var timer = null;
  var members = [];
  var selectedMember = '';
  var sessions = [];

  var isDe = function () {
    return (HW.language || 'de').startsWith('de');
  };

  var TXT = {
    start: function () {
      return isDe() ? 'Start' : 'Start';
    },
    pause: function () {
      return isDe() ? 'Pause' : 'Pause';
    },
    reset: function () {
      return isDe() ? 'Zurücksetzen' : 'Reset';
    },
    placeholder: function () {
      return isDe() ? 'Fach / Thema (z. B. Mathe)' : 'Subject / topic (e.g. Maths)';
    },
    logTitle: function () {
      return isDe() ? 'Abgeschlossene Einheiten' : 'Completed sessions';
    },
    empty: function () {
      return isDe() ? 'Noch keine Lernzeit erfasst.' : 'No sessions logged yet.';
    },
    minTotal: function (m) {
      return isDe() ? m + ' Min. gesamt' : m + ' min total';
    },
  };

  var elPresets = document.getElementById('presets');
  var elClock = document.getElementById('clock');
  var elMembers = document.getElementById('members');
  var elSubject = document.getElementById('subject');
  var elToggle = document.getElementById('toggle');
  var elReset = document.getElementById('reset');
  var elLogTitle = document.getElementById('log-title');
  var elTotal = document.getElementById('total');
  var elList = document.getElementById('list');

  function fmt(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function syncWidget() {
    var totalMin = sessions.reduce(function (sum, x) {
      return sum + x.minutes;
    }, 0);
    HW.widget.update({
      metric: String(totalMin),
      unit: 'min',
      label: sessions.length
        ? (sessions[0].subject || (isDe() ? 'Lernzeit' : 'Study')) + (sessions[0].who ? ' · ' + sessions[0].who : '')
        : TXT.empty(),
      items: sessions.slice(0, 4).map(function (s) {
        return { text: (s.who ? s.who + ': ' : '') + s.subject, meta: s.minutes + 'm' };
      }),
    });
  }

  function render() {
    elClock.textContent = fmt(remainingSec);
    elToggle.textContent = running ? TXT.pause() : TXT.start();
    elReset.textContent = TXT.reset();
    elSubject.placeholder = TXT.placeholder();
    elLogTitle.textContent = TXT.logTitle();

    elPresets.innerHTML = '';
    PRESETS.forEach(function (m) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'st-chip' + (presetMin === m ? ' on' : '');
      b.textContent = m + ' min';
      b.onclick = function () {
        if (running) return;
        HW.feedback.sound('select');
        presetMin = m;
        remainingSec = m * 60;
        render();
      };
      elPresets.appendChild(b);
    });

    elMembers.innerHTML = '';
    members.forEach(function (mem) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'st-chip' + (selectedMember === mem.id ? ' on' : '');
      b.textContent = mem.name;
      b.onclick = function () {
        HW.feedback.sound('select');
        selectedMember = selectedMember === mem.id ? '' : mem.id;
        render();
      };
      elMembers.appendChild(b);
    });

    var totalMin = sessions.reduce(function (sum, x) {
      return sum + x.minutes;
    }, 0);
    elTotal.textContent = TXT.minTotal(totalMin);

    elList.innerHTML = '';
    if (!sessions.length) {
      var liEmpty = document.createElement('li');
      liEmpty.innerHTML = '<span class="st-meta">' + TXT.empty() + '</span>';
      elList.appendChild(liEmpty);
      return;
    }
    sessions.slice(0, 20).forEach(function (s) {
      var li = document.createElement('li');
      var left = document.createElement('span');
      left.textContent = (s.who ? s.who + ' · ' : '') + s.subject;
      var right = document.createElement('span');
      right.className = 'st-meta';
      right.textContent = s.minutes + ' min';
      li.appendChild(left);
      li.appendChild(right);
      elList.appendChild(li);
    });
  }

  async function finishSession() {
    running = false;
    clearInterval(timer);
    timer = null;
    HW.feedback.sound('win');
    HW.feedback.haptic('combo');
    var whoObj = members.find(function (m) {
      return m.id === selectedMember;
    });
    sessions.unshift({
      subject: elSubject.value.trim() || (isDe() ? 'Lerneinheit' : 'Study block'),
      who: whoObj ? whoObj.name : '',
      minutes: presetMin,
      at: Date.now(),
    });
    sessions = sessions.slice(0, 40);
    await HW.storage.set('sessions', sessions);
    remainingSec = presetMin * 60;
    syncWidget();
    render();
  }

  elToggle.onclick = function () {
    HW.feedback.sound('select');
    HW.feedback.haptic('tap');
    if (running) {
      running = false;
      clearInterval(timer);
      timer = null;
    } else {
      running = true;
      timer = setInterval(function () {
        remainingSec -= 1;
        if (remainingSec <= 0) void finishSession();
        else elClock.textContent = fmt(remainingSec);
      }, 1000);
    }
    render();
  };

  elReset.onclick = function () {
    running = false;
    clearInterval(timer);
    timer = null;
    remainingSec = presetMin * 60;
    render();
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
    var saved = await HW.storage.get('sessions');
    if (Array.isArray(saved)) sessions = saved;
  } catch (e) {}

  syncWidget();
  render();
})();
