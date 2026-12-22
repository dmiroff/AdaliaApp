import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import api from '../http/apiClient';
import { premiumPurchase } from '../http/premiumApi';
import AbilityOrder from './AbilityOrder';

jest.mock('../http/apiClient', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('../http/premiumApi', () => ({ premiumPurchase: jest.fn() }));

const original = {
  purchased: false, price: 200, daleons: 250, unavailable: null,
  abilities: [
    { key: 'ability:Щит', name: 'Щит' },
    { key: 'class:Карающий клинок', name: 'Карающий клинок' },
  ],
};

test('buys once, moves a class ability first and saves the stable identity', async () => {
  const purchased = { ...original, purchased: true, daleons: 50 };
  api.get.mockResolvedValue({ data: original });
  premiumPurchase.mockResolvedValue({ data: purchased, message: 'Настройка открыта.' });
  api.post.mockResolvedValue({ data: { ...purchased, abilities: [...original.abilities].reverse() } });
  const onPurchased = jest.fn();
  render(<AbilityOrder onPurchased={onPurchased}/>);
  fireEvent.click(await screen.findByRole('button', { name: 'Купить за 200 💎' }));
  fireEvent.click(screen.getByRole('button', { name: 'Подтвердить покупку за 200 💎' }));
  const position = await screen.findByLabelText('Позиция: Карающий клинок');
  expect(premiumPurchase).toHaveBeenCalledWith(33);
  expect(onPurchased).toHaveBeenCalledWith(50);
  fireEvent.change(position, { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить порядок' }));
  await screen.findByText(/Порядок сохранён/);
  expect(api.post).toHaveBeenCalledWith('/player/abilities/order', {
    order: ['class:Карающий клинок', 'ability:Щит'],
  });
  expect(screen.getByRole('button', { name: 'Сохранить порядок' })).toBeDisabled();
});
