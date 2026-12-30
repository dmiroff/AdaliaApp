import React from 'react';
import { createRoot } from 'react-dom/client';
import { act, Simulate } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import Help from './Help';
import data from '../../public/help-data.json';
import t3Guide from '../data/t3ClassGuide.json';
import t3Descriptions from '../data/t3ClassDescriptions.json';

jest.mock('../http/apiClient', () => ({ get: jest.fn() }));

let container;
let root;
let originalFetch;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => data });
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  global.fetch = originalFetch;
});
const mount = async path => {
  // This is ReactDOM act for async rendering, not a Testing Library wrapper.
  // eslint-disable-next-line testing-library/no-unnecessary-act
  await act(async () => {
    root.render(<MemoryRouter initialEntries={[path || '/help']}><Help /></MemoryRouter>);
  });
};

test('a public deep link loads without player/API credentials and opens touch/keyboard explanations', async () => {
  await mount('/help#атрибуты');
  expect(global.fetch).toHaveBeenCalledWith('/help-data.json', expect.objectContaining({ credentials: 'omit' }));
  expect(container.querySelector('#help-article-title').textContent).toBe('Атрибуты');
  const term = [...container.querySelectorAll('.help-term')].find(button => button.textContent.toLowerCase() === 'сила');
  act(() => Simulate.mouseEnter(term));
  expect(container.querySelector('[role="dialog"]').textContent).toContain('10 × Сила');
  act(() => window.dispatchEvent(new Event('resize')));
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  act(() => Simulate.click(term));
  expect(document.activeElement).toBe(container.querySelector('[role="dialog"]'));
  act(() => window.dispatchEvent(new Event('scroll')));
  expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(term);
  act(() => Simulate.mouseEnter(term));
  expect(container.querySelector('[role="dialog"]')).toBeNull();
});

test('search, reset and article links work on the full handbook', async () => {
  await mount();
  const search = container.querySelector('input[type="search"]');
  act(() => Simulate.change(search, { target: { value: 'длань льда' } }));
  expect(container.querySelector('.help-index a').textContent).toContain('Длань Льда');
  act(() => container.querySelector('.help-index a').click());
  expect(container.querySelector('#help-article-title').textContent).toBe('Длань Льда');
  act(() => Simulate.change(search, { target: { value: 'никогданенайти123' } }));
  expect(container.querySelector('.help-empty').textContent).toContain('Ничего не найдено');
  act(() => Simulate.click(container.querySelector('.help-empty button')));
  expect(search.value).toBe('');
  expect(container.querySelectorAll('.help-index li')).toHaveLength(data.topics.length);
});

test('settlement hero summaries show only the requirements and expand to show all skills', async () => {
  await mount('/help#guide-войска-и-герои-поселения-жизнь');
  const cards = [...container.querySelectorAll('details.settlement-hero')];
  const card = cards.find(item => item.querySelector('summary').textContent.includes('Травяной Мастер'));
  expect(card.querySelector('summary').textContent).toBe('Сердце 8 · Травяной Мастер · 1400');
  expect(card.open).toBe(false);
  act(() => card.querySelector('summary').click());
  expect(card.open).toBe(true);
  expect([...card.querySelectorAll('dt')].map(item => item.textContent)).toEqual([
    'Искатель 6', 'Травник 7', 'Добытчик 4',
  ]);
  expect(card.textContent).toContain('7–63');
  expect(cards.find(item => item.textContent.includes('Мастер лука')).textContent).toContain('гарнизон');
});

test.each(['castles', 'settlements', 'frontier', 'forge'])('the %s guide keeps all chapters on one page', async category => {
  const { root: id, title } = data.categories.find(item => item.id === category);
  const chapters = data.topics.filter(topic => topic.category === category && topic.id !== id);
  const last = chapters.at(-1);
  await mount(`/help#${encodeURIComponent(last.id)}`);
  const page = container.querySelector('main');
  expect(page.querySelector('h1').textContent).toBe(title);
  expect(document.activeElement.id).toBe(last.id);
  const links = [...page.querySelectorAll('nav[aria-label="Оглавление"] a')];
  expect(links.map(link => decodeURIComponent(link.hash.slice(1)))).toEqual(chapters.map(topic => topic.id));
  chapters.forEach(topic => {
    const section = document.getElementById(topic.id);
    expect(section.querySelector('h2').textContent).toBe(topic.title);
    expect(section.textContent).toContain(topic.body.split('\n').at(-1));
  });
  act(() => links[0].click());
  expect(document.activeElement.id).toBe(chapters[0].id);
  expect(container.querySelector('main')).toBe(page);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  act(() => page.querySelector('.guild-guide__return').click());
  expect(document.activeElement.id).toBe(id);
});

