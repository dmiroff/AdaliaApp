import apiClient from './apiClient';
import {eventShopPurchase, exchangeLegacySnowballs, getCurrentEventShop, getEventShopHistory} from './eventShopApi';

jest.mock('./apiClient', () => ({get: jest.fn(), post: jest.fn()}));

beforeEach(() => {
  apiClient.get.mockReset().mockResolvedValue({data: {status: 200}});
  apiClient.post.mockReset().mockResolvedValue({data: {status: 200}});
});

test('winter purchases carry their season and request ID over the existing purchase endpoint', async () => {
  await eventShopPurchase(301, 'consumable', 2, {event_type: 'winter', event_id: 8, request_id: 'receipt'});
  expect(apiClient.post).toHaveBeenCalledWith('/event-shop/purchase', {
    product_id: 301, product_type: 'consumable', quantity: 2, event_type: 'winter', event_id: 8, request_id: 'receipt',
  });
  await eventShopPurchase(201, 'consumable', 1, {request_id: 'legacy'});
  expect(apiClient.post).toHaveBeenLastCalledWith('/event-shop/purchase', {
    product_id: 201, product_type: 'consumable', request_id: 'legacy',
  });
});

test('catalogue and filtered history use the existing endpoints', async () => {
  await getCurrentEventShop();
  expect(apiClient.get).toHaveBeenLastCalledWith('/event-shop/current');
  await getEventShopHistory({event_type: 'winter', event_id: 8});
  expect(apiClient.get).toHaveBeenLastCalledWith('/event-shop/history', {params: {event_type: 'winter', event_id: 8}});
});

test('exchange submits the exact confirmed season, revision, rate and amount', async () => {
  const confirmation = {event_id: 8, revision: 17, rate: 5, quantity: 300};
  await exchangeLegacySnowballs(confirmation);
  expect(apiClient.post).toHaveBeenCalledWith('/event-shop/winter/exchange-snowballs', confirmation);
});
