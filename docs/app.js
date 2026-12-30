'use strict';

const $ = selector => document.querySelector(selector);
const stage = $('#stage');
const trial = $('#trial');
const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const button = text => `<button id="next" class="primary">${text} ${icon('arrow')}</button>`;
const back = () => `<button id="back">${t.back}</button>`;
const pct = value => value == null ? '—' : (value * 100).toFixed(1) + '%';
let t, session, phase, blocks, block, index, active, frame, file;
let rows = [];

function newId() {
  $('#participant').value = 'P-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase();
}

function language(lang) {
  document.documentElement.lang = lang;
  t = translations[lang];
  for (const el of document.querySelectorAll('[data-text]')) el.textContent = t[el.dataset.text];
  for (const el of document.querySelectorAll('#language button')) el.setAttribute('aria-pressed', el.lang === lang);
  $('#generate').title = t.generate;
  $('#generate').setAttribute('aria-label', t.generate);
  $('#participant').title = t.idRule;
}

function home() {
  session = file = null;
  rows = [];
  $('#language').hidden = $('#home').hidden = false;
  $('#phase').hidden = stage.hidden = true;
  stage.replaceChildren();
  newId();
  window.scrollTo(0, 0);
}

function screen(label, content, next) {
  document.body.classList.remove('presenting');
  trial.hidden = true;
  $('#phase').textContent = label;
  stage.innerHTML = `<div class="panel">${content}</div>`;
  if (next) $('#next').onclick = next;
  if ($('#back')) $('#back').onclick = home;
  stage.focus({preventScroll:true});
  window.scrollTo(0, 0);
}

function keys() {
  return `<div class="keys"><span><kbd>F</kbd>${t.same}</span><span><kbd>J</kbd>${t.different}</span></div>`;
}

$('#setup').onsubmit = event => {
  event.preventDefault();
  const demo = event.submitter === $('#demo');
  $('#language').hidden = $('#home').hidden = true;
  $('#phase').hidden = stage.hidden = false;
  screen(demo ? t.demo : t.practice, `
    <div class="instructions">
      <h2>${t.how}</h2>
      <ol>${t.steps.map(s => `<li>${s}</li>`).join('')}</ol>
      ${keys()}
      <p>${demo ? t.demoInfo : t.practiceInfo}</p>
      <div class="palette">${Object.values(colors).map(color => `<i style="background:${color}"></i>`).join('')}</div>
      <small>${t.palette}</small>
    </div>
    <div class="actions">${back()}${button(demo ? t.demoBegin : t.begin)}</div>`, () => {
    session = {participant_id: $('#participant').value, language: document.documentElement.lang, started_utc: new Date().toISOString()};
    start(demo ? 'demo' : 'practice');
  });
};

function start(name) {
  phase = name;
  blocks = schedule(phase);
  block = index = 0;
  present();
}

function draw(items, step) {
  const width = field.side / field.width * 100;
  const height = field.side / field.height * 100;
  $('#' + step).innerHTML = items.map(p =>
    `<i class="square" style="left:${100*p.x/field.width}%;top:${100*p.y/field.height}%;width:${width}%;height:${height}%;background:${colors[p[step]]}"></i>`
  ).join('');
}