test.each([
  ['замки', 'баллисту', '4 ОД', 'guide-стена-таран-баллиста-и-знамя'],
  ['поселения', 'воплощения', 'призыва героев', 'guide-склад-воплощения-и-материалы'],
  ['карта', 'провиант', 'для живых бойцов', 'guide-снабжение-отряда-и-гарнизона'],
  ['кузница-ярости', 'донором', 'другой id', 'guide-кузница-заточка'],
  ['кузница-ярости', 'камень суффикса', 'Стрижа', 'guide-кузница-камни'],
])('the %s guide shows a definition and opens the relevant chapter', async (id, word, hint, chapter) => {
  await mount('/help#' + id);
  const term = [...container.querySelectorAll('.help-term')].find(button => button.textContent.toLowerCase() === word);
  act(() => Simulate.mouseEnter(term));
  expect(container.querySelector('[role="dialog"]').textContent).toContain(hint);
  act(() => Simulate.click(term));
  expect(container.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  act(() => container.querySelector('.help-preview__link').click());
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement.id).toBe(chapter);
});

test('the name of an abode does not open a settlement definition', async () => {
  await mount('/help#замки');
  const term = [...container.querySelectorAll('.help-term')].find(button => button.textContent === 'Сердце цветения');
  act(() => Simulate.click(term));
  expect(container.querySelector('[role="dialog"]').textContent).toContain('Л031');
  act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(document.activeElement).toBe(term);
});

test('a search result opens the relevant chapter and the guide links switch to another guide', async () => {
  await mount();
  const input = container.querySelector('input[type="search"]');
  act(() => Simulate.change(input, { target: { value: 'Стоимость построек замка' } }));
  act(() => container.querySelector('.help-index a').click());
  expect(document.activeElement.id).toBe('guide-стоимость-построек-замка');
  const map = [...container.querySelectorAll('.help-sections a')].find(link => link.textContent === 'Карта');
  act(() => map.click());
  expect(document.activeElement.id).toBe('карта');
  expect(container.querySelector('h1').textContent).toBe('Карта');
});

test('failed loading can be retried and an unknown article has a recovery link', async () => {
  global.fetch.mockRejectedValueOnce(new Error('network'));
  await mount('/help#не-существует');
  expect(container.querySelector('[role="alert"]').textContent).toContain('не загрузилась');
  await act(async () => Simulate.click(container.querySelector('[role="alert"] button')));
  expect(container.querySelector('#help-article-title').textContent).toBe('Раздел не найден');
  act(() => container.querySelector('.help-article a').click());
  expect(container.querySelector('#help-article-title').textContent).toBe('Добро пожаловать в Адалию');
});

test('search finds the T3 walkthrough and opens a visible class directly', async () => {
  await mount();
  const search = container.querySelector('input[type="search"]');
  act(() => Simulate.change(search, { target: { value: 'Испытания Т3' } }));
  const guide = [...container.querySelectorAll('.help-index a')].find(link => link.textContent.includes('Как получить класс Т3'));
  act(() => guide.click());
  expect(container.querySelector('.help-article__body').textContent).toContain('с 80-го уровня');
  act(() => Simulate.change(search, { target: { value: 'Иерофант' } }));
  const result = [...container.querySelectorAll('.help-index a')].find(link => link.textContent.includes('Иерофант'));
  const className = result.querySelector('span').textContent;
  act(() => result.click());
  expect(container.querySelector('#class-guide-title').textContent).toBe('Дерево классов Т3');
  expect(container.querySelector('.class-guide__card[open] strong').textContent).toBe(className);
});

