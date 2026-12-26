import {fireEvent, render, screen} from '@testing-library/react';
import Bestiary from './Bestiary';
import api from '../http/apiClient';

jest.mock('../http/apiClient', () => ({get: jest.fn()}));

test('the catalogue keeps the search and only shows unlocked chapters', async () => {
  const progress = {points: 5, floor_points: 5, quests: 0,
    chapters: [{title: 'Вид', threshold: 5}, {title: 'Способности', threshold: 30}]};
  const entries = [{id: 196, name: 'Чёрный дракон'}, {id: 27, name: 'Медуза Горгона'}];
  api.get.mockResolvedValue({data: {progress, entries}}).mockResolvedValueOnce({data: {progress, entries}}).mockResolvedValueOnce({data: {
    progress, creature: {...entries[0], description: 'Тёмная чешуя', chapters: [{title: 'Вид', lines: ['Дракон']}]},
  }});
  render(<Bestiary />);
  fireEvent.change(await screen.findByRole('searchbox'), {target: {value: 'черный'}});
  expect(screen.queryByText('Медуза Горгона')).toBeNull();
  fireEvent.click(screen.getByText('Чёрный дракон'));
  expect(await screen.findByText('Дракон')).toBeInTheDocument();
  expect(screen.getByText('Репутация 30')).toBeInTheDocument();
  expect(api.get).toHaveBeenLastCalledWith('/character/bestiary/196', expect.anything());
  fireEvent.click(screen.getByText('← К списку существ'));
  expect(screen.getByRole('searchbox')).toHaveValue('черный');
});
