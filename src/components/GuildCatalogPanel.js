import { useEffect, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Row from 'react-bootstrap/Row';
import { GetGuildCatalog } from '../http/GetData';
import { SERVER_APP_API_URL } from '../utils/constants';
import './GuildCatalogPanel.css';

function GuildArtwork({ guild }) {
  const [failed, setFailed] = useState(false);
  if (!guild.artwork_url || failed) {
    return <div className="guild-catalog-art guild-catalog-placeholder" aria-hidden="true">🛡</div>;
  }
  return (
    <img
      className="guild-catalog-art"
      src={SERVER_APP_API_URL + guild.artwork_url}
      alt={`Герб гильдии «${guild.name}»`}
      loading="lazy"
      decoding="async"
      width="1040"
      height="640"
      onError={() => setFailed(true)}
    />
  );
}

export default function GuildCatalogPanel() {
  const [guilds, setGuilds] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    GetGuildCatalog(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setGuilds(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, []);

  if (error) return <Alert variant="warning">Список гильдий временно недоступен.</Alert>;
  if (!guilds) return <p role="status" className="fantasy-text-muted mb-0">Загружаем гильдии…</p>;
  if (guilds.length === 0) return <p className="fantasy-text-muted mb-0">Гильдий пока нет.</p>;

  return (
    <Row as="ul" xs={1} sm={2} lg={3} className="g-3 p-0 mb-0 list-unstyled">
      {guilds.map((guild) => (
        <Col as="li" key={guild.id}>
          <Card className="fantasy-card h-100 overflow-hidden">
            <GuildArtwork key={guild.artwork_url} guild={guild} />
            <Card.Body>
              <Card.Title as="h3" className="h5 fantasy-text-dark guild-catalog-name">{guild.name}</Card.Title>
              <p className="fantasy-text-muted small mb-2">
                {guild.members}{guild.members_limit ? ` / ${guild.members_limit}` : ''} участников
                {' · Влияние '}{guild.influence}
              </p>
              <p className="fantasy-text-dark mb-0 guild-catalog-description">
                {guild.description || 'Описание пока не добавлено.'}
              </p>
            </Card.Body>
          </Card>
        </Col>
      ))}
    </Row>
  );
}
