// src/pages/Map.js
import React, {useContext} from 'react';
import {Button} from 'react-bootstrap';
import {observer} from 'mobx-react-lite';
import {useSearchParams} from 'react-router-dom';
import FrontierMap from '../components/frontier/FrontierMap';
import FrontierCommand from '../components/frontier/FrontierCommand';
import FrontierPolygon from '../components/frontier/FrontierPolygon';
import {isFrontierObservationHost} from '../components/frontier/observation';
import {Context} from '../index';
import Container from "react-bootstrap/esm/Container";
import Row from "react-bootstrap/Row";
import Col from "react-bootstrap/Col";
import InteractiveMap from "../components/InteractiveMap";

const Map = observer(() => {
  const {user} = useContext(Context);
  const [params, setParams] = useSearchParams();
  const mirror = isFrontierObservationHost();
  const admin = mirror && user.FrontierAdmin;
  const tabs = [
    ['westlands','Дикие Земли · секторы'],
    ['world','Карта мира'],
    ...(mirror ? [['orders','Приказы гильдии']] : []),
    ...(admin ? [['polygon','Полигон админа']] : []),
  ];
  const region = tabs.find(([id]) => id === params.get('view'))?.[0] || 'westlands';
  return (
    <Container className="map-page mt-3">
      <Row className="d-flex justify-content-center align-items-center mb-4">
        <Col xs={12} md={12} lg={12}>
          <h1 className="fantasy-text-gold text-center mb-4">🗺️ Карта Мира</h1>
          <div className="d-flex gap-2 mb-3 flex-wrap">{tabs.map(([id,title]) =>
            <Button key={id} aria-pressed={region===id} onClick={() => setParams({view:id})}>{title}</Button>)}</div>
          {region==='westlands' && <FrontierMap/>}
          {region==='world' && <InteractiveMap/>}
          {region==='orders' && <FrontierCommand/>}
          {region==='polygon' && <FrontierPolygon/>}
        </Col>
      </Row>
    </Container>
  );
});

export default Map;
