import apiClient from './apiClient';
import { createAuctionLot, fetchAuctionQuote } from './auction';

jest.mock('./apiClient', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

test('requests the server quote for the selected paid hours', async () => {
    const result = { duration_hours: 72, paid_days: 3, commission: 1500,
        end_time: '2026-12-22T00:00:00+03:00', timezone: 'Europe/Moscow',
        server_time: '2026-12-19T23:00:00+03:00', remaining_seconds: 176400, shorter_than_paid_days: true };
    apiClient.get.mockResolvedValue({ data: result });
    await expect(fetchAuctionQuote(72)).resolves.toEqual(result);
    expect(apiClient.get).toHaveBeenCalledWith('/auction/quote', { params: { duration_hours: 72 } });
});

test('posts the expected deadline as received from the server', async () => {
    const data = { item_id: 0, name: 'Кинжал', start_price: 10, price_step: 1, buyout_price: 0,
        duration_hours: 24, expected_end_time: '2026-12-21T00:00:00+03:00' };
    apiClient.post.mockResolvedValue({ data: { status: true } });
    await createAuctionLot(data);
    expect(apiClient.post).toHaveBeenCalledWith('/auction/lots', data);
});
