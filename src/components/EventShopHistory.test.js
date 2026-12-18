import React from 'react';
import {act, render, screen, waitFor} from '@testing-library/react';
import EventShopHistory from './EventShopHistory';
import {getEventShopHistory} from '../http/eventShopApi';

jest.mock('../http/eventShopApi', () => ({getEventShopHistory: jest.fn()}));

const history = (product, currency, price) => ({status: 200, data: {
  purchases: [{id: 1, product_name: product, product_type: 'consumable', quantity: 1,
    currency_name: currency, price, created_at: '2026-12-18T12:00:00Z'}],
  statistics: {total_items: 1},
}});

beforeEach(() => getEventShopHistory.mockReset());

test('seasonal histories use different filters and show their own purchase currencies', async () => {
  getEventShopHistory.mockResolvedValueOnce(history('Новогодний мешок', 'Снег', 73))
    .mockResolvedValueOnce(history('Мешок Некрополя', 'Осколок некрополя', 300));
  const {rerender} = render(<EventShopHistory eventType="winter" eventId={8} />);

  expect(await screen.findByText('Новогодний мешок')).toBeInTheDocument();
  expect(screen.getByText('73 Снег')).toBeInTheDocument();
  expect(getEventShopHistory).toHaveBeenLastCalledWith({event_type: 'winter', event_id: 8});

  rerender(<EventShopHistory eventType="autumn" />);
  expect(await screen.findByText('Мешок Некрополя')).toBeInTheDocument();
  expect(screen.getByText('300 Осколок некрополя')).toBeInTheDocument();
  expect(screen.queryByText('Новогодний мешок')).not.toBeInTheDocument();
  expect(getEventShopHistory).toHaveBeenLastCalledWith({event_type: 'autumn'});
});

test('a late winter history cannot overwrite the autumn history', async () => {
  let resolveWinter;
  getEventShopHistory.mockImplementationOnce(() => new Promise(resolve => {resolveWinter = resolve;}))
    .mockResolvedValueOnce(history('Мешок Некрополя', 'Осколок некрополя', 300));
  const {rerender} = render(<EventShopHistory eventType="winter" eventId={8} />);
  await waitFor(() => expect(resolveWinter).toEqual(expect.any(Function)));
  rerender(<EventShopHistory eventType="autumn" />);
  expect(await screen.findByText('Мешок Некрополя')).toBeInTheDocument();
  await act(async () => resolveWinter(history('Новогодний мешок', 'Снег', 73)));
  expect(screen.getByText('Мешок Некрополя')).toBeInTheDocument();
  expect(screen.queryByText('Новогодний мешок')).not.toBeInTheDocument();
});
