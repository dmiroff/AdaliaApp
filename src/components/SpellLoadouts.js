import React, { useEffect, useState } from 'react';
import api from '../http/apiClient';
import { premiumPurchase } from '../http/premiumApi';
import { moveSpell, SPELL_BOOK_PRICE, SPELL_BOOK_PRODUCT_ID } from '../utils/spellBook';
import SpellSortList from './SpellSortList';

const endpoint = '/player/spells/loadouts';
const nameLimit = 30;

function messageFor(error, fallback) {
  const detail = error.response?.data?.detail;
  return typeof detail === 'string' ? detail : fallback;
}

export default function SpellLoadouts({ activeOrder, disabled, onRestored, onBusyChange }) {
  const [book, setBook] = useState(null);
  const [newName, setNewName] = useState('');
  const [selection, setSelection] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [skipped, setSkipped] = useState([]);
  const selected = book?.loadouts.find(loadout => loadout.id === selection?.id);
  const editing = Boolean(selected && !book.unavailable && !disabled && !busy);
  const dirty = selected && (selection.name !== selected.name ||
    selection.order.some((key, index) => key !== selected.spells[index].key));

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setBook(data);
    }).catch(error => {
      if (!controller.signal.aborted) setError(messageFor(error, 'Не удалось открыть сохранённые наборы.'));
    });
    return () => controller.abort();
  }, []);

  function choose(loadout) {
    setSelection(loadout ? {
      id: loadout.id,
      name: loadout.name,
      order: loadout.spells.map(spell => spell.key),
    } : null);
  }

  function accept(data, id) {
    setBook(data);
    choose(data.loadouts.find(loadout => loadout.id === id));
  }

  async function run(operation, fallback) {
    if (busy || disabled) return;
    setBusy(true);
    onBusyChange(true);
    setError('');
    setNotice('');
    setSkipped([]);
    try {
      await operation();
    } catch (error) {
      setError(messageFor(error, fallback));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  const buy = () => run(async () => {
    const result = await premiumPurchase(SPELL_BOOK_PRODUCT_ID);
    setBook((await api.get(endpoint)).data);
    setNotice(result.message);
  }, 'Не удалось купить книгу. Проверьте баланс и попробуйте ещё раз.');

  const save = event => {
    event.preventDefault();
    run(async () => {
      const { data } = await api.post(endpoint, { name: newName.trim(), order: activeOrder });
      accept(data, data.id);
      setNewName('');
      setNotice('Набор записан.');
    }, 'Не удалось записать набор.');
  };

  const path = selected ? `${endpoint}/${selected.id}` : null;
  const update = event => {
    event.preventDefault();
    run(async () => {
      const { data } = await api.put(path, { name: selection.name.trim(), order: selection.order });
      accept(data, selected.id);
      setNotice('Изменения набора сохранены.');
    }, 'Не удалось сохранить изменения.');
  };

  const remove = () => {
    if (!window.confirm(`Удалить набор «${selected.name}»?`)) return;
    run(async () => {
      accept((await api.delete(path)).data);
      setNotice('Набор удалён.');
    }, 'Не удалось удалить набор.');
  };

  const restore = () => run(async () => {
    const { data } = await api.post(`${path}/restore`);
    onRestored(data);
    setNotice(data.restored
      ? `Набор «${data.name}» · восстановлено ${data.restored}.`
      : 'В этом наборе сейчас нет доступных заклинаний. Текущие заклинания сохранены.');
    setSkipped(data.skipped);
  }, 'Не удалось восстановить набор.');

  return (
    <section className="spell-loadouts" aria-label="Сохранённые наборы заклинаний">
      {error && <p className="spell-book-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {skipped.length > 0 && (
        <details open>
          <summary>Пропущено заклинаний · {skipped.length}</summary>
          <ul>{skipped.map(spell => <li key={spell.name}><strong>{spell.name}</strong> · {spell.reason}</li>)}</ul>
        </details>
      )}
      {!book && (error ? (
        <div className="spell-book-tools">
          <button type="button" disabled={busy || disabled} onClick={() => run(async () => {
            setBook((await api.get(endpoint)).data);
          }, 'Не удалось открыть сохранённые наборы.')}>Обновить наборы</button>
        </div>
      ) : <p role="status">Загрузка наборов…</p>)}
      {book?.unavailable && <p>{book.unavailable}</p>}
      {book && !book.purchased && (
        <div className="spell-book-tools">
          <p>Книга хранит именованные наборы заклинаний для восстановления после сброса.</p>
          <button type="button" disabled={busy || disabled || Boolean(book.unavailable)} onClick={buy}>
            Купить Книгу заклинаний за {SPELL_BOOK_PRICE} 💎
          </button>
        </div>
      )}
      {book?.purchased && (
        <>
          <form className="spell-book-tools spell-loadouts-form" onSubmit={save}>
            <label>
              Название нового набора
              <input value={newName} onChange={event => setNewName(event.target.value)} maxLength={nameLimit} />
            </label>
            <button type="submit" disabled={busy || disabled || !newName.trim() || !activeOrder.length || Boolean(book.unavailable)}>
              Записать текущие заклинания
            </button>
          </form>
          {book.loadouts.length > 0 ? (
            <label className="spell-loadouts-field">
              Сохранённый набор
              <select value={selected?.id || ''} disabled={busy} onChange={event => {
                choose(book.loadouts.find(loadout => loadout.id === event.target.value));
                setSkipped([]);
                setNotice('');
                setError('');
              }}>
                <option value="">Выберите набор</option>
                {book.loadouts.map(loadout => (
                  <option key={loadout.id} value={loadout.id}>{loadout.name} · {loadout.spells.length}</option>
                ))}
              </select>
            </label>
          ) : <p>В книге пока нет наборов.</p>}
          {selected && (
            <>
              <form className="spell-book-tools spell-loadouts-form" onSubmit={update}>
                <label>
                  Название набора
                  <input value={selection.name} disabled={!editing} maxLength={nameLimit}
                    onChange={event => setSelection(previous => ({ ...previous, name: event.target.value }))} />
                </label>
                <button type="submit" disabled={!editing || !dirty || !selection.name.trim()}>Сохранить изменения</button>
                <button type="button" disabled={!editing || dirty} onClick={restore}>Восстановить набор</button>
                <button type="button" disabled={!editing} onClick={remove}>Удалить набор</button>
              </form>
              <SpellSortList
                compact
                order={selection.order}
                disabled={!editing}
                elementOf={key => selected.spells.find(spell => spell.key === key)?.element}
                onMove={(key, index) => setSelection(previous => ({
                  ...previous, order: moveSpell(previous.order, key, index),
                }))}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