function present() {
  if (innerWidth < 300 || innerHeight < 360) {
    screen(t[phase], `<h2>${t.paused}</h2><p>${t.small}</p>${button(t.resume)}`, present);
    return;
  }
  const condition = blocks[block][index];
  const items = makeArray(condition);
  draw(items, 'sample');
  draw(items, 'test');
  stage.replaceChildren();
  document.body.classList.add('presenting');
  trial.dataset.step = 'blank';
  trial.hidden = false;
  const rect = $('#field').getBoundingClientRect();
  active = {
    phase, block: block + 1, trial: index + 1, ...condition, items,
    width: rect.width, height: rect.height, dpr: devicePixelRatio, early: 0, times: {}
  };
  // Both arrays are already laid out. Only visibility changes on each animation frame.
  const sequence = ['blank', 'fixation', 'sample', 'delay', 'test'];
  let i = 0;
  function tick(now) {
    const step = sequence[i];
    const times = active.times;
    if (times[step] == null) times[step] = now;
    // Allow a small tolerance for timestamp rounding at the refresh boundary.
    if (now - times[step] >= timing[step] - 3) {
      const next = sequence[++i];
      times[next] = now;
      trial.dataset.step = next;
      if (next === 'test') {
        active.onset = performance.now();
        return;
      }
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}

function interrupt(reason) {
  if (!active) return;
  cancelAnimationFrame(frame);
  rows.push({...active, interrupted: reason, stoppedAt: trial.dataset.step});
  active = null;
  screen(t[phase], `<h2>${t.paused}</h2><p>${t.interrupted}</p>${button(t.resume)}`, present);
}

function answer(change, method) {
  const now = performance.now();
  if (!active) return;
  if (active.onset == null) {
    active.early++;
    return;
  }
  const row = {...active, response: change, method, rt: now - active.onset};
  active = null;
  rows.push(row);
  trial.dataset.step = 'blank';
  index++;
  const end = index === blocks[block].length;

  if (phase !== 'main') {
    const ok = row.response === row.change;
    screen(`${t[phase]} · ${index} / ${blocks[block].length}`, `
      <h2 class="${ok ? 'hit' : 'miss'}">${ok ? t.correct : t.incorrect}</h2>
      <p>${t.answer.replace('%', row.change ? t.different : t.same)}</p>
      ${button(end ? t.finish : t.next)}`, end ? warmupDone : present);
  } else if (!end) {
    present();
  } else if (block + 1 < blocks.length) {
    screen(t.block(block + 1), `<h2>${t.rest}</h2><p>${t.progress((block + 1)*index)}</p>${keys()}
      ${button(t.resume)}`, () => {
      block++;
      index = 0;
      present();
    });
  } else {
    finish();
  }
}

function warmupDone() {
  const {correct, n} = statistics(rows.filter(r => !r.interrupted));
  const demo = phase === 'demo';
  if (demo) session = null;
  screen(t[phase], `<h2>${demo ? t.demoEnd : t.practiceEnd}</h2>
    <p class="score">${t.score(correct, n)}</p>
    ${demo ? back() : `<p>${t.ready}</p>${keys()}${button(t.startMain)}`}`, demo ? null : () => start('main'));
}

function duration(row, from, to) {
  return row.times[to] == null ? null : row.times[to] - row.times[from];
}

function sheets(groups) {
  const trials = [['participant_id','attempt','phase','block','trial','set_size','change','response_change',
    'correct','rt_ms','input','early_keys','interrupted','stopped_at','blank_ms','fixation_ms','sample_ms',
    'delay_ms','test_onset_ms','field_width_px','field_height_px','device_pixel_ratio']];
  const items = [['participant_id','attempt','item','x','y','sample_color','test_color','changed']];
  rows.forEach((r, i) => {
    const id = [session.participant_id, i + 1];
    trials.push([...id, r.phase, r.block, r.trial, r.size, +r.change,
      r.interrupted ? null : +r.response, r.interrupted ? null : +(r.response === r.change),
      r.rt, r.method, r.early, r.interrupted, r.stoppedAt,
      duration(r,'blank','fixation'), duration(r,'fixation','sample'), duration(r,'sample','delay'),
      duration(r,'delay','test'), r.onset, r.width, r.height, r.dpr]);
    r.items.forEach(({x,y,sample,test}, j) => {
      items.push([...id, j + 1, x, y, sample, test, +(sample !== test)]);
    });
  });
  const summary = [['participant_id','set_size','n','correct','accuracy','hits','misses','false_alarms',
    'correct_rejections','hit_rate','false_alarm_rate','mean_correct_rt_ms']];
  for (const {size, stats: s} of groups) {
    summary.push([session.participant_id, size, s.n, s.correct, s.accuracy, s.hits, s.misses,
      s.falseAlarms, s.correctRejections, s.hitRate, s.falseAlarmRate, s.meanCorrectRT]);
  }
  const settings = [['setting','value'], ...Object.entries(session), ['task','Visual Change Detection Task'],
    ['version','1.0'], ['interrupted_attempts',rows.filter(r => r.interrupted).length],
    ...Object.entries(timing).map(([name,ms]) => [name+'_target_ms',ms]),
    ...Object.entries(field).map(([name,value]) => ['field_'+name,value]),
    ['background','#999999'], ...Object.entries(colors)];
  return {summary, trials, items, settings};
}

function download() {
  const link = document.createElement('a');
  const url = URL.createObjectURL(file.blob);
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function finish() {
  session.finished_utc = new Date().toISOString();
  const valid = rows.filter(r => r.phase === 'main' && !r.interrupted);
  const groups = sizes.map(size => ({size, stats: statistics(valid.filter(r => r.size === size))}));
  const total = statistics(valid);
  groups.push({size:'all', stats:total});
  file = {
    name: `VisualChange_${session.participant_id}_${session.finished_utc.replace(/\D/g,'').slice(0,14)}.xlsx`,
    blob: workbook(sheets(groups))
  };
  screen(session.participant_id, `<h2>${t.complete}</h2>
    <p class="score">${t.score(total.correct, total.n)}</p>
    <table>
      <thead><tr><th>${t.setSize}</th><th>${t.accuracy}</th><th>${t.hit}</th><th>${t.fa}</th></tr></thead>
      <tbody>${groups.map(({size, stats:s}) => `<tr><th scope="row">${size === 'all' ? t.total : size+t.unit}</th>
        <td>${pct(s.accuracy)}</td><td>${pct(s.hitRate)}</td><td>${pct(s.falseAlarmRate)}</td></tr>`).join('')}</tbody>
    </table>
    <p>${t.saved}</p><div class="actions">${back()}<button id="saveFile" class="primary">${icon('save')}${t.save}</button></div>`);
  session = null;
  $('#saveFile').onclick = download;
  download();
}

window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
  if (active && (e.code === 'KeyF' || e.code === 'KeyJ')) {
    e.preventDefault();
    if (!e.repeat) answer(e.code === 'KeyJ', 'keyboard');
  } else if (!active && !e.repeat && e.key === 'Enter' && document.activeElement === stage) {
    e.preventDefault();
    $('#next')?.click();
  }
});
for (const el of document.querySelectorAll('#choices button')) {
  el.onclick = () => answer(el.dataset.change === 'true', 'button');
}
window.addEventListener('blur', () => interrupt('blur'));
window.addEventListener('resize', () => interrupt('resize'));
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt('hidden'); });
window.addEventListener('beforeunload', e => {
  if (session) {
    e.preventDefault();
    e.returnValue = true;
  }
});

for (const el of document.querySelectorAll('#language button')) el.onclick = () => language(el.lang);
$('#generate').onclick = newId;
newId();
language('ja');

// The outline belongs to the introductory example only.
for (const id of ['first','second']) {
  const example = [[21,22,'green'],[76,27,'violet'],[25,71,'yellow'],[71,74,id === 'first' ? 'blue' : 'red']];
  $('#' + id).innerHTML = '<i class="cross"></i>' + example.map(([x,y,color]) =>
    `<i class="square ${color === 'red' ? 'marked' : ''}" style="left:${x}%;top:${y}%;background:${colors[color]}"></i>`
  ).join('');
}
