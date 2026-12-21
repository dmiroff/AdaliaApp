import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import CraftingTab from './CraftingTab';
import api from '../http/apiClient';

jest.mock('../http/apiClient', () => ({ get: jest.fn(), post: jest.fn() }));

test('loads the catalogue after a transient server error without leaving the forge', async () => {
  api.get.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ data: {
    allowed: true, books: [{id: 1800, name: 'Книга разделки туш', count: 1},
      {id: 1810, name: 'Книга рыбака', count: 1}], professional_skills: [],
    recipes: [{key: 'Создать стрелы', description: 'Стрелы', quantity: 100, money: 0,
      materials: [], max_batches: 5}]
  }});
  render(<CraftingTab />);
  const retry = await screen.findByRole('button', {name: 'Повторить загрузку'});
  fireEvent.click(retry);
  await screen.findByText('Создать стрелы');
  expect(screen.getByText('Прочитать: Книга разделки туш (есть 1)')).toBeTruthy();
  expect(screen.getByText('Прочитать: Книга рыбака (есть 1)')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(api.get).toHaveBeenCalledTimes(2);
});
