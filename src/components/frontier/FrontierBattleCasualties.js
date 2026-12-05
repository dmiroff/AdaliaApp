import React, {useState} from 'react';

const sides = [[1, 'Атакующие'], [2, 'Защитники']];
const stats = ['count', 'dead', 'wounded', 'ready', 'kills'];
const losses = unit => unit.dead + unit.wounded;
const byLosses = (a, b) => losses(b) - losses(a) || a.name.localeCompare(b.name, 'ru');
const number = value => value.toLocaleString('ru-RU');

function sideTotals(groups) {
  const totals = {count: 0, dead: 0, wounded: 0, ready: 0, kills: 0};
  const types = new Map();
  for (const {units} of groups) {
    for (const unit of units) {
      for (const key of stats) totals[key] += unit[key] ?? 0;
      const type = types.get(unit.id) || {id: unit.id, name: unit.name, dead: 0, wounded: 0};
      type.dead += unit.dead;
      type.wounded += unit.wounded;
      types.set(unit.id, type);
    }
  }
  const sorted = [...types.values()].sort(byLosses);
  const mostLost = sorted.length ? losses(sorted[0]) : 0;
  return {totals, hardestHit: mostLost ? sorted.filter(unit => losses(unit) === mostLost) : []};
}

export default function FrontierBattleCasualties({participants, stage}) {
  const [side, setSide] = useState(participants.some(group => group.side === 1) ? 1 : 2);
  const [onlyLosses, setOnlyLosses] = useState(false);
  const settled = stage === 'settled';
  const hasKills = settled && participants.every(group => group.units.every(unit => Number.isInteger(unit.kills)));
  const columns = [
    ['count', 'На старте'], ['dead', settled ? 'Погибли' : 'Выбиты'], ['wounded', 'Ранены'], ['ready', 'В строю'],
    ...(hasKills ? [['kills', 'Убили']] : []),
  ];
  const groups = participants.filter(group => group.side === side).map(group => ({
    ...group, units: group.units.filter(unit => !onlyLosses || losses(unit) > 0).sort(byLosses),
  })).filter(group => group.units.length > 0);

  return <>
    <div className="frontier-battle-composition frontier-casualty-sides">
      {sides.map(([id, label]) => {
        const {totals, hardestHit} = sideTotals(participants.filter(group => group.side === id));
        return <section key={id} data-side={id} aria-label={`Сводка. ${label}`}>
          <h4>{label}</h4>
          <dl className="frontier-casualty-totals">
            {columns.map(([key, title]) => <div key={key} data-stat={key}>
              <dt>{title}</dt><dd>{number(totals[key])}</dd>
            </div>)}
          </dl>
          {!!hardestHit.length && <div className="frontier-hardest-hit">
            <strong>Больше всего выбыло</strong>
            <ul>{hardestHit.map(unit => <li key={unit.id}>
              {unit.name} · {number(losses(unit))}
              <small>{[
                unit.dead > 0 && `${number(unit.dead)} ${settled ? 'погибло' : 'выбито'}`,
                unit.wounded > 0 && `${number(unit.wounded)} ранено`,
              ].filter(Boolean).join(' · ')}</small>
            </li>)}</ul>
          </div>}
        </section>;
      })}
    </div>
    {!settled && <p className="frontier-casualty-note">В архиве сохранились потери на момент окончания боя, до помощи лекарей.</p>}
    <div className="frontier-casualty-toolbar">
      <h4>По отрядам</h4>
      <div role="group" aria-label="Сторона боя">
        {sides.map(([id, label]) => <button key={id} type="button" aria-pressed={side === id}
          onClick={() => setSide(id)}>{label}</button>)}
      </div>
      <label><input type="checkbox" checked={onlyLosses} onChange={event => setOnlyLosses(event.target.checked)}/> Только с потерями</label>
    </div>
    {groups.length ? <table className="frontier-casualty-table" data-kills={hasKills} role="table"
      aria-label={`Итоги по бойцам. ${sides.find(([id]) => id === side)[1]}`}>
      <thead><tr><th scope="col">Бойцы</th>
        {columns.map(([key, title]) => <th key={key} scope="col" data-stat={key}>{title}</th>)}
      </tr></thead>
      {groups.map(group => <tbody key={group.source}>
        <tr className="frontier-casualty-army" role="row"><th scope="rowgroup" colSpan={columns.length + 1}>
          {group.name}{group.guild_name && ` · ${group.guild_name}`}
          {!!group.players && <small>Сопровождающие игроки · {group.players}</small>}
        </th></tr>
        {group.units.map(unit => <tr key={unit.id} className="frontier-casualty-unit" role="row">
          <th scope="row">{unit.name}
            {unit.ready === 0 && <small>{settled && unit.dead === unit.count ? 'Все погибли' : 'Все выбыли'}</small>}
            {unit.rescued > 0 && <small>Из раненых спасено лекарями · {number(unit.rescued)}</small>}
          </th>
          {columns.map(([key, title]) => <td key={key} data-stat={key}>
            <span className="frontier-casualty-mobile-label" aria-hidden="true">{title}</span>{number(unit[key])}
          </td>)}
        </tr>)}
      </tbody>)}
    </table> : <p>{onlyLosses ? 'У этой стороны нет потерь.' : 'У этой стороны не было бойцов.'}</p>}
  </>;
}
