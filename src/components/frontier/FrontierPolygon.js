import React, {useCallback, useEffect, useState} from 'react';
import {Alert, Button, Form} from 'react-bootstrap';
import api from '../../http/apiClient';
import FrontierCommand from './FrontierCommand';
import {locationName} from './FrontierOperations';
import {LandmarkCard} from './FrontierLandmarks';
import FrontierBattleReport from './FrontierBattleReport';
import FrontierMap from './FrontierMap';
import {FrontierSectorPanel} from './FrontierSectorActions';
import elements from './elements.json';

const endpoint = '/frontier-strategy/polygon';
const travelStatus = {idle:'На стоянке', march:'В походе', garrison:'Гарнизон', battle:'В бою',
  moving:'В пути', held:'Остановлен'};
const actions = {patrol:'Перейти в свободный сектор', capture:'Захватить сектор', raid:'Совершить набег на сектор', raid_base:'Напасть на поселение',
  siege:'Осадить замок', intercept:'Перехватить караван', stop:'Остановить отряд'};
const intervals = [[60,'1 минута','1 мин'],[900,'15 минут','15 мин'],[3600,'1 час','1 ч'],
  [21600,'6 часов','6 ч'],[86400,'1 сутки','1 сут']];
const date = value => new Date(value * 1000).toLocaleString('ru-RU', {timeZone:'Europe/Moscow'});
const message = error => typeof error.response?.data?.detail === 'string'
  ? error.response.data.detail : 'Запрос к полигону не завершился. Проверьте состояние и повторите.';

