// The launcher's page: the news, the two bars as main.cjs tells them, and Launch once they are full
const $ = (id) => document.getElementById(id), L = window.launcher;
const bar = (id, k) => (($(id).style.width = `${Math.round(k * 1000) / 10}%`), ($(`${id}N`).textContent = `${Math.round(k * 100)}%`));
for (const b of document.querySelectorAll('nav [data-page]')) b.onclick = () => {
  for (const o of document.querySelectorAll('nav [data-page]')) o.classList.toggle('on', o === b), ($(o.dataset.page).hidden = o !== b);
};
$('min').onclick = L.min;
$('x').onclick = L.quit;
$('folder').onclick = L.log;
$('launch').onclick = () => (($('launch').textContent = 'Launching'), ($('launch').disabled = true), L.launch());
$('check').onclick = () => (bad ? L.again() : L.check(), again());
let bad = false;
function again() {
  bad = false;
  $('bars').className = '';
  $('launch').disabled = $('check').disabled = true;
  $('check').textContent = 'Check files';
}
L.on('stage', ({ n, text }) => (again(), ($('stage').textContent = `${text} (step ${n} of 3)`), bar('now', 0)));
L.on('bar', ({ now, all, text }) => (bar('now', now), bar('all', all), ($('say').textContent = text)));
L.on('ready', (on) => {
  $('launch').disabled = $('check').disabled = !on;
  $('launch').textContent = 'Launch';
  if (on) ($('stage').textContent = 'Everything is up to date'), $('launch').focus();
});
L.on('failed', (text) => {
  bad = true;
  $('bars').className = 'bad';
  $('say').textContent = text;
  $('stage').textContent = 'Log file, above, says more';
  $('launch').disabled = true;
  $('launch').textContent = 'Launch';
  $('check').disabled = false;
  $('check').textContent = 'Try again';
});
L.about().then(({ options, version, news }) => {
  $('ver').textContent = `version ${version}`;
  $('full').checked = options.fullscreen;
  $('full').onchange = () => L.options({ fullscreen: $('full').checked });
  news.forEach(([date, kind, title, text], k) => {
    const b = document.createElement('button');
    b.className = `item${k ? '' : ' on'}`;
    for (const [tag, t] of [['span', `${date} `], ['em', `[${kind}] `], ['b', title], ['p', text]]) b.append(Object.assign(document.createElement(tag), { textContent: t }));
    b.onclick = () => b.classList.toggle('on');
    $('list').append(b);
  });
});
