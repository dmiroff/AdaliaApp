import React from 'react';
import {Modal} from 'react-bootstrap';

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

export default function FrontierBattleReport({report, guildId, onHide}) {
  const result = report?.result;
  const participantGroups = result?.participants || [];
  const reason = result?.decision?.reason;
  const scoreEnding = scoreEndings[reason];
  const health = result?.decision?.health_percent;
  const title = battleNames[report?.kind];
  const cancelled = report?.status === 'cancelled' || result?.winner === null;
  const reward = result?.recruitment_rewards?.[guildId] || 0;
  return <Modal className="frontier-operation-modal" backdropClassName="frontier-operation-backdrop"
    show={!!report} onHide={onHide} size="lg">
    <Modal.Header closeButton>
      <Modal.Title>{title ? `${title} · ${report.sector}` : `Автобой ${report?.sector || ''}`}</Modal.Title>
    </Modal.Header>
    <Modal.Body>
      {result ? <>
        <p><strong>{cancelled ? 'Бой отменён.' : result.winner === 1 ? 'Победили атакующие.' :
          result.winner === 2 ? 'Победили защитники.' : 'Ничья.'}</strong>
          {!cancelled && ` Раундов ${result.rounds}.`}</p>
        {scoreEnding && <p>{scoreEnding} Исход определён по доле оставшихся ОЗ
          {health?.length === 2 && ` — ${number(health[0])}% у атакующих и ${number(health[1])}% у защитников`}.</p>}
        {reward > 0 && <p>Эссенция найма вашей гильдии: +{number(reward / 1e6)}</p>}
        {!!participantGroups.length && <div className="frontier-battle-composition">
          {[1, 2].map(side => <section key={side}>
            <h4>{side === 1 ? 'Атакующие' : 'Защитники'}</h4>
            {participantGroups.filter(group => group.side === side).map(group => <div key={group.source}>
              <strong>{group.name}{group.guild_name && ` · ${group.guild_name}`}</strong>
              {!!group.players && <p>Сопровождающие игроки · {group.players}</p>}
              <ul>
                {group.units.map(unit => <li key={unit.id}>{unit.name} × {unit.count}</li>)}
              </ul>
            </div>)}
            {!participantGroups.some(group => group.side === side) && <p>Войска отсутствуют.</p>}
          </section>)}
        </div>}
        {!!result.log?.length && <details open={!participantGroups.length || undefined}>
          <summary>Журнал боя</summary>
          <pre className="frontier-fight-log">{result.log.join('\n')}</pre>
        </details>}
      </> : <p>Бой рассчитывается.</p>}
    </Modal.Body>
  </Modal>;
}
