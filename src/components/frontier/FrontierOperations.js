import React, {useEffect, useState} from 'react';

const statuses = {
  idle: 'На стоянке', march: 'В походе', garrison: 'Гарнизон', battle: 'В бою',
  moving: 'В пути', held: 'Проход закрыт', isolated: 'Отрезан от базы',
  convoy: 'Охраняет караван', escort: 'Охраняет караван',
};
const filters = [['all', 'Все'], ['army', 'Отряды'], ['scout', 'Разведка'], ['caravan', 'Караваны']];
const time = (value, polygon) => new Date(value * 1000).toLocaleTimeString('ru-RU', {
  hour:'2-digit', minute:'2-digit', timeZone:polygon ? 'Europe/Moscow' : undefined,
});
export const locationName = id => id?.startsWith('base:') ? 'Поселение' : id;
const armyName = army => army.name || (army.owner === null ? `Местный отряд ${army.id}` : `Отряд ${army.id}`);

export function mapOperations(strategy) {
  const armies = new Map((strategy?.armies || []).map(army => [army.id, army]));
  const operations = [];
  for (const route of strategy?.orders || []) {
    const army = armies.get(route.army);
    if (army) {
      operations.push({key:`army:${army.id}`, kind:'army', name:armyName(army), at:army.at, status:army.status,
        route, army});
      armies.delete(army.id);
    } else {
      const kind = route.kind === 'scout' ? 'scout' : 'army';
      operations.push({key:`route:${route.id}`, kind, name:kind === 'scout' ? 'Разведчик' : 'Поход',
        at:route.path?.[route.step], status:'moving', route});
    }
  }
  for (const caravan of strategy?.caravans || []) {
    if (!caravan.at) continue;
    operations.push({key:`caravan:${caravan.id}`, kind:'caravan', name:'Караван', at:caravan.at,
      target:caravan.target, status:caravan.status, route:caravan.status === 'moving' ? caravan : null});
  }
  for (const army of armies.values()) {
    operations.push({key:`army:${army.id}`, kind:'army', name:armyName(army), at:army.at, status:army.status, army});
  }
  for (const army of strategy?.enemy_armies || []) {
    const owner=strategy.guilds?.find(guild=>guild.id===army.owner)?.name;
    operations.push({key:`army:${army.id}`, kind:'army', name:armyName(army), at:army.at,
      status:army.status, army, observed:owner||'Разведданные'});
  }
  return operations;
}

function OperationStatus({status}) {
  return <span className="frontier-operation-status" data-status={status}>{statuses[status] || status}</span>;
}

function TransitionTime({next, clock, polygon}) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    if (polygon || !next) return;
    const timer = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(timer);
  }, [polygon, next]);
  const seconds = Math.ceil(next - (polygon && Number.isFinite(clock) ? clock : now));
  if (!next) return null;
  const duration = seconds >= 60 ? `${Math.floor(seconds/60)} мин ${seconds%60} с` : `${seconds} с`;
  return <div className="frontier-transition-time">
    <span>Следующий переход</span>
    <strong>{seconds > 0 ? duration : 'Ожидает расчёта'}</strong>
    <small>{time(next, polygon)}{polygon ? ' МСК' : ''}</small>
  </div>;
}

export function OperationPreview({item, clock, polygon, onClose, onLocate, onFit, onOpenArmy, armyAction, unitNames}) {
  const {route, army} = item;
  const steps = route?.path || [];
  const step = Math.min(route?.step ?? 0, Math.max(steps.length - 1, 0));
  const unitCount = army && Object.values(army.units || {}).reduce((sum, count) => sum + count, 0);
  const readiness = Number.isFinite(army?.readiness) ? Math.round(army.readiness * 100) : null;
  return <aside className="frontier-sector-panel frontier-operation-preview" aria-label="Сведения об операции">
    <header className="frontier-sector-heading">
      <div>
        <h3>{item.name}</h3>
        <OperationStatus status={item.status}/>
      </div>
      <button type="button" className="frontier-sector-close" aria-label="Закрыть сведения об операции"
        onClick={onClose}>×</button>
    </header>
    <div className="frontier-sector-body">
      <div className="frontier-operation-place">{locationName(item.at)}
        {(route?.target || item.target) && <> <span aria-hidden="true">→</span> {locationName(route?.target || item.target)}</>}
      </div>
      {item.observed && <p className="frontier-operation-units">{item.observed}</p>}
      {army && <p className="frontier-operation-units">Бойцов {unitCount}
        {readiness !== null && <> · Готовность {readiness}%</>}
      </p>}
      {!!unitCount && unitNames && <details className="frontier-preview-roster">
        <summary>Состав отряда</summary>
        <ul>{Object.entries(army.units).map(([id,count])=><li key={id}>{unitNames[id]||id} × {count}</li>)}</ul>
      </details>}
      {route && <TransitionTime next={route.next} clock={clock} polygon={polygon}/>}
      {steps.length > 1 && <>
        <div className="frontier-route-progress">
          <div>Пройдено переходов <strong>{step} из {steps.length - 1}</strong></div>
          <progress value={step} max={steps.length - 1} aria-label="Переходы по маршруту"/>
        </div>
        <ol className="frontier-route-steps">
          {steps.map((cell, index) => <li key={`${cell}:${index}`} data-step={index === step ? 'current' : index < step ? 'past' : 'upcoming'}>
            <button type="button" aria-current={index === step ? 'step' : undefined} onClick={() => onLocate(cell)}>
              <span>{locationName(cell)}</span>
              {index === step && <small>Сейчас</small>}
              {index === step + 1 && <small>Дальше</small>}
              {index === steps.length - 1 && index > step + 1 && <small>Цель</small>}
            </button>
          </li>)}
        </ol>
      </>}
      <div className="frontier-preview-actions">
        <button type="button" onClick={onFit}>{steps.length > 1 ? 'Весь маршрут' : 'Показать на карте'}</button>
        {onOpenArmy && <button type="button" onClick={onOpenArmy}>{armyAction}</button>}
      </div>
    </div>
  </aside>;
}

export default function FrontierOperations({items, activeKey, onSelect, battle, onReport}) {
  const [filter, setFilter] = useState('all');
  const visible = filter === 'all' ? items : items.filter(item => item.kind === filter);
  return <section className="frontier-operations" aria-label="Операции на карте">
    <h3>Операции</h3>
    <div className="frontier-operation-filters" aria-label="Фильтр операций">
      {filters.map(([id, name]) => <button key={id} type="button" aria-pressed={id === filter}
        onClick={() => setFilter(id)}>{name}</button>)}
    </div>
    {visible.length ? <ul className="frontier-operation-list">
      {visible.map(item => <li key={item.key}>
        <button type="button" className="frontier-operation-row" data-kind={item.kind}
          aria-pressed={item.key === activeKey} onClick={() => onSelect(item)}>
          <span className="frontier-operation-row-title"><strong>{item.name}</strong><OperationStatus status={item.status}/></span>
          <span>{item.observed && `${item.observed} · `}{locationName(item.at)}
            {(item.route?.target || item.target) && ` → ${locationName(item.route?.target || item.target)}`}</span>
        </button>
      </li>)}
    </ul> : <p className="frontier-operations-empty">{items.length ?
      'По выбранному фильтру операций нет.' : 'Действующих отрядов и маршрутов пока нет.'}</p>}
    {battle && onReport && <button type="button" className="frontier-last-battle" onClick={() => onReport(battle.battle)}>
      <span>Последний бой{battle.sector && ` · ${battle.sector}`}</span><strong>Открыть отчёт →</strong>
    </button>}
  </section>;
}
