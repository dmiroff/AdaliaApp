const DAY_MS = 24 * 60 * 60 * 1000;
const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000;
const OFFSET_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/;

const moscowDateFormatter = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const parseAuctionTime = value => {
    if (typeof value !== 'string' || !value.trim()) return null;
    let iso = value.trim().replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1');
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso += 'T00:00:00';
    // The older backend stores wall-clock Moscow time without an offset.
    if (!OFFSET_PATTERN.test(iso)) iso += '+03:00';
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
};

const formatMoscowDate = date => {
    const parts = Object.fromEntries(moscowDateFormatter.formatToParts(date)
        .map(({ type, value: part }) => [type, part]));
    return `${parts.day}.${parts.month}.${parts.year} ${parts.hour}:${parts.minute} МСК`;
};

export const formatAuctionTime = value => {
    const date = parseAuctionTime(value);
    return date ? formatMoscowDate(date) : null;
};

export const formatAuctionDeadline = value => {
    const date = parseAuctionTime(value);
    if (!date) return null;
    // New responses already announce the effective settlement deadline. An
    // older server may expose the unrounded timestamp of a chat-created lot.
    if (OFFSET_PATTERN.test(value.trim())) return formatMoscowDate(date);
    const moscowEpoch = date.getTime() + MOSCOW_OFFSET_MS;
    const subMillisecond = /\.\d{3}\d*[1-9]\d*$/.test(value.trim());
    const days = Math.ceil((moscowEpoch + (subMillisecond ? 1 : 0)) / DAY_MS);
    return formatMoscowDate(new Date(days * DAY_MS - MOSCOW_OFFSET_MS));
};

export const isAuctionQuote = (quote, durationHours) => Boolean(
    quote && quote.duration_hours === durationHours &&
    Number.isInteger(quote.paid_days) && quote.paid_days === Math.ceil(durationHours / 24) &&
    Number.isSafeInteger(quote.commission) && quote.commission >= 0 &&
    Number.isSafeInteger(quote.remaining_seconds) && quote.remaining_seconds >= 0 &&
    quote.remaining_seconds <= quote.paid_days * 86400 &&
    typeof quote.shorter_than_paid_days === 'boolean' &&
    typeof quote.server_time === 'string' && OFFSET_PATTERN.test(quote.server_time) &&
    parseAuctionTime(quote.server_time) &&
    typeof quote.end_time === 'string' && OFFSET_PATTERN.test(quote.end_time) &&
    parseAuctionTime(quote.end_time) && quote.timezone === 'Europe/Moscow'
);

export const auctionRemainingSeconds = (quote, elapsedMs = 0) =>
    Math.max(0, quote.remaining_seconds - Math.floor(Math.max(0, elapsedMs) / 1000));

export const formatAuctionRemaining = seconds => {
    if (seconds <= 0) return 'время истекло';
    if (seconds < 60) return 'менее минуты';
    const minutes = Math.floor(seconds / 60);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    return `${days > 0 ? `${days} д ` : ''}${hours} ч ${minutes % 60} мин`;
};

// Only used against the older API, which cannot supply the actual quote.
// The device clock is an estimate; the server's receipt is authoritative.
export const estimateLegacyAuctionQuote = (durationHours, now = Date.now()) => {
    const paidDays = Math.ceil(durationHours / 24);
    const moscowEpoch = now + MOSCOW_OFFSET_MS;
    const end = (Math.floor(moscowEpoch / DAY_MS) + paidDays) * DAY_MS - MOSCOW_OFFSET_MS;
    const remaining = Math.max(0, Math.floor((end - now) / 1000));
    return {
        paid_days: paidDays,
        commission: paidDays * 500,
        end_time: new Date(end).toISOString(),
        remaining_seconds: remaining,
        shorter_than_paid_days: remaining < paidDays * 86400,
    };
};

// Moscow uses UTC+03:00. Refresh the quote after midnight, even if a browser
// has a different local timezone; the server still checks the quoted deadline.
export const millisecondsUntilMoscowMidnight = (now = Date.now()) => {
    const moscowEpoch = now + MOSCOW_OFFSET_MS;
    return (Math.floor(moscowEpoch / DAY_MS) + 1) * DAY_MS - moscowEpoch;
};
