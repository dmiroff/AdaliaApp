import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CharacterQuestJournal from './CharacterQuestJournal';
import apiClient from '../http/apiClient';
import GetDataById from '../http/GetData';
import { Context } from '../index';
import Character from '../pages/Character';
import GameLive from '../pages/GameLive';
import UserStore from '../store/UserStore';

jest.mock('../http/apiClient', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('../http/GetData', () => jest.fn());
jest.mock('../index', () => ({ Context: require('react').createContext(null) }));
jest.mock('./SpellBook', () => () => null);
jest.mock('./UpgradeTab', () => () => null);

test('several ongoing quests are displayed together with their own objectives and progress', async () => {
  apiClient.get.mockResolvedValue({data:{quests:[
    {id:'task:7', group:'Поручения', title:'Запас стрел', objective:'Принесите стрелы.',
      progress:{current:3, required:10}, materials:[{id:'2', name:'Стрела', current:3, required:10}]},
    {id:'story:P03', group:'Истории', title:'История ремесленника', objective:'Вернитесь в лагерь.'},
    {id:'story:T3_Q63', group:'Испытания Т3', title:'Круг без трона', objective:'Финальное испытание.',
      progress:{current:1, required:2}},
  ]}});
  render(<MemoryRouter><CharacterQuestJournal /></MemoryRouter>);
  expect(await screen.findByText('Круг без трона')).toBeInTheDocument();
  expect(screen.getByText('Запас стрел')).toBeInTheDocument();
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
