import React, {useEffect, useState} from 'react';
import {Alert, Button, Card} from 'react-bootstrap';
import api from '../http/apiClient';

const endpoint = '/frontier-economy/castle-upkeep';
const fmt = value => Number(value || 0).toLocaleString('ru-RU');

export default function CastleUpkeepPanel({guildId, refresh, onChanged, disabled}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    api.get(endpoint).then(({data: result}) => {
      if (active && result.guild_id === guildId && Array.isArray(result.castles)) {
        setData(result); setError('');
      }
    }).catch(e => {
      if (active) setError(e.response?.data?.detail || 'Не удалось загрузить содержание замков.');
    });
    return () => {active = false;};
  }, [guildId, refresh]);

  const change = async (castle, command) => {
    if (sending || disabled) return;
    setSending(true); setError('');
    try {
      const result = (await api.post(endpoint, {guild_id: guildId, castle_id: castle.id, command})).data;
      setData(result);
      if (onChanged) await onChanged();
    } catch (e) {
      setError(e.response?.data?.detail || 'Не удалось сохранить настройку. Обновите казну.');
    } finally {setSending(false);}
  };

  if (!data || data.guild_id !== guildId || data.exempt) return error ? <Alert variant="warning">{error}</Alert> : null;
  if (!data.castles.length) return null;
  const total = data.castles.reduce((sum, castle) => sum + (castle.enabled ? castle.daily_price : 0), 0);
  return <section className="mb-4" aria-label="Содержание замков">
    <h3>Содержание замков</h3>
    <p>25 000 монет в сутки за уровень склада, алхимической лаборатории, казарм и рунной библиотеки. Через семь дней неоплаты замок вернётся нейтралам.</p>
    <p>Включённая автооплата составляет <strong>{fmt(total)} монет в сутки</strong>. При отключении задолженность продолжает начисляться.</p>
    {error && <Alert variant="danger">{error}</Alert>}
    <div className="d-grid gap-2">
      {data.castles.map(castle => <Card key={castle.id} body className="fantasy-paper">
        <div className="d-flex align-items-start justify-content-between flex-wrap gap-2">
          <h4 className="h5 mb-0">{castle.name}</h4>
          <strong>{fmt(castle.daily_price)} монет/сутки</strong>
        </div>
        <p className="small mb-2 mt-2">Склад {castle.levels.storage_lvl} · Алхимия {castle.levels.alchemist_lvl} · Библиотека {castle.levels.runestones_lvl} · Казармы {castle.levels.barracs_lvl}</p>
        <p className="mb-1">Автооплата {castle.enabled ? 'включена' : 'отключена'}. Долг {fmt(castle.debt)} монет.</p>
        {castle.deadline && <p className="mb-1 text-danger">Оплатить до {castle.deadline.split('-').reverse().join('.')} 00:00 МСК.</p>}
        {data.can_manage && <div className="d-flex flex-wrap gap-2 mt-2">
          <Button size="sm" variant={castle.enabled ? 'outline-secondary' : 'primary'} disabled={sending || disabled}
            onClick={() => change(castle, castle.enabled ? 'disable' : 'enable')}>{castle.enabled ? 'Отключить автооплату' : 'Включить автооплату'}</Button>
          {castle.debt > 0 && <Button size="sm" disabled={sending || disabled || data.gold < castle.debt}
            onClick={() => change(castle, 'pay')}>Оплатить {fmt(castle.debt)} монет</Button>}
        </div>}
      </Card>)}
    </div>
  </section>;
}
