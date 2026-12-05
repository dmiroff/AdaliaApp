import React, {useCallback, useEffect, useState} from 'react';
import {Alert, Button, Form, Modal} from 'react-bootstrap';
import api from '../../http/apiClient';
import FrontierCommand from './FrontierCommand';
import FrontierMap from './FrontierMap';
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
  const [caravan, setCaravan] = useState('');
  const [error, setError] = useState('');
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
        <FrontierMap strategy={map} polygon activeSector={sector} onSector={setSector}/>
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
              <Form.Control maxLength={8} value={sector} onChange={e => setSector(e.target.value.toUpperCase())}/>
            </Form.Group>
            <Button disabled={busy || !selected || selected.owner !== null || !name.trim()}
              onClick={async () => {if (await submit('guild', {name, sector})) setName('');}}>Создать гильдию</Button>
          </div>
          {selected && <p>{selected.id} · {elements[selected.element]?.name || selected.element} · {nameOf(selected.owner)}</p>}
        </div>
        <div className="frontier-command-card">
          <h3>Нейтральные отряды</h3>
          <div className="frontier-command-fields">
            <Form.Group controlId="polygon-neutral-army">
              <Form.Label>Местный отряд</Form.Label>
              <Form.Select value={army} onChange={e => setArmy(e.target.value)}>
                <option value="">Поднять новый отряд</option>
                {neutral.map(unit => <option key={unit.id} value={unit.id}>{unit.at} · {unit.name || unit.id}</option>)}
              </Form.Select>
            </Form.Group>
            {!army && <Form.Group controlId="polygon-neutral-origin">
              <Form.Label>Исходный сектор</Form.Label>
              <Form.Control maxLength={8} value={origin} onChange={e => setOrigin(e.target.value.toUpperCase())}/>
              <Button variant="outline-secondary" disabled={!selected} onClick={() => setOrigin(sector)}>Взять с карты</Button>
            </Form.Group>}
            <Form.Group controlId="polygon-neutral-action">
              <Form.Label>Приказ местным войскам</Form.Label>
              <Form.Select value={action} onChange={e => setAction(e.target.value)}>
                {Object.entries(actions).map(([id, title]) => <option value={id} key={id}>{title}</option>)}
              </Form.Select>
            </Form.Group>
            {action === 'intercept' && <Form.Group controlId="polygon-caravan">
              <Form.Label>Караван для перехвата</Form.Label>
              <Form.Select value={caravan} onChange={e => setCaravan(e.target.value)}>
                <option value="">Выберите караван</option>
                {map.caravans.filter(c => c.status === 'moving' && !c.at.startsWith('base:')).map(c =>
                  <option value={c.id} key={c.id}>{c.id} · {nameOf(c.owner)} · {c.at} → {c.target}</option>)}
              </Form.Select>
            </Form.Group>}
            <Button disabled={busy || (action === 'stop' ? selectedArmy?.status !== 'march' :
              (army ? !selectedArmy || selectedArmy.status === 'march' : !origin)
              || (action === 'intercept' ? !caravan : !selected))}
              onClick={() => submit('neutral', {action, army, origin, target:sector, caravan})}>Отдать приказ</Button>
            <Button variant="outline-secondary" disabled={busy} onClick={() => submit('neutral', {action:'wave'})}>Запустить рейд по правилам ИИ</Button>
          </div>
          {action !== 'stop' && action !== 'intercept' && <p>Цель приказа {sector || 'выберите на карте'}.</p>}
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
