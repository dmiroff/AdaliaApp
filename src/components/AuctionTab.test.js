import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AuctionTab from './AuctionTab';
import { Context } from '../index';
import GetDataById from '../http/GetData';
import { fetchAuctionLots, fetchAuctionQuote, createAuctionLot } from '../http/auction';

jest.mock('../index', () => ({ Context: require('react').createContext(null) }));
jest.mock('../http/GetData', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../http/auction', () => ({
    fetchAuctionLots: jest.fn(), fetchAuctionQuote: jest.fn(), createAuctionLot: jest.fn(),
    placeBid: jest.fn(), buyoutLot: jest.fn(),
}));

const firstQuote = { duration_hours: 24, paid_days: 1, commission: 500,
    end_time: '2026-12-20T00:00:00+03:00', timezone: 'Europe/Moscow',
    server_time: '2026-12-19T23:00:00+03:00', remaining_seconds: 3600, shorter_than_paid_days: true };

beforeEach(() => {
    jest.clearAllMocks();
    GetDataById.mockResolvedValue({ data: { id: 7, money: 10000,
        inventory_new: { '99': { name: 'Проверочный предмет', type: 'reagent', count: 1, value: 1000 } } } });
    fetchAuctionLots.mockResolvedValue([
        { id: 91, name: 'Мой клинок', user_id: 7, start_price: 10, price_step: 2, buyout_price: 100,
            end_time: '2026-12-21T00:00:00+03:00' },
        { id: 92, name: 'Чужой щит', user_id: 8, start_price: 20, price_step: 5, buyout_price: 0,
            end_time: '2026-12-19 14:30:00' },
    ]);
    fetchAuctionQuote.mockResolvedValue(firstQuote);
});

test('my lots and other lots show the actual Moscow closing date', async () => {
    const user = { setPlayerInventory: jest.fn(), setPlayer: jest.fn() };
    render(<Context.Provider value={{ user }}><AuctionTab /></Context.Provider>);
    const myCard = (await screen.findByText('№91 Мой клинок')).closest('.card');
    const otherCard = (await screen.findByText('№92 Чужой щит')).closest('.card');
    expect(within(myCard).getByText('Мой лот')).toBeVisible();
    expect(within(myCard).getByText('21.12.2026 00:00 МСК')).toBeVisible();
    expect(within(myCard).getByRole('button', { name: 'Ставка' })).toBeDisabled();
    expect(within(otherCard).getByText('20.12.2026 00:00 МСК')).toBeVisible();
    expect(within(otherCard).getByRole('button', { name: 'Ставка' })).toBeEnabled();
});

test('creation conflict leaves the form open, and success confirms the saved deadline', async () => {
    const newQuote = { ...firstQuote, end_time: '2026-12-21T00:00:00+03:00',
        server_time: '2026-12-20T00:00:01+03:00', remaining_seconds: 86399 };
    createAuctionLot.mockRejectedValueOnce({ response: { status: 409, data: { detail: {
        message: 'Дата завершения изменилась. Подтвердите её.', quote: newQuote,
    } } } }).mockResolvedValueOnce({ status: true, message: 'Лот успешно создан. Комиссия: 500🌕. Торги до 21.12.2026 00:00 МСК.',
        data: { id: 999, commission: 500, end_time: newQuote.end_time } });
    const user = { setPlayerInventory: jest.fn(), setPlayer: jest.fn() };
    render(<Context.Provider value={{ user }}><AuctionTab /></Context.Provider>);
    fireEvent.click(await screen.findByRole('button', { name: /Выставить предмет/ }));
    fireEvent.click(await screen.findByText('Проверочный предмет', { exact: true }));
    await screen.findByText('Завершение: 20.12.2026 00:00 МСК');
    fireEvent.click(screen.getByRole('button', { name: /Выставить на аукцион/ }));
    await screen.findByText('Дата завершения изменилась. Подтвердите её.');
    expect(screen.getByText('Завершение: 21.12.2026 00:00 МСК')).toBeVisible();
    expect(createAuctionLot).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Выставить на аукцион/ }));
    await waitFor(() => expect(createAuctionLot.mock.calls[1][0]).toMatchObject({
        item_id: 99, expected_end_time: newQuote.end_time, duration_hours: 24,
    }));
    expect(await screen.findByText('Лот успешно создан. Комиссия: 500 🌕. Завершение: 21.12.2026 00:00 МСК.')).toBeVisible();
});
