import React from 'react';
import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {Context} from '../index';
import GetDataById from '../http/GetData';
import {GetCastleStorage} from '../http/guildService';
import CastleStorage from './CastleStorage';

jest.mock('../index', () => ({Context: require('react').createContext({})}));
jest.mock('../http/GetData', () => jest.fn());
jest.mock('../http/guildService', () => ({GetCastleStorage: jest.fn()}));
jest.mock('../utils/Helpers', () => ({dict_translator: {}}));

function renderCastle(items, player = {}) {
  GetDataById.mockResolvedValue({data: {active_event: 'Castle', inventory_new: {}, ...player}});
  GetCastleStorage.mockResolvedValue({status: 200, data: {has_access: true, items}});
  const guild = {hasGuild: true, guildData: {castles: [{id: 1, name: 'Башня'}], player_role: 'leader'}};
  render(<Context.Provider value={{guild}}><CastleStorage /></Context.Provider>);
}

async function openWithdrawal(items) {
  renderCastle(items);
  fireEvent.click(await screen.findByRole('tab', {name: /Из замка/}));
  return within(await screen.findByRole('form', {name: 'Фильтры склада замка'}));
}

test('shows the shared filter fields for a legacy castle storage response', async () => {
  const panel = await openWithdrawal([{id: 1, name: 'Шлем', type: 'head', count: 1, weight: 1}]);
  for (const label of ['Префикс', 'Птица', 'Тип предмета', 'Редкость', 'Уровень от']) {
    expect(panel.getByLabelText(label)).toBeInTheDocument();
  }
  fireEvent.change(panel.getByLabelText('Тип предмета'), {target: {value: 'head'}});
  expect(panel.getByRole('status')).toHaveTextContent('Найдено: 1 из 1');
});

test('combines filters against the metadata supplied by the castle API', async () => {
  const item = {count: 1, weight: 1};
  const panel = await openWithdrawal([
    {...item, id: 1, name: 'Шлем Сокола', type: 'head', level: 12, rarity: 2, prefix: 'ice', suffix: 'perception'},
    {...item, id: 2, name: 'Шлем Ворона', type: 'head', level: 5, rarity: 1, prefix: 'fire', suffix: 'intelligence'},
    {...item, id: 3, name: 'Сапоги', type: 'boots', level: 12, rarity: 2, prefix: 'ice', suffix: 'perception'},
  ]);
  for (const [label, value] of [['Тип предмета', 'head'], ['Префикс', 'ice'], ['Птица', 'perception'], ['Редкость', '2']]) {
    fireEvent.change(panel.getByLabelText(label), {target: {value}});
  }
  expect(panel.getByRole('status')).toHaveTextContent('Найдено: 1 из 3');
  fireEvent.click(panel.getByRole('button', {name: 'Сбросить фильтры'}));
  expect(panel.getByRole('status')).toHaveTextContent('Найдено: 3 из 3');
});

test('favorites are filtered by player item IDs and dropped from a pending deposit', async () => {
  const favorite = {name: 'Волевой Шлем Попугая+10', count: 1, weight: 1, type: 'head'};
  const regular = {name: 'Обычный шлем', count: 1, weight: 1, type: 'head'};
  await act(async () => {
    renderCastle([], {favorite_items: [123], inventory_new: {'123': favorite, '12': regular}});
  });
  const deposit = within(screen.getByRole('tabpanel', {name: /В замок/}));
  fireEvent.click(deposit.getByRole('button', {name: 'Выбрать всё (2)'}));
  const filters = within(deposit.getByRole('form', {name: 'Фильтры инвентаря для переноса в замок'}));
  fireEvent.click(filters.getByText('Дополнительные фильтры'));
  fireEvent.click(filters.getByRole('button', {name: 'Добавить условие'}));
  fireEvent.change(filters.getByLabelText('Поле фильтра 1'), {target: {value: 'favorite'}});
  fireEvent.change(filters.getByLabelText('Значение'), {target: {value: 'true'}});
  expect(deposit.getByText(favorite.name)).toBeInTheDocument();
  expect(deposit.queryByText(regular.name)).not.toBeInTheDocument();

  fireEvent.change(filters.getByLabelText('Значение'), {target: {value: 'false'}});
  expect(deposit.getByText(regular.name)).toBeInTheDocument();
  expect(deposit.queryByText(favorite.name)).not.toBeInTheDocument();
  const transfer = deposit.getByRole('button', {name: 'Перенести в замок (1)'});
  fireEvent.click(deposit.getByRole('button', {name: 'Выбрать всё (1)'}));
  fireEvent.click(transfer);
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText(regular.name)).toBeInTheDocument();
  expect(dialog.queryByText(favorite.name)).not.toBeInTheDocument();
});
