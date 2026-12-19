import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CreateAuctionModal from './CreateAuctionModal';
import { fetchAuctionQuote } from '../http/auction';

jest.mock('../http/auction', () => ({ fetchAuctionQuote: jest.fn() }));

const item = { id: 473, name: 'Проверочный кастет', value: 1000, count: 1, type: 'right_hand' };
const inventoryItems = [item];
const quote = (hours = 24, endTime = '2026-12-20T00:00:00+03:00', serverTime = '2026-12-19T23:00:00+03:00') => {
    const seconds = Math.floor((Date.parse(endTime) - Date.parse(serverTime)) / 1000);
    return {
        duration_hours: hours, paid_days: hours / 24, commission: 500 * hours / 24,
        end_time: endTime, timezone: 'Europe/Moscow', server_time: serverTime,
        remaining_seconds: seconds, shorter_than_paid_days: seconds < hours * 3600,
    };
};
const renderModal = onCreate => render(<CreateAuctionModal show onHide={jest.fn()}
    onCreate={onCreate} playerData={{ money: 10000 }} inventoryItems={inventoryItems} />);
const publishButton = () => screen.getByRole('button', { name: /Выставить на аукцион/ });
const chooseItem = () => fireEvent.click(screen.getByText(item.name, { exact: true }));

beforeEach(() => jest.clearAllMocks());

test('shows the server deadline and paid days and publishes the selected quote', async () => {
    fetchAuctionQuote.mockResolvedValueOnce(quote()).mockResolvedValueOnce(quote(48, '2026-12-21T00:00:00+03:00'));
    const onCreate = jest.fn().mockResolvedValue({ status: true });
    renderModal(onCreate);
    chooseItem();
    await screen.findByText('Завершение: 20.12.2026 00:00 МСК');
    expect(screen.getByText(/до завершения фактически 1 ч 0 мин/)).toBeVisible();
    expect(screen.getByRole('option', { name: '1 календарный день' })).toBeVisible();
    expect(screen.getByText('500 🌕', { selector: 'strong' })).toBeVisible();
    fireEvent.change(screen.getByRole('combobox', { name: 'Время действия' }), { target: { value: '48' } });
    await screen.findByText('Завершение: 21.12.2026 00:00 МСК');
    expect(screen.getByText('1000 🌕', { selector: 'strong' })).toBeVisible();
    fireEvent.click(publishButton());
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith({
        item_id: 473, name: item.name, start_price: 500, price_step: 100, buyout_price: 1000,
        duration_hours: 48, expected_end_time: '2026-12-21T00:00:00+03:00',
    }));
});

test('a midnight quote conflict preserves the item and requires a second click', async () => {
    fetchAuctionQuote.mockResolvedValue(quote());
    const updated = quote(24, '2026-12-21T00:00:00+03:00', '2026-12-20T00:00:01+03:00');
    const onCreate = jest.fn().mockRejectedValueOnce({ response: { status: 409, data: { detail: {
        message: 'Дата обновилась. Проверьте срок и подтвердите ещё раз.', quote: updated,
    } } } }).mockResolvedValueOnce({ status: true });
    renderModal(onCreate);
    chooseItem();
    await screen.findByText('Завершение: 20.12.2026 00:00 МСК');
    fireEvent.click(publishButton());
    await screen.findByText('Дата обновилась. Проверьте срок и подтвердите ещё раз.');
    await screen.findByText('Завершение: 21.12.2026 00:00 МСК');
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(publishButton()).toBeEnabled();
    fireEvent.click(publishButton());
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(2));
    expect(onCreate.mock.calls[1][0]).toEqual({
        ...onCreate.mock.calls[0][0], expected_end_time: updated.end_time,
    });
});

test('ignores a slower response for a previously selected duration', async () => {
    let finishOld;
    fetchAuctionQuote.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
        .mockResolvedValueOnce(quote(72, '2026-12-22T00:00:00+03:00'));
    const onCreate = jest.fn().mockResolvedValue({ status: true });
    renderModal(onCreate);
    chooseItem();
    expect(publishButton()).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Время действия' }), { target: { value: '72' } });
    await screen.findByText('Завершение: 22.12.2026 00:00 МСК');
    await act(async () => finishOld(quote()));
    expect(screen.queryByText('Завершение: 20.12.2026 00:00 МСК')).not.toBeInTheDocument();
    fireEvent.click(publishButton());
    await waitFor(() => expect(onCreate.mock.calls[0][0]).toMatchObject({ duration_hours: 72,
        expected_end_time: '2026-12-22T00:00:00+03:00' }));
});

test('warns explicitly before using an older server without quote support', async () => {
    fetchAuctionQuote.mockRejectedValue({ response: { status: 404 } });
    const onCreate = jest.fn().mockResolvedValue({ status: true });
    renderModal(onCreate);
    chooseItem();
    await screen.findByText(/Показанное время рассчитано по часам устройства/);
    expect(screen.getByText(/Ориентировочное завершение:/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Выставить с ориентировочным сроком/ }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate.mock.calls[0][0]).not.toHaveProperty('expected_end_time');
});

test('does not treat a temporary failure as an older server and supports retry', async () => {
    fetchAuctionQuote.mockRejectedValueOnce({ response: { status: 503 } }).mockResolvedValueOnce(quote());
    const onCreate = jest.fn();
    renderModal(onCreate);
    chooseItem();
    await screen.findByText(/Не удалось уточнить срок аукциона/);
    expect(publishButton()).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Выставить с ориентировочным сроком/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Повторить запрос' }));
    await screen.findByText('Завершение: 20.12.2026 00:00 МСК');
    expect(publishButton()).toBeEnabled();
    expect(onCreate).not.toHaveBeenCalled();
});

test('refreshes the displayed quote after Moscow midnight without creating a lot', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-19T20:59:59Z'));
    let view;
    try {
        fetchAuctionQuote.mockResolvedValueOnce(quote(24, '2026-12-20T00:00:00+03:00', '2026-12-19T23:59:59+03:00'))
            .mockResolvedValueOnce(quote(24, '2026-12-21T00:00:00+03:00', '2026-12-20T00:00:00+03:00'));
        const onCreate = jest.fn();
        view = renderModal(onCreate);
        await screen.findByText('Завершение: 20.12.2026 00:00 МСК');
        await act(async () => { jest.advanceTimersByTime(1200); });
        await screen.findByText('Завершение: 21.12.2026 00:00 МСК');
        expect(screen.getByText(/Дата завершения изменилась/)).toBeVisible();
        expect(onCreate).not.toHaveBeenCalled();
    } finally {
        view?.unmount();
        jest.useRealTimers();
    }
});

test('uses server remaining time and elapsed time even if the device clock is wrong', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2025-01-01T10:00:00Z'));
    let view;
    try {
        fetchAuctionQuote.mockResolvedValue(quote());
        view = renderModal(jest.fn());
        await screen.findByText(/до завершения фактически 1 ч 0 мин/);
        await act(async () => { jest.advanceTimersByTime(60000); });
        expect(screen.getByText(/до завершения фактически 0 ч 59 мин/)).toBeVisible();
        expect(fetchAuctionQuote).toHaveBeenCalledTimes(1);
    } finally {
        view?.unmount();
        jest.useRealTimers();
    }
});
