const lang = document.documentElement.lang;
const otherPage = lang === 'fa' ? 'index.html' : 'fa.html';
const select = document.querySelector('#slides');
const stage = document.querySelector('#stage');
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const switchLanguage = document.querySelector('#language');
const titles = window.deckTitles[lang];
const formatter = new Intl.NumberFormat(lang);

select.replaceChildren(...titles.map((title, index) => {
  const number = index + 1;
  return new Option(`${formatter.format(number)} · ${title}`, number);
}));

function currentNumber() {
  const match = /^#(\d{1,3})$/.exec(location.hash);
  return match ? Math.min(titles.length, Math.max(1, Number(match[1]))) : 1;
}

function showCurrentSlide() {
  const number = currentNumber();
  const path = `slides/${lang}/${String(number).padStart(3, '0')}.html`;
  const prefix = lang === 'fa' ? 'اسلاید' : 'Slide';
  if (stage.getAttribute('src') !== path) stage.src = path;
  stage.title = `${prefix} ${formatter.format(number)} · ${titles[number - 1]}`;
  select.value = number;
  previous.disabled = number === 1;
  next.disabled = number === titles.length;
  switchLanguage.href = `${otherPage}#${number}`;
}

select.addEventListener('change', () => { location.hash = select.value; });
previous.addEventListener('click', () => { location.hash = currentNumber() - 1; });
next.addEventListener('click', () => { location.hash = currentNumber() + 1; });
window.addEventListener('hashchange', showCurrentSlide);
showCurrentSlide();
