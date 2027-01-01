import apiClient from '../http/apiClient';
import { settlementService } from './SettlementService';

jest.mock('../http/apiClient', () => ({post: jest.fn()}));

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem('access_token', 'fixture-token');
});
afterEach(() => localStorage.clear());

test('posts the selected stack and an integer quantity; JWT identifies the player', async () => {
  const data = {deposit_items: [], resources: {114: 3}, deposited: {item_id: '114', count: 3}};
  apiClient.post.mockResolvedValue({status: 200, data: {status: 200, data, message: 'Сложено'}});
  await expect(settlementService.storeResource(8, '114', 3)).resolves.toEqual({status: 200, data, message: 'Сложено'});
  expect(apiClient.post).toHaveBeenCalledWith('/guild/8/settlement/storage/store',
    {item_id: '114', quantity: 3}, {headers: {Authorization: 'Bearer fixture-token'}});
});

test('preserves the server conflict message for reconfirmation', async () => {
  apiClient.post.mockRejectedValue({response: {status: 409, data: {detail: 'Вместимость склада изменилась'}}});
  await expect(settlementService.storeResource(8, '114', 3)).resolves.toEqual({status: 409, data: null, message: 'Вместимость склада изменилась'});
});

test.each([
  [400, 'Недостаточно свободного места в инвентаре. Можно забрать до 9 шт.'],
  [400, 'На складе осталось 4 шт. Выберите меньшее количество.'],
  [403, 'Для взаимодействия надо находиться в поселении своей гильдии'],
  [404, 'Гильдия не найдена']
])('withdrawal shows the reason for HTTP %i', async (status, detail) => {
  apiClient.post.mockRejectedValue({response: {status, data: {detail}}});
  await expect(settlementService.takeResource(8, 42, 117, 10)).resolves.toEqual({status, message: detail, data: null});
  expect(apiClient.post).toHaveBeenCalledWith('/guild/8/settlement/storage/take',
    {player_id: 42, resource_id: 117, quantity: 10}, {headers: {Authorization: 'Bearer fixture-token'}});
});
