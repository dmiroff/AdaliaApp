import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CharacterQuestJournal from './CharacterQuestJournal';
import InteractiveMap from './InteractiveMap';
import apiClient from '../http/apiClient';
import GetDataById from '../http/GetData';
import { Context } from '../index';
import Character from '../pages/Character';
import GameLive from '../pages/GameLive';
import UserStore from '../store/UserStore';
import SettingsModal from './SettingsModal';

jest.mock('../http/apiClient', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('../http/GetData', () => jest.fn());
jest.mock('../index', () => ({ Context: require('react').createContext(null) }));
jest.mock('./SpellBook', () => () => null);
jest.mock('./UpgradeTab', () => () => null);
jest.mock('./PlayerImages', () => () => null);

test('several ongoing quests are displayed together with their own objectives and progress', async () => {
  apiClient.get.mockResolvedValue({data:{quests:[
    {id:'task:7', group:'Поручения', title:'Запас стрел', objective:'Принесите стрелы.',
      progress:{current:3, required:10}, materials:[{id:'2', name:'Стрела', current:3, required:10}]},
    {id:'task:1401', group:'Поручения', title:'Лекарство не дошло', objective:'Найти посыльного.',
      destination:{id:'Wild_lands_coast', name:'Побережье Лунного пляжа'}},
    {id:'story:P03', group:'Истории', title:'История ремесленника', objective:'Вернитесь в лагерь.'},
    {id:'story:T3_Q63', group:'Испытания Т3', title:'Круг без трона', objective:'Финальное испытание.',
      progress:{current:1, required:2}},
  ]}});
  render(<MemoryRouter><CharacterQuestJournal /></MemoryRouter>);
  expect(await screen.findByText('Круг без трона')).toBeInTheDocument();
  expect(screen.getByText('Запас стрел')).toBeInTheDocument();
  expect(screen.getByText(/Не хватает 7/)).toBeInTheDocument();
  const destination = screen.getByRole('link', {name:/Побережье Лунного пляжа/});
  expect(destination.getAttribute('href')).toContain('/map?view=world&place=Wild_lands_coast');
  expect(screen.getByText('История ремесленника')).toBeInTheDocument();
  expect(screen.getByText('1 / 2')).toBeInTheDocument();
  expect(screen.getByRole('link', {name:'К игре'})).toHaveAttribute('href', '/play-draft');
  expect(apiClient.get).toHaveBeenCalledWith('/character/quests', expect.objectContaining({signal: expect.anything()}));
});

test('the game link opens the character with the quest tab active', async () => {
  const user = new UserStore();
  user.setUser(1);
  localStorage.setItem('access_token', 'fixture');
  GetDataById.mockResolvedValue({data:{name:'Тестер', level:80, current_health:5, max_health:10}});
  apiClient.post.mockResolvedValue({});
  apiClient.get.mockImplementation(path => Promise.resolve({data: path === '/character/quests' ?
    {quests:[]} : {messages:[]}}));
  try {
    render(<Context.Provider value={{user}}><MemoryRouter initialEntries={['/play-draft']}>
      <Routes>
        <Route path="/play-draft" element={<GameLive showCharacterLinks />} />
        <Route path="/character" element={<Character />} />
      </Routes>
    </MemoryRouter></Context.Provider>);
    fireEvent.click(await screen.findByRole('link', {name:'Квесты'}));
    expect(await screen.findByText('Сейчас нет активных квестов.')).toBeVisible();
    expect(screen.getByRole('tab', {name:/Квесты/})).toHaveAttribute('aria-selected', 'true');
  } finally {
    localStorage.removeItem('access_token');
  }
});

test('changing experience display in the settings updates the character profile immediately', async () => {
  const user = new UserStore();
  user.setUser(1);
  let mode = 'numbers';
  const profile = () => ({ id: 1, name: 'Тестер', level: 129, current_health: 5, max_health: 10,
    experience: 160699579, experience_next_level: 199712365, experience_display_mode: mode });
  GetDataById.mockImplementation(async () => ({ data: profile() }));
  apiClient.get.mockImplementation(async () => ({ data: { data: { user_id: 1, experience_display_mode: mode } } }));
  apiClient.post.mockImplementation(async (path, changes) => {
    expect(path).toBe('/player/settings');
    mode = changes.experience_display_mode;
    return { data: { data: { user_id: 1, experience_display_mode: mode } } };
  });
  const mount = () => render(<Context.Provider value={{user}}><MemoryRouter>
    <Character/><SettingsModal show onHide={() => {}}/>
  </MemoryRouter></Context.Provider>);

  const firstView = mount();
  await screen.findByText('💡 Опыт: 160699579 / 199712365');
  const select = await screen.findByRole('combobox', { name: 'Отображение опыта' });
  fireEvent.change(select, { target: { value: 'percent' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить настройки' }));
  expect(await screen.findByText('💡 Опыт: 80,465%')).toBeInTheDocument();
  expect(screen.queryByText('💡 Опыт: 160699579 / 199712365')).not.toBeInTheDocument();
  expect(GetDataById).toHaveBeenLastCalledWith(1);
  firstView.unmount();

  mount();
  expect(await screen.findByText('💡 Опыт: 80,465%')).toBeInTheDocument();
  expect((await screen.findByRole('combobox', { name: 'Отображение опыта' })).value).toBe('percent');
});

test('opening a quest destination selects its region as soon as the world map loads', async () => {
  const previous = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ok:true, text:async()=>'<svg width="1200" height="800"></svg>'});
  GetDataById.mockResolvedValue({data:{dungeons:{}}});
  try {
    render(<Context.Provider value={{user:{setPlayer:jest.fn()}}}>
      <InteractiveMap place="Wild_lands_coast" label="Побережье Лунного пляжа"/>
    </Context.Provider>);
    expect(await screen.findByText('Цель задания · Побережье Лунного пляжа')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveTextContent('Побережье');
  } finally {
    global.fetch = previous;
  }
});

test('the journal advances from a server update and retains a collapsed reward', async () => {
  const quest = {id:'task:1', group:'Поручения', title:'Запас стрел', objective:'Собрать стрелы.',
    progress:{current:1, required:3}};
  const reward = {id:'receipt:1', title:quest.title, lines:['Монеты ×500', 'Опыт +300']};
  apiClient.get.mockResolvedValueOnce({data:{quests:[quest]}})
    .mockResolvedValueOnce({data:{quests:[{...quest, objective:'Сдать стрелы.', progress:{current:3, required:3}}]}})
    .mockResolvedValue({data:{quests:[], rewards:[reward]}});
  render(<MemoryRouter><CharacterQuestJournal /></MemoryRouter>);
  expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow','1');
  fireEvent.focus(window);
  await screen.findByText('Сдать стрелы.');
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow','3');
  fireEvent.focus(window);
  const title = await screen.findByText(/Награда получена/);
  expect(screen.getByText('Опыт +300')).toBeVisible();
  fireEvent.click(title);
  fireEvent.focus(window);
  await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(4));
  expect(title.closest('details').open).toBe(false);
});
