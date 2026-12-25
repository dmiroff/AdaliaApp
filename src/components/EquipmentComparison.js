import { useEffect, useState } from 'react';
import apiClient from '../http/apiClient';
import { comparisonSlots, comparisonStats } from '../utils/equipmentComparison';
import { dict_translator } from '../utils/Helpers';

function HeroTotals({id, slot, player}) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    setPreview(null);
    apiClient.get('/character/equipment-preview/' + id, {
      params: {slot}, signal: controller.signal,
    }).then(({data}) => {
      if (!controller.signal.aborted) setPreview(data);
    }).catch(error => {
      if (!controller.signal.aborted) setPreview({
        error: error.response?.data?.detail || 'Не удалось рассчитать параметры героя.',
      });
    });
    return () => controller.abort();
  }, [id, slot, player]);

  if (!preview) return <p role="status">Рассчитываем параметры героя…</p>;
  if (preview.error) return <p role="alert">{preview.error}</p>;
  const {before, after} = preview;
  const primary = ['max_health', 'defence', 'main_weapon_damage'];
  const keys = [...primary,
    ...Object.keys(before).filter(key => before[key] !== after[key] &&
      !primary.includes(key))];
  const names = {max_health: 'Максимальное здоровье', main_weapon_damage: 'Средний урон основного оружия',
    action_points: 'Очки действия'};
  return <section aria-label="Параметры героя">
    <h4>Параметры героя</h4>
    <div className="comparison-row comparison-heading"><span>Параметр</span><span>Сейчас</span><span>После замены</span></div>
    {keys.map(key => {
      const delta = Number((after[key] - before[key]).toFixed(2));
      return <div key={key} className="comparison-row">
        <span>{names[key] || dict_translator[key] || key}</span>
        <span>{before[key]}</span>
        <span>{after[key]} {delta !== 0 && <strong>({delta > 0 ? '+' : ''}{delta})</strong>}</span>
      </div>;
    })}
    <p className="small">Урон за обычный удар до вычетов цели, без критического удара и дополнительных эффектов оружия.</p>
  </section>;
}

export default function EquipmentComparison({item, player}) {
  const slots = comparisonSlots(item);
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(false);
  if (!item?.is_equippable || !slots.length) return null;
  const slot = slots.includes(selected) ? selected : slots[0];
  const current = player?.[slot];
  const stats = comparisonStats(item, current);
  const format = value => value === undefined || value === null ? '—' :
    typeof value === 'object' ? JSON.stringify(value) : dict_translator[value] || String(value);
  return <details className="equipment-comparison fantasy-paper p-3 mb-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Сравнить с надетым</summary>
    {slots.length > 1 && <label className="d-block mb-2">Слот
      <select className="form-select" value={slot} onChange={event => setSelected(event.target.value)}>
        {slots.map(value => <option key={value} value={value}>{dict_translator[value] || value}</option>)}
      </select>
    </label>}
    {!player?.inventory_new ? <p>Сравнение появится после загрузки персонажа.</p> : <>
      <p className="small">{dict_translator[slot] || slot}: {current?.name || 'Слот свободен'}</p>
      {open && item.id != null && <HeroTotals key={slot + item.id} id={item.id} slot={slot} player={player}/>}
      <h4>Свойства предмета</h4>
      <div className="comparison-row comparison-heading"><span>Параметр</span><span>Сейчас</span><span>Предмет</span></div>
      {stats.map(({key, next, previous, delta}) => <div className="comparison-row" key={key}>
        <span>{dict_translator[key] || key}</span><span>{format(previous)}</span>
        <span>{format(next)} {delta !== null && delta !== 0 && <strong>({delta > 0 ? '+' : ''}{delta})</strong>}</span>
      </div>)}
      {!stats.length && <p className="small">У предметов нет общих параметров для численного сравнения.</p>}

    </>}
  </details>;
}
