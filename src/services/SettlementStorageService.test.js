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