test('Archmage is searchable and available from the Power Adept branch with the full elemental cycle', async () => {
  await mount();
  const search = container.querySelector('input[type="search"]');
  act(() => Simulate.change(search, { target: { value: 'архимаг' } }));
  const result = [...container.querySelectorAll('.help-index a')]
    .find(link => link.querySelector('span')?.textContent === 'Архимаг Власти');
  act(() => result.click());
  expect(container.querySelector('.class-guide__card[open] strong').textContent).toBe('Архимаг Власти');

  const origin = container.querySelector('#class-guide-parent');
  act(() => Simulate.change(origin, { target: { value: 'Адепт Власти' } }));
  const card = [...container.querySelectorAll('.class-guide__card')]
    .find(entry => entry.querySelector('strong').textContent === 'Архимаг Власти');
  expect(card.textContent).toContain('Круг без трона');
  expect(card.querySelector('.class-guide__description-text').textContent)
    .toContain('Молния → Огонь → Власть → Камень → Лёд → Ветер → Звук → Молния');
});

test('the public tree switches from a starting class to T2 and follows its T3 paths', async () => {
  await mount('/help#дерево-классов');
  expect(global.fetch).not.toHaveBeenCalled();
  const book = container.querySelector('a[download]');
  expect(book.getAttribute('href')).toBe('/help-books/adalia-class-book.pdf');
  const toggle = label => [...container.querySelectorAll('.class-guide__tiers button')]
    .find(button => button.textContent === label);
  const origin = () => container.querySelector('#class-guide-parent');

  expect(container.querySelector('#class-guide-title').textContent).toBe('Дерево классов Т1');
  const starters = [...container.querySelectorAll('.class-guide__card')];
  expect(starters.map(card => card.querySelector('strong').textContent)).toEqual(['Воин', 'Плут', 'Маг', 'Жрец']);
  const priest = starters[3];
  expect(priest.querySelector('img').getAttribute('src')).toContain('/help-images/classes/t1/');
  expect(decodeURIComponent(priest.querySelector('a').getAttribute('href'))).toBe('/help-images/classes/t1-cards/Жрец.webp');
  expect(priest.querySelector('.class-guide__stats').textContent).toContain('16 (+9 за уровень)');
  priest.open = true;
  act(() => priest.querySelector('button').click());
  expect(toggle('Т2').getAttribute('aria-pressed')).toBe('true');
  expect([...origin().options].map(option => option.value)).toEqual(['', 'Воин', 'Плут', 'Маг', 'Жрец']);
  expect(origin().value).toBe('Жрец');
  expect(document.activeElement).toBe(origin());
  expect([...container.querySelectorAll('.class-guide__card strong')].map(name => name.textContent))
    .toEqual(['Жрец Жизни', 'Жрец Света', 'Жрец Тьмы']);

  const light = [...container.querySelectorAll('.class-guide__card')]
    .find(card => card.querySelector('strong').textContent === 'Жрец Света');
  expect(decodeURIComponent(light.querySelector('a').getAttribute('href'))).toBe('/help-images/classes/t2-cards/Жрец Света.webp');
  light.open = true;
  act(() => light.querySelector('button').click());
  expect(toggle('Т3').getAttribute('aria-pressed')).toBe('true');
  expect(origin().value).toBe('Жрец Света');
  expect(document.activeElement).toBe(origin());
  expect(container.querySelector('.class-guide__paths').textContent).toContain('Иерофант');
  act(() => toggle('Т2').click());
  expect(origin().value).toBe('Жрец');
});


