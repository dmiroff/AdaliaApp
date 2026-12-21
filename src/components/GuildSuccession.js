import React, {useCallback, useEffect, useState} from 'react';
import {Alert, Button, Card, Form, ListGroup, Spinner} from 'react-bootstrap';
import api from '../http/apiClient';

export default function GuildSuccession({onChanged}) {
  const [data, setData] = useState(null);
  const [deputy, setDeputy] = useState('');
  const [vote, setVote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await api.get('/frontier-economy/guild-succession');
      setData(response.data);
      setError('');
    } catch (e) {
      setError(e.response?.data?.detail || 'Не удалось загрузить руководство гильдии.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function submit(action, candidate) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await api.post('/frontier-economy/guild-succession', {action, candidate});
      setMessage(response.data.message);
      await load();
      if (onChanged) await onChanged();
    } catch (e) {
      setError(e.response?.data?.detail || 'Не удалось выполнить действие.');
    } finally {
      setBusy(false);
    }
  }

  return <Card className="fantasy-card">
    <Card.Body>
      <h3>Руководство гильдии</h3>
      {error && <Alert variant="warning">{error}</Alert>}
      {message && <Alert variant="success">{message}</Alert>}
      {!data && !error && <Spinner animation="border" size="sm" role="status"/>}
      {data && <>
        <p>Глава: <strong>{data.leader_name}</strong><br/>
          Заместитель: <strong>{data.deputy_name || 'Не назначен'}</strong></p>
        {data.warned && <Alert variant="warning">
          {data.reason === 'ban' ? 'Глава заблокирован' : 'Глава отсутствует'} {data.elapsed_days} дн.<br/>
          Передача управления с {new Date(data.transfer_date).toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'})} МСК.
          {data.dissolution_date && !data.deputy_active && !Object.keys(data.votes).length && <><br/>
            При отсутствии голосов гильдия будет распущена {new Date(data.dissolution_date).toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'})} МСК.
          </>}
        </Alert>}
        {data.can_appoint && <Form onSubmit={e => {e.preventDefault(); submit('appoint', deputy);}}>
          <Form.Group className="mb-3">
            <Form.Label htmlFor="guild-deputy">Назначить заместителя</Form.Label>
            <Form.Select id="guild-deputy" value={deputy} onChange={e => setDeputy(e.target.value)} disabled={busy}>
              <option value="">Выберите офицера</option>
              {Object.entries(data.officers).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Form.Select>
          </Form.Group>
          <div className="d-flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !deputy || data.deputy === deputy}>Назначить</Button>
            {data.deputy_name && <Button variant="outline-secondary" disabled={busy} onClick={() => submit('remove', null)}>Снять заместителя</Button>}
          </div>
        </Form>}
        {data.voting_open && <section className="mt-4">
          <h4>Выбор нового главы</h4>
          <p>Для передачи управления требуется больше половины голосов активных офицеров.</p>
          <ListGroup className="mb-3">
            {Object.entries(data.eligible).map(([id, name]) => <ListGroup.Item key={id} className="d-flex justify-content-between align-items-center gap-2">
              <span>{name}</span><span>{Object.values(data.votes).filter(candidate => candidate === id).length} голосов</span>
            </ListGroup.Item>)}
          </ListGroup>
          {!Object.keys(data.eligible).length && <p>Нет активных офицеров для голосования.</p>}
          {data.can_vote && <Form onSubmit={e => {e.preventDefault(); submit('vote', vote);}}>
            <Form.Group className="mb-3">
              <Form.Label htmlFor="guild-officer-vote">Ваш кандидат</Form.Label>
              <Form.Select id="guild-officer-vote" value={vote} onChange={e => setVote(e.target.value)} disabled={busy}>
                <option value="">Выберите офицера</option>
                {Object.entries(data.eligible).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </Form.Select>
            </Form.Group>
            <Button type="submit" disabled={busy || !vote}>Проголосовать</Button>
          </Form>}
        </section>}
      </>}
    </Card.Body>
  </Card>;
}
