import React, { useEffect, useState } from 'react';
import api from '../http/apiClient';
import { premiumPurchase } from '../http/premiumApi';
import { moveSpell } from '../utils/spellBook';
import SpellSortList from './SpellSortList';
import './SpellBook.css';

export const ABILITY_ORDER_PRODUCT_ID = 33;
export const ABILITY_ORDER_PRICE = 200;
const endpoint = '/player/abilities/order';

export default function AbilityOrder({ onPurchased }) {
  const [data, setData] = useState(null);
  const [order, setOrder] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState(false);
  const names = Object.fromEntries((data?.abilities || []).map(row => [row.key, row.name]));
  const saved = (data?.abilities || []).map(row => row.key);
  const dirty = order.some((key, index) => key !== saved[index]);
  const editable = Boolean(data?.purchased && !data.unavailable && !busy);

  function accept(value) {
    setData(value);
    setOrder(value.abilities.map(row => row.key));
  }

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) accept(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Не удалось загрузить порядок умений.');
    });
    return () => controller.abort();
  }, []);

  async function run(operation, fallback) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await operation();
    } catch (failure) {
      const detail = failure.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : failure.message || fallback);
    } finally {
      setBusy(false);
    }
  }

  const buy = () => run(async () => {
    const response = await premiumPurchase(ABILITY_ORDER_PRODUCT_ID);
    accept(response.data);
    onPurchased?.(response.data.daleons);
    setConfirming(false);
    setNotice(response.message);
  }, 'Не удалось приобрести настройку порядка умений.');

  const save = () => run(async () => {
    accept((await api.post(endpoint, { order })).data);
    setNotice('Порядок сохранён. Он будет использован в меню «Умения» в бою.');
  }, 'Не удалось сохранить порядок умений.');

  return <section className="spell-book mb-3" aria-label="Порядок умений">
    <h3 className="spell-book-heading">Порядок умений</h3>
    {!data && !error && <p role="status">Загрузка умений…</p>}
    {error && <p role="alert" className="spell-book-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {data?.unavailable && <p>{data.unavailable}</p>}
    {data && !data.purchased && <>
      <p>Откройте настройку за {data.price} 💎 один раз и меняйте порядок умений в бою в любое время вне боя.</p>
      <p>Ваш баланс: {data.daleons} 💎</p>
      <div className="spell-book-tools">
        {confirming ? <>
          <button type="button" disabled={busy || Boolean(data.unavailable)} onClick={buy}>Подтвердить покупку за {data.price} 💎</button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)}>Отмена</button>
        </> : <button type="button" disabled={busy || Boolean(data.unavailable) || data.daleons < data.price}
          onClick={() => setConfirming(true)}>Купить за {data.price} 💎</button>}
      </div>
    </>}
    {data?.purchased && <>
      <p>Перетащите умение или выберите его позицию. В бою отображаются доступные умения в этом порядке.</p>
      <div className="spell-book-tools">
        <button type="button" disabled={!editable || !dirty} onClick={() => setOrder(saved)}>Отменить изменения</button>
        <button type="button" disabled={!editable || !dirty} onClick={save}>Сохранить порядок</button>
      </div>
      {order.length === 0 && <p>Боевых умений пока нет.</p>}
      <SpellSortList order={order} disabled={!editable} compact labelOf={key => names[key]}
        onMove={(key, index) => { setOrder(current => moveSpell(current, key, index)); setNotice(''); }}/>
    </>}
    <div className="spell-book-tools mt-2">
      <button type="button" disabled={busy} onClick={() => run(async () => accept((await api.get(endpoint)).data),
        'Не удалось загрузить порядок умений.')}>Обновить список</button>
    </div>
  </section>;
}