test('the Rogue card shows the dash attack and miss changes for both saves', async () => {
  await mount('/help#дерево-классов');
  const t3 = [...container.querySelectorAll('.class-guide__tiers button')].find(button => button.textContent === 'Т3');
  act(() => t3.click());
  act(() => Simulate.change(container.querySelector('#class-guide-parent'), { target: { value: 'Расхититель' } }));
  const rogue = [...container.querySelectorAll('.class-guide__card')]
    .find(card => card.querySelector('strong').textContent === 'Ловкач');
  const inCombat = rogue.querySelector('.class-guide__details p').textContent;
  expect(inCombat).toContain('«Удар на выходе»');
  expect(inCombat).toContain('+3 к броску атаки и +50% основного оружейного урона');
  expect(inCombat).toContain('Бонус расходуется даже при промахе');
  expect(inCombat).toContain('Повторный рывок подготавливает бонус заново, без накопления');
  expect(inCombat).toContain('«Проворный манёвр»');
  expect(inCombat).toContain('суммарно не менее 3 клеток за свой ход');
  expect(inCombat).toContain('30% шанс уклониться');
  expect(inCombat).toContain('Обычный промах его сохраняет');
  expect(inCombat).toContain('Проверка уклонения расходует заряд при любом результате');
  expect(inCombat).toContain('Успешное уклонение может запустить «Ловкий ответ»');
  expect(inCombat).toContain('30% дополнительного шанса промаха оружием');
  expect(inCombat).toContain('снижает основной физический урон на 20%');
  expect(inCombat).toContain('шанс промаха 15%, снижение урона 10%');
});

test('public T3 cards expose their full mirror descriptions on demand', async () => {
  expect(Object.keys(t3Descriptions)).toEqual(t3Guide.classes.map(({ name }) => name));

  const query = new URLSearchParams({ tier: 't3', class: 'Ловкач' });
  await mount(`/help?${query}#дерево-классов`);
  const card = container.querySelector('.class-guide__card[open]');
  const description = card.querySelector('.class-guide__description');
  const toggle = description.querySelector('summary');
  expect(description.open).toBe(false);
  expect(toggle.querySelector('.class-guide__description-show').textContent).toBe('Показать полное описание');

  act(() => toggle.click());
  expect(description.open).toBe(true);
  const text = description.querySelector('.class-guide__description-text').textContent;
  expect(text).toBe(t3Descriptions['Ловкач']);
  expect(text).toContain('30% дополнительного шанса промаха');
  expect(text).toContain('Удар на выходе');
  expect(text).toContain('+3 к броску атаки и +50% основного оружейного урона');
  expect(text).toContain('Бонус расходуется даже при промахе');
  expect(text).toContain('Проворный манёвр');
  expect(text).toContain('не менее 3 клеток');
  expect(text).toContain('30% шанс');
  expect(text).toContain('при любом результате');
  expect(text).toContain('Обычный промах сохраняет её');
  expect(text).toContain('атаки по площади, периодический урон, урон окружения');
  expect(text).toContain('Уклонение запускает «Ловкий ответ» по обычным правилам');
  expect(text).toContain('Два бесплатных обычных перемещения');
  expect(text).toContain('5% за каждую клетку расстояния');
  expect(text).toContain('на 1 ОД меньше, минимум 1 ОД');
  expect(text).not.toContain('Два рывка за личный ход');
  expect(decodeURIComponent(card.querySelector('[aria-label="Открыть полную карточку «Ловкач»"]').getAttribute('href')))
    .toBe('/help-images/classes/t3-cards/Ловкач.webp');
  expect(text).toContain('Приёмы');
  expect(text).toContain('Таланты');

  act(() => toggle.click());
  expect(description.open).toBe(false);
  expect(card.open).toBe(true);
  expect(global.fetch).not.toHaveBeenCalled();
});

test('Oathbreaker is absent from the public T3 catalogue and the Paladin branch', async () => {
  await mount('/help#дерево-классов');
  const t3 = [...container.querySelectorAll('.class-guide__tiers button')].find(button => button.textContent === 'Т3');
  act(() => t3.click());
  const origin = container.querySelector('#class-guide-parent');
  const classNames = () => [...container.querySelectorAll('.class-guide__card strong')]
    .map(name => name.textContent);
  expect(origin.value).toBe('');
  expect(classNames()).not.toContain('Клятвопреступник');
  act(() => Simulate.change(origin, { target: { value: 'Паладин' } }));
  expect(classNames()).toContain('Рыцарь обета');
  expect(classNames()).not.toContain('Клятвопреступник');
  expect([...origin.options].map(option => option.value)).not.toContain('Жрец Смерти');
});
