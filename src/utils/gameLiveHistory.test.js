import {mergeGameSnapshot, normalizeGameHistory} from './gameLiveHistory';

const keyboard = {buttons: []};

function reply(id, time, deliveryTime, keys = keyboard) {
  return {id, time, delivery_time: deliveryTime, role: 'bot', keyboard: keys, text: id};
}

test('a late visible reply with a lower ID can replace the active keyboard', () => {
  const prior = {
    cursor: '12/2026-12-05T12:00:00',
    messages: [reply('12', 1000, '2026-12-05T12:00:00.001000')],
    revision: '12',
    keyboard_source: '12',
  };
  const later = reply('11', 1000, '2026-12-05T12:00:00.002000');
  const current = mergeGameSnapshot(prior, {delta: true, messages: [later], cursor: '12/new'});
  expect(current.messages.map(message => message.id)).toEqual(['12', '11']);
  expect(current.revision).toBe('11');
  expect(current.keyboard_source).toBe('11');
  expect(normalizeGameHistory(current).displayRevision).toBe('11');
});

test('a late combat report stays in history without replacing a newer ability menu', () => {
  const prior = {
    messages: [reply('12', 1000, '2026-12-05T12:00:00.001000', {inline: true, buttons: []})],
    revision: '12',
  };
  const report = {...reply('11', 1000, '2026-12-05T12:00:00.002000'), combat_report: true};
  const current = mergeGameSnapshot(prior, {delta: true, messages: [report]});
  expect(current.messages.map(message => message.id)).toEqual(['12', '11']);
  expect(current.revision).toBe('12');
  expect(normalizeGameHistory(current).displayMessageId).toBe('12');
  expect(normalizeGameHistory(current).displayRevision).toBe('12');
});

test('overlapping deltas are deduplicated and retain the same 100-message window', () => {
  const messages = Array.from({length: 100}, (_, i) => reply(String(i+1), i+1, null));
  const result = mergeGameSnapshot({messages}, {
    delta: true,
    messages: [messages[99], reply('101', 101, null)],
  });
  expect(result.messages).toHaveLength(100);
  expect(result.messages[0].id).toBe('2');
  expect(result.messages.filter(message => message.id === '100')).toHaveLength(1);
});

test('an empty delta updates command status while a full reply replaces the history', () => {
  const previous = {messages: [reply('1', 1, null)], revision: '1'};
  const pending = {status: 'unknown'};
  const result = mergeGameSnapshot(previous, {delta: true, messages: [], pending_command: pending});
  expect(result.messages).toBe(previous.messages);
  expect(result.pending_command).toBe(pending);
  expect(mergeGameSnapshot(result, {delta: false, messages: [], revision: '0'}).messages).toEqual([]);
});

test('a passive snowball notice stays visible in history without superseding inline controls', () => {
  const inline = {inline: true, buttons: []};
  const prior = {
    messages: [reply('12', 1000, null, inline)],
    revision: '12',
  };
  const notice = {...reply('13', 2000, null, null), passive_notice: true};
  const current = mergeGameSnapshot(prior, {delta: true, messages: [notice]});
  expect(current.messages.map(message => message.id)).toEqual(['12', '13']);
  expect(current.revision).toBe('12');
  expect(normalizeGameHistory(current).displayMessageId).toBe('12');
  expect(normalizeGameHistory(current).displayRevision).toBe('12');
  expect(normalizeGameHistory({messages: current.messages, revision: '12'}).displayRevision).toBe('12');
});
