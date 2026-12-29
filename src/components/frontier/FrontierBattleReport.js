import React, {useState} from 'react';
import {Modal} from 'react-bootstrap';
import FrontierBattleCasualties from './FrontierBattleCasualties';
import './FrontierBattleReport.css';

const battleNames = {
  capture: 'Захват сектора',
  raid: 'Набег на сектор',
  raid_base: 'Набег на поселение',
  siege: 'Осада замка',
  intercept: 'Перехват каравана',
};
const scoreEndings = {
  no_damage: 'Пять раундов подряд прошли без урона.',
  round_limit: 'Достигнут предел раундов.',
};
const number = value => Number(value).toLocaleString('ru-RU', {maximumFractionDigits: 3});
const logFilters = [['all', 'Все'], ['hit', 'Удары'], ['effect', 'Эффекты'], ['loss', 'Потери']];

function logKind(line) {
  if (line.startsWith('☠')) return 'loss';
  if (/^[⚔💥]/u.test(line)) return 'hit';
  if (/^[✨💚♻]/u.test(line)) return 'effect';
  return 'other';
}

function BattleLog({rows, defaultOpen}) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase('ru-RU');
  const visible = rows.map((line, index) => ({line,index,kind:logKind(line)}))
    .filter(({line,kind}) => (filter === 'all' || filter === kind) && line.toLocaleLowerCase('ru-RU').includes(query));
  return <details className="frontier-battle-log" open={defaultOpen || undefined}>
    <summary>Журнал боя</summary>
    <div className="frontier-battle-log-tools" aria-label="Фильтр журнала боя">
      {logFilters.map(([id,label]) => <button key={id} type="button" aria-pressed={filter === id}
        onClick={() => setFilter(id)}>{label}</button>)}
      <input type="search" value={search} onChange={event => setSearch(event.target.value)}
        aria-label="Поиск по журналу боя" placeholder="Найти в журнале"/>
    </div>
    <p role="status">Записей {visible.length} из {rows.length}</p>
    {!!visible.length && <ul aria-label="События боя">
      {visible.map(({line,index,kind}) => <li key={index} data-kind={kind}>{line}</li>)}
    </ul>}
  </details>;
}

export default function FrontierBattleReport({report, guildId, onHide}) {
  const result = report?.result;
  const participantGroups = result?.participants || [];
  const reason = result?.decision?.reason;
  const scoreEnding = scoreEndings[reason];
  const health = result?.decision?.health_percent;
  const title = battleNames[report?.kind];
  const cancelled = report?.status === 'cancelled' || result?.winner === null;
  const reward = result?.recruitment_rewards?.[guildId] || 0;
  const stage = result?.casualty_stage;
  const hasCasualties = !cancelled && participantGroups.length > 0 && (stage === 'settled' || stage === 'battle_end');
  return <Modal className="frontier-operation-modal frontier-report-modal" backdropClassName="frontier-operation-backdrop"
    show={!!report} onHide={onHide} size="lg">
    <Modal.Header closeButton>
      <Modal.Title>{title ? `${title} · ${report.sector}` : `Автобой ${report?.sector || ''}`}</Modal.Title>
    </Modal.Header>
    <Modal.Body>
      {report?.attendance && <p>
        Явка героев · Атака {report.attendance.attacker.length}, защита {report.attendance.defender.length}.
        {report.attendance.mode === 'manual'
          ? ' Ручной бой. Общий уровень войск ' + report.attendance.army_level + '.'
          : ' Автобой.'}
      </p>}
      {report?.status === 'live' && <p>Бой продолжается.</p>}
      {result ? <>
        <p className="frontier-battle-outcome"><strong>{cancelled ? 'Бой отменён.' : result.winner === 1 ? 'Победили атакующие.' :
          result.winner === 2 ? 'Победили защитники.' : 'Ничья.'}</strong>
          {!cancelled && ` Раундов ${result.rounds}.`}</p>
        {hasCasualties && <FrontierBattleCasualties key={report.id || report.at}
          participants={participantGroups} stage={stage}/>}
        {!hasCasualties && !!participantGroups.length && <>
          {!cancelled && <p className="frontier-casualty-note">В старой записи сохранились исходные составы сторон.</p>}
          <div className="frontier-battle-composition">
            {[1, 2].map(side => <section key={side} data-side={side}>
              <header><h4>{side === 1 ? 'Атакующие' : 'Защитники'}</h4>
                {Number.isFinite(health?.[side-1]) && <span>{number(health[side-1])}% ОЗ</span>}
              </header>
              {Number.isFinite(health?.[side-1]) && <progress max={100} value={health[side-1]}
                aria-label={side===1?'Остаток ОЗ атакующих':'Остаток ОЗ защитников'}/>}
              {participantGroups.filter(group => group.side === side).map(group => <div key={group.source}>
                <strong>{group.name}{group.guild_name && ` · ${group.guild_name}`}</strong>
                {!!group.players && <p>Сопровождающие игроки · {group.players}</p>}
                <ul>
                  {group.units.map(unit => <li key={unit.id}>{unit.name} × {unit.count}</li>)}
                </ul>
              </div>)}
              {!participantGroups.some(group => group.side === side) && <p>Войска отсутствуют.</p>}
            </section>)}
          </div>
        </>}
        {scoreEnding && <p className="frontier-casualty-note">{scoreEnding} Исход определён по доле оставшихся ОЗ
          {health?.length === 2 && ` — ${number(health[0])}% у атакующих и ${number(health[1])}% у защитников`}.</p>}
        {reward > 0 && <p>Эссенция найма вашей гильдии: +{number(reward / 1e6)}</p>}
        {!!result.log?.length && <BattleLog key={report.id||report.at}
          rows={result.log} defaultOpen={!participantGroups.length}/>}
      </> : report?.status !== 'live' && <p>Бой рассчитывается.</p>}
    </Modal.Body>
  </Modal>;
}
