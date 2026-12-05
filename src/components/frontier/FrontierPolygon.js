import React, {useCallback, useEffect, useState} from 'react';
import {Alert, Button, Form, Modal} from 'react-bootstrap';
import api from '../../http/apiClient';
import FrontierCommand from './FrontierCommand';
import FrontierMap from './FrontierMap';
import {FrontierSectorPanel} from './FrontierSectorActions';
import elements from './elements.json';

const endpoint = '/frontier-strategy/polygon';
const travelStatus = {idle:'На стоянке', march:'В походе', garrison:'Гарнизон', battle:'В бою',
  moving:'В пути', held:'Остановлен'};
const actions = {patrol:'Перейти в свободный сектор', capture:'Захватить сектор', raid:'Совершить набег',
  siege:'Осадить замок', intercept:'Перехватить караван', stop:'Остановить отряд'};
const intervals = [[60,'1 минута'],[900,'15 минут'],[3600,'1 час'],[21600,'6 часов'],[86400,'1 сутки']];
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
  const [error, setError] = useState('');
  const [neutralError, setNeutralError] = useState('');
  const [notice, setNotice] = useState('');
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
      if (path !== 'order') setNotice(response.data.message || '');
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
  const selectedArmy = neutral.find(unit => unit.id === army);
  const nameOf = owner => map?.guilds.find(guild => guild.id === owner)?.name || 'Нейтралы';
  const submitGuildOrder = ({request_id, ...order}) => apply('order', order, request_id);
  const chooseSector = cell => {setSector(cell);setCaravan('');setNeutralError('');};
  const availableCaravans = map?.caravans.filter(c => c.status === 'moving' && c.at === sector) || [];
  const options = selected ? [
    ...(selected.owner === null ? ['patrol'] : ['capture','raid']),
    ...(selected.features?.some(f => f.kind === 'castle') ? ['siege'] : []),
    ...(availableCaravans.length ? ['intercept'] : []),
    ...(neutral.some(unit => unit.status === 'march') ? ['stop'] : []),
  ] : [];
  const neutralAction = options.includes(action) ? action : options[0];
  const originAvailable = !!origin && map?.sectors.some(cell => cell.id === origin && cell.owner === null);
  const from = originAvailable ? origin : selected?.owner === null ? sector : '';
  const listedCaravan = availableCaravans.find(c => c.id === caravan) || (availableCaravans.length === 1 ? availableCaravans[0] : null);
  const neutralReady = neutralAction === 'stop' ? selectedArmy?.status === 'march' :
    (army ? ['idle','garrison'].includes(selectedArmy?.status) : !!from) &&
    (neutralAction !== 'intercept' || !!listedCaravan);
  const renderSector = () => selected && <FrontierSectorPanel sector={sector}
    brief={`${elements[selected.element]?.name || selected.element} · ${nameOf(selected.owner)}`}
    onClose={() => {chooseSector('');setChoosingNeutral(false);}}>
    <div className="frontier-sector-primary">
      <Button disabled={busy} aria-expanded={choosingNeutral}
        onClick={() => setChoosingNeutral(value => !value)}>Приказать нейтралам</Button>
      {selected.owner === null && <Button variant="outline-secondary" disabled={busy}
        onClick={() => {setOrigin(sector);setArmy('');setAction('patrol');setChoosingNeutral(true);}}>Выбрать источником</Button>}
    </div>
    {!choosingNeutral && originAvailable && <p className="frontier-sector-hint">Исходный сектор {origin}</p>}
    {choosingNeutral && <form className="frontier-sector-march" onSubmit={event => {
      event.preventDefault();
      if (!neutralReady || busy)return;
      setNeutralError('');
      apply('neutral',{action:neutralAction,army,origin:from,target:sector,caravan:listedCaravan?.id || ''})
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
        {from ? `Исходный сектор ${from}` : 'Выберите свободную клетку и нажмите «Выбрать источником».'}
      </p>}
      <Form.Label htmlFor="polygon-neutral-action">Приказ местным войскам</Form.Label>
      <Form.Select id="polygon-neutral-action" value={neutralAction} onChange={event => setAction(event.target.value)}>
        {options.map(id => <option value={id} key={id}>{actions[id]}</option>)}
      </Form.Select>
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

  return <section className="frontier-command fantasy-paper" aria-label="Полигон Диких Земель">
    <h2>Полигон Диких Земель</h2>
    <p>Тестовые гильдии и отряды живут в отдельной копии карты. Время идёт по команде. Сеанс хранится до перезапуска API или восьми часов бездействия.</p>
    {error && <Alert role="alert" variant="danger">{error}</Alert>}
    {notice && <Alert role="status" variant="success">{notice}</Alert>}
    {!data && !error && <p role="status">Загружаем полигон…</p>}
    {data && !data.active && <Button disabled={busy} onClick={() => submit('start')}>Открыть полигон</Button>}
    {data?.active && <>
      <div className="frontier-command-card">
        <p><strong>Время полигона</strong> {date(map.clock)} МСК. Следующий рейд нейтралов {date(data.next_neutral)} МСК.</p>
        <div className="frontier-command-actions" aria-label="Промотать время">
          {intervals.map(([seconds, label]) => <Button key={seconds} onClick={() => submit('advance', {seconds})}
            disabled={busy} aria-label={`Промотать ${label}`}>+ {label}</Button>)}
          <Button variant="outline-secondary" disabled={busy} onClick={() => reload(guildId).catch(e => setError(message(e)))}>Обновить</Button>
        </div>
      </div>
      <div className="frontier-command-fields">
        <Form.Group controlId="polygon-side">
          <Form.Label>Управление</Form.Label>
          <Form.Select value={guildId} disabled={busy} onChange={event => setGuildId(event.target.value)}>
            <option value="">Обзор и нейтралы</option>
            {map.guilds.map(guild => <option key={guild.id} value={guild.id}>{guild.name}</option>)}
          </Form.Select>
        </Form.Group>
      </div>
      {guildId ? (data.guild?.guild_id === Number(guildId) && <FrontierCommand key={`${data.id}:${guildId}`}
        polygon={{id:data.id, data:data.guild, submit:submitGuildOrder}}/>)
      : <>
        <FrontierMap strategy={map} polygon activeSector={sector} onSector={chooseSector} renderSector={renderSector}/>
        <div className="frontier-command-card">
          <h3>Тестовая гильдия</h3>
          <p>Укажите свободный сектор на карте. Гильдия получит поселение, бойцов ближайшей фракции и запасы.</p>
          <div className="frontier-command-fields">
            <Form.Group controlId="polygon-guild-name">
              <Form.Label>Название гильдии</Form.Label>
              <Form.Control maxLength={60} value={name} onChange={e => setName(e.target.value)}/>
            </Form.Group>
            <Form.Group controlId="polygon-sector">
              <Form.Label>Выбранный сектор</Form.Label>
              <Form.Control readOnly value={sector} placeholder="Выберите на карте"/>
            </Form.Group>
            <Button disabled={busy || !selected || selected.owner !== null || !name.trim()}
              onClick={async () => {if (await submit('guild', {name, sector})) setName('');}}>Создать гильдию</Button>
          </div>
          {selected && <p>{selected.id} · {elements[selected.element]?.name || selected.element} · {nameOf(selected.owner)}</p>}
        </div>
        <div className="frontier-command-card">
          <h3>Нейтральные отряды</h3>
          <Button variant="outline-secondary" disabled={busy}
            onClick={() => submit('neutral', {action:'wave'})}>Запустить рейд по правилам ИИ</Button>
          {neutral.map(unit => {
            const order = map.orders.find(row => row.army === unit.id);
            return <div key={unit.id} className="frontier-command-card">
              <strong>{unit.name || unit.id} · {elements[unit.element]?.name || 'Дикие Земли'}</strong>
              <p>{unit.at} · {travelStatus[unit.status] || unit.status}
                {order && <> · {order.path.slice(order.step).join(' → ')} · Переход {date(order.next)}</>}</p>
              <p>{Object.entries(unit.units).map(([id,count]) => `${data.unit_names[id] || id} ×${count}`).join(', ')}</p>
            </div>;
          })}
        </div>
        <div className="frontier-command-card">
          <h3>Караваны в пути</h3>
          {map.caravans.length ? map.caravans.map(c =>
            <p key={c.id}>{c.id} · {nameOf(c.owner)} · {c.at} → {c.target} · {travelStatus[c.status]}</p>)
            : <p>Караванов нет.</p>}
        </div>
        <div className="frontier-command-card">
          <h3>Донесения полигона</h3>
          {data.events.length ? <ul>{[...data.events].reverse().map(event => <li key={event.id}>
            {date(event.at)} · {event.title} {event.sector || event.target || ''}
            {event.battle && <> <Button variant="link" onClick={() => showReport(event.battle)}>Отчёт о бое</Button></>}
          </li>)}</ul> : <p>Событий пока нет.</p>}
        </div>
      </>}
    </>}
    <Modal show={!!report} onHide={() => setReport(null)} size="lg">
      <Modal.Header closeButton><Modal.Title>Автобой {report?.sector}</Modal.Title></Modal.Header>
      <Modal.Body>{report?.result ? <>
        <p>{report.result.winner ? `Победила сторона ${report.result.winner}.` : 'Ничья.'} Раундов {report.result.rounds}.</p>
        {report.result.log?.map((row, i) => <p key={i}>{row}</p>)}
      </> : <p>Бой ещё рассчитывается.</p>}</Modal.Body>
    </Modal>
  </section>;
}
