import { auctionRemainingSeconds, estimateLegacyAuctionQuote, formatAuctionDeadline,
    formatAuctionRemaining, formatAuctionTime, isAuctionQuote, millisecondsUntilMoscowMidnight } from './auctionTime';

const quote = {
    duration_hours: 24,
    paid_days: 1,
    commission: 500,
    end_time: '2026-12-21T00:00:00+03:00',
    timezone: 'Europe/Moscow',
    server_time: '2026-12-20T23:00:00+03:00',
    remaining_seconds: 3600,
    shorter_than_paid_days: true,
};

test.each([
    '2026-12-21T00:00:00+03:00',
    '2026-12-20T21:00:00Z',
    '2026-12-21 00:00:00.037178',
])('displays the actual Moscow midnight for %s', value => {
    expect(formatAuctionTime(value)).toBe('21.12.2026 00:00 МСК');
});

test('does not invent a date when the server response is missing or invalid', () => {
    expect(formatAuctionTime(null)).toBeNull();
    expect(formatAuctionTime('invalid')).toBeNull();
});

test('only legacy unrounded deadlines are placed at the actual settlement midnight', () => {
    expect(formatAuctionDeadline('2026-12-20T14:30:00')).toBe('21.12.2026 00:00 МСК');
    expect(formatAuctionDeadline('2026-12-20T00:00:00.000001')).toBe('21.12.2026 00:00 МСК');
    expect(formatAuctionDeadline('2026-12-20T00:00:00')).toBe('20.12.2026 00:00 МСК');
    expect(formatAuctionDeadline('2026-12-20T14:30:00+03:00')).toBe('20.12.2026 14:30 МСК');
});

test('a usable quote binds the selected duration to an explicit server deadline', () => {
    expect(isAuctionQuote(quote, 24)).toBe(true);
    expect(isAuctionQuote(quote, 48)).toBe(false);
    expect(isAuctionQuote({ ...quote, paid_days: 0 }, 24)).toBe(false);
    expect(isAuctionQuote({ ...quote, end_time: '2026-12-21 00:00:00' }, 24)).toBe(false);
    expect(isAuctionQuote({ ...quote, commission: -500 }, 24)).toBe(false);
    expect(isAuctionQuote({ ...quote, remaining_seconds: undefined }, 24)).toBe(false);
    expect(isAuctionQuote({ ...quote, server_time: '2026-12-20 23:00:00' }, 24)).toBe(false);
});

test('refreshes for the Moscow calendar boundary regardless of browser timezone', () => {
    expect(millisecondsUntilMoscowMidnight(Date.parse('2026-12-19T20:59:30Z'))).toBe(30000);
    expect(millisecondsUntilMoscowMidnight(Date.parse('2026-12-19T21:00:00Z'))).toBe(86400000);
});

test('calendar duration at 23:00 is one hour and commission remains 500', () => {
    const now = Date.parse('2026-12-19T23:00:00+03:00');
    const estimated = estimateLegacyAuctionQuote(24, now);
    expect(estimated).toMatchObject({ paid_days: 1, commission: 500, remaining_seconds: 3600, shorter_than_paid_days: true });
    expect(formatAuctionTime(estimated.end_time)).toBe('20.12.2026 00:00 МСК');
    expect(formatAuctionRemaining(estimated.remaining_seconds)).toBe('1 ч 0 мин');
    expect(formatAuctionRemaining(auctionRemainingSeconds(estimated, 60000))).toBe('0 ч 59 мин');
    expect(formatAuctionRemaining(45)).toBe('менее минуты');
});