export default function FrontierPolygon() {
  const [data, setData] = useState(null);
  const [guildId, setGuildId] = useState('');
  const [sector, setSector] = useState('');
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [army, setArmy] = useState('');
  const [action, setAction] = useState('patrol');
  const [choosingNeutral, setChoosingNeutral] = useState(false);
  const [caravan, setCaravan] = useState('');
  const [baseGuildId, setBaseGuildId] = useState('');
  const [castleGuildId, setCastleGuildId] = useState('');
  const [castleWall, setCastleWall] = useState('2');
  const [error, setError] = useState('');
  const [neutralError, setNeutralError] = useState('');
  const [notice, setNotice] = useState('');
  const [guildError, setGuildError] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);

  const reload = useCallback(async (id, signal) => {
    const response = await api.get(endpoint, {params: {guild_id: id || 0}, signal});
    setData(response.data);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    reload(guildId, controller.signal).catch(e => {
      if (!controller.signal.aborted) setError(message(e));
    });
    return () => controller.abort();
  }, [guildId, reload]);

  const apply = async (path, values = {}, requestId = crypto.randomUUID()) => {
    const body = {polygon_id: data?.id, request_id: requestId, ...values};
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await api.post(endpoint + '/' + path, path === 'start' ? {} : body, {timeout: 85000});
      await reload(guildId);
      if (path !== 'order' && path !== 'advance') setNotice(response.data.message || '');
      return response;
    } finally {
      setBusy(false);
    }
  };
  const submit = (path, values) => apply(path, values).catch(e => setError(message(e)));
  const showReport = async id => {
    try {
      setReport((await api.get(`${endpoint}/${data.id}/battles/${id}`)).data);
    } catch (e) {
      setError(message(e));
    }
  };

  const map = data?.map;
  const neutral = map?.armies.filter(unit => unit.owner === null) || [];
  const selected = map?.sectors.find(cell => cell.id === sector);
  const landmark = map?.landmarks?.catalogue?.find(site=>site.sector_id===sector);
  const blockedSite = selected?.features?.length || selected?.battle || map?.armies.some(unit=>unit.at===sector);
  const selectedArmy = neutral.find(unit => unit.id === army);
  const nameOf = owner => map?.guilds.find(guild => guild.id === owner)?.name || 'Нейтралы';
  const submitGuildOrder = ({request_id, ...order}) => apply('order', order, request_id);
  const chooseSector = cell => {setGuildError('');setSector(cell);setCaravan('');setBaseGuildId('');setCastleGuildId('');setNeutralError('');};
  const commandNeutral = id => {
    const unit=neutral.find(row=>row.id===id);
    if(!unit)return;
    chooseSector(unit.at);
    setArmy(id);
    setAction(unit.status==='march'?'stop':'patrol');
    setChoosingNeutral(true);
  };
  const completedBattles=new Set((data?.events||[]).filter(event=>event.winner!==undefined).map(event=>event.battle));
  const latestBattle=[...(data?.events||[])].reverse().find(event=>event.battle&&event.winner!==undefined);
  const bases = map?.bases.filter(base => base.entries.includes(sector)) || [];
  const baseTarget = bases.find(base => String(base.guild_id) === baseGuildId) || (bases.length === 1 ? bases[0] : null);
  const castle = selected?.features?.find(feature => feature.kind === 'castle');
  const castleOwner = map?.guilds.find(guild => String(guild.id) === castleGuildId);
  const availableCaravans = map?.caravans.filter(c => c.status === 'moving' && c.at === sector) || [];
  const options = selected ? [
    ...(selected.owner === null ? ['patrol'] : ['capture','raid']),
    ...(bases.length ? ['raid_base'] : []),
    ...(castle?.owner != null && !castle.legacy_siege ? ['siege'] : []),
    ...(availableCaravans.length ? ['intercept'] : []),
    ...(neutral.some(unit => unit.status === 'march') ? ['stop'] : []),
  ] : [];
  const neutralAction = options.includes(action) ? action : options[0];
  const originAvailable = !!origin && map?.sectors.some(cell => cell.id === origin && cell.owner === null);
  const automaticOrigin = ['raid_base','siege'].includes(neutralAction);
  const from = originAvailable ? origin : !automaticOrigin && selected?.owner === null ? sector : '';
  const listedCaravan = availableCaravans.find(c => c.id === caravan) || (availableCaravans.length === 1 ? availableCaravans[0] : null);
  const neutralReady = !!neutralAction && (neutralAction === 'stop' ? selectedArmy?.status === 'march' :
    (army ? ['idle','garrison'].includes(selectedArmy?.status) : !!from || automaticOrigin) &&
    (neutralAction !== 'intercept' || !!listedCaravan) &&
    (neutralAction !== 'raid_base' || !!baseTarget));
  const prepareNeutral = mode => {setArmy('');setOrigin('');setAction(mode);setChoosingNeutral(true);setNeutralError('');};
  const renderSector = () => selected && <FrontierSectorPanel sector={sector}
    brief={`${elements[selected.element]?.name || selected.element} · ${nameOf(selected.owner)}`}
    onClose={() => {chooseSector('');setChoosingNeutral(false);}}>
    <div className="frontier-sector-primary">
      <Button disabled={busy} aria-expanded={choosingNeutral}
        onClick={() => setChoosingNeutral(value => !value)}>Приказать нейтралам</Button>
      {bases.length > 0 && <Button disabled={busy} onClick={() => prepareNeutral('raid_base')}>Налёт на поселение</Button>}
      {castle?.owner != null && !castle.legacy_siege && <Button disabled={busy} onClick={() => prepareNeutral('siege')}>Нейтральная осада замка</Button>}
      {selected.owner === null && <Button variant="outline-secondary" disabled={busy}
        onClick={() => {setOrigin(sector);setArmy('');setAction('patrol');setChoosingNeutral(true);}}>Выбрать источником</Button>}
    </div>
    {selected.features?.map(feature=><p key={feature.code||feature.name}>{feature.name}</p>)}
    {landmark && <LandmarkCard site={landmark} owned={false} />}
    {selected.farm && <p>{selected.farm.resource==='food'?'Ферма':'Источник эссенции'} · уровень {selected.farm.level}/3.</p>}
    {castle && <details className="frontier-polygon-instructions">
      <summary>Подготовить замок для теста</summary>
      <p>Владелец: {nameOf(castle.owner)}. Стена: {castle.wall || 0}.</p>
      <Form.Label htmlFor="polygon-castle-guild">Тестовый владелец</Form.Label>
      <Form.Select id="polygon-castle-guild" value={castleGuildId} onChange={event => setCastleGuildId(event.target.value)}>
        <option value="">Выберите гильдию</option>
        {map.guilds.map(guild => <option value={guild.id} key={guild.id}>{guild.name}</option>)}
      </Form.Select>
      <Form.Label htmlFor="polygon-castle-wall">Уровень стены</Form.Label>
      <Form.Control id="polygon-castle-wall" type="number" min="0" max="15" step="1" value={castleWall} onChange={event => setCastleWall(event.target.value)}/>
      <Button disabled={busy || castle.legacy_siege || !castleOwner || castleWall === '' || !Number.isInteger(Number(castleWall)) || Number(castleWall) < 0 || Number(castleWall) > 15}
        onClick={() => submit('castle', {sector,guild_id:castleOwner.id,wall_level:Number(castleWall)})}>Назначить владельца</Button>
      {castle.manual_siege_at && <p>Осада назначена на {date(castle.manual_siege_at)} МСК. Бойцов: {castle.manual_siege_size}.</p>}
    </details>}
    {!choosingNeutral && originAvailable && <p className="frontier-sector-hint">Исходный сектор {origin}</p>}
    {choosingNeutral && <form className="frontier-sector-march" onSubmit={event => {
      event.preventDefault();
      if (!neutralReady || busy)return;
      setNeutralError('');
      apply('neutral',{action:neutralAction,army,origin:from,target:sector,caravan:listedCaravan?.id || '',
        ...(neutralAction === 'raid_base' ? {base_guild_id:baseTarget.guild_id} : {})})
        .catch(e=>setNeutralError(message(e)));
    }}>
      <Form.Label htmlFor="polygon-neutral-army">Местный отряд</Form.Label>
      <Form.Select id="polygon-neutral-army" value={army} onChange={event => setArmy(event.target.value)}>
        <option value="">Поднять новый отряд</option>
        {neutral.map(unit => <option key={unit.id} value={unit.id}>
          {unit.name || unit.id} · {unit.at} · {travelStatus[unit.status] || unit.status}
        </option>)}
      </Form.Select>
      {!army && <p className="frontier-sector-hint">
        {from ? `Исходный сектор ${from}` : automaticOrigin ? 'Отряд выйдет из ближайшего доступного нейтрального сектора.' : 'Выберите свободную клетку и нажмите «Выбрать источником».'}
      </p>}
      <Form.Label htmlFor="polygon-neutral-action">Приказ местным войскам</Form.Label>
      <Form.Select id="polygon-neutral-action" value={neutralAction} onChange={event => setAction(event.target.value)}>
        {options.map(id => <option value={id} key={id}>{actions[id]}</option>)}
      </Form.Select>
      {neutralAction === 'raid_base' && <>
        <Form.Label htmlFor="polygon-base-target">Поселение для нападения</Form.Label>
        <Form.Select id="polygon-base-target" value={baseTarget?.guild_id || ''} onChange={event => setBaseGuildId(event.target.value)}>
          <option value="">Выберите поселение</option>
          {bases.map(base => <option value={base.guild_id} key={base.guild_id}>{nameOf(base.guild_id)}</option>)}
        </Form.Select>
        <p>Через 30 минут после предупреждения состоится бой с гарнизоном поселения и подкреплениями.</p>
      </>}
      {neutralAction === 'siege' && <p>Будет назначена осада на следующий день в 20:00 МСК. На полигоне её исход рассчитывается автобоем по отрядам. В игре осада проходит в ручном бою героев.</p>}
      {neutralAction === 'intercept' && <>
        <Form.Label htmlFor="polygon-caravan">Караван для перехвата</Form.Label>
        <Form.Select id="polygon-caravan" value={listedCaravan?.id || ''} onChange={event => setCaravan(event.target.value)}>
          <option value="">Выберите караван</option>
          {availableCaravans.map(c => <option value={c.id} key={c.id}>{c.id} · {nameOf(c.owner)} → {c.target}</option>)}
        </Form.Select>
      </>}
      {selectedArmy?.status === 'march' && neutralAction !== 'stop' &&
        <p className="frontier-sector-hint">Остановите отряд, чтобы отдать новый приказ.</p>}
      {neutralAction === 'stop' && selectedArmy?.status !== 'march' &&
        <p className="frontier-sector-hint">Выберите отряд в походе.</p>}
      {neutralError && <Alert role="alert" variant="danger">{neutralError}</Alert>}
      <Button disabled={busy || !neutralReady} type="submit">Отдать приказ</Button>
    </form>}
  </FrontierSectorPanel>;

  return <section className="frontier-command frontier-workspace frontier-admin-workspace" aria-label="Полигон Диких Земель">
    <div className="frontier-command-heading">
      <h2>Полигон Диких Земель</h2>
      <details className="frontier-polygon-instructions">
        <summary>О полигоне</summary>
        <p>Время идёт по команде. Сеанс хранится до перезапуска API или восьми часов бездействия.</p>
      </details>
    </div>
    {error && <Alert role="alert" variant="danger">{error}</Alert>}
    {notice && <Alert role="status" variant="success">{notice}</Alert>}
    {!data && !error && <p role="status">Загружаем полигон…</p>}
    {data && !data.active && <Button disabled={busy} onClick={() => submit('start')}>Открыть полигон</Button>}
    {data?.active && <>
      <div className="frontier-polygon-toolbar">
        <Form.Group controlId="polygon-side" className="frontier-polygon-perspective">
          <Form.Label>Управление</Form.Label>
          <Form.Select value={guildId} disabled={busy} onChange={event => {setNotice('');setError('');setGuildId(event.target.value);}}>
            <option value="">Обзор и нейтралы</option>
            {map.guilds.map(guild => <option key={guild.id} value={guild.id}>{guild.name}</option>)}
          </Form.Select>
        </Form.Group>
        <div className="frontier-polygon-clock">
          <p>Время полигона <strong>{date(map.clock)} МСК</strong></p>
          <div className="frontier-polygon-intervals" aria-label="Промотать время">
            {intervals.map(([seconds,label,short]) => <button key={seconds} type="button" onClick={() => submit('advance', {seconds})}
              disabled={busy} aria-label={`Промотать ${label}`}>+{short}</button>)}
          </div>
        </div>
        <details className="frontier-polygon-controls">
          <summary>Действия полигона</summary>
          <p>Следующий рейд {date(data.next_neutral)} МСК.</p>
          <div className="frontier-command-actions">
            <Button variant="outline-secondary" disabled={busy} onClick={() => reload(guildId).catch(e => setError(message(e)))}>Обновить</Button>
            {!guildId&&<Button variant="outline-secondary" disabled={busy}
              onClick={() => submit('neutral', {action:'wave'})}>Запустить рейд по правилам ИИ</Button>}
          </div>
        </details>
      </div>
      {guildId ? (data.guild?.guild_id === Number(guildId) && <FrontierCommand key={`${data.id}:${guildId}`}
        polygon={{id:data.id, data:data.guild, submit:submitGuildOrder}}/>)
      : <>
        <FrontierMap strategy={map} tactical polygon activeSector={sector} onSector={chooseSector} renderSector={renderSector}
          activeArmy={army} onArmy={commandNeutral} canOpenArmy={unit=>unit.owner===null}
          armyAction="Приказать нейтралам" unitNames={data.unit_names} battle={latestBattle} onReport={showReport}/>
        <div className="frontier-command-card">
          <h3>Тестовая гильдия</h3>
          <p>Укажите свободный сектор на карте. Гильдия получит поселение, бойцов ближайшей фракции и запасы.</p>
          {guildError && <Alert role="alert" variant="danger">{guildError}</Alert>}
          {blockedSite && <p>Для поселения выберите сектор без особого объекта, боя и отряда.</p>}
          <div className="frontier-command-fields">
            <Form.Group controlId="polygon-guild-name">
              <Form.Label>Название гильдии</Form.Label>
              <Form.Control maxLength={60} value={name} onChange={e => setName(e.target.value)}/>
            </Form.Group>
            <Form.Group controlId="polygon-sector">
              <Form.Label>Выбранный сектор</Form.Label>
              <Form.Control readOnly value={sector} placeholder="Выберите на карте"/>
            </Form.Group>
            <Button disabled={busy || !selected || selected.owner !== null || !!blockedSite || !name.trim()}
              onClick={async () => {
                setGuildError('');
                try {await apply('guild', {name, sector});setName('');}
                catch(e){setGuildError(message(e));}
              }}>Создать гильдию</Button>
          </div>
          {selected && <p>{selected.id} · {elements[selected.element]?.name || selected.element} · {nameOf(selected.owner)}</p>}
        </div>
        <div className="frontier-command-card">
          <h3>Донесения полигона</h3>
          {data.events.length ? <ul>{[...data.events].reverse().filter(event=>!completedBattles.has(event.battle)||event.winner!==undefined||event.recruitment_essence>0).map(event => <li key={event.id}>
            {date(event.at)} · {event.title} {event.sector || locationName(event.target) || ''}
            {event.winner!==undefined&&` · ${event.winner===1?'Победили атакующие':event.winner===2?'Победили защитники':'Ничья'}`}
            {event.controller!==undefined&&` · Владелец ${nameOf(event.controller)}`}
            {event.battle && !event.recruitment_essence && <> <Button variant="link" onClick={() => showReport(event.battle)}>Отчёт о бое</Button></>}
          </li>)}</ul> : <p>Событий пока нет.</p>}
        </div>
      </>}
    </>}
    <FrontierBattleReport report={report} onHide={() => setReport(null)}/>
  </section>;
}
