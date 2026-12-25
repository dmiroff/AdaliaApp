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
  const enabled = mirror || user.FrontierAvailable;
  const admin = mirror && user.FrontierAdmin;
  const tabs = [
    ['westlands','Дикие Земли'],
    ['world','Карта мира'],
    ...(admin ? [['polygon','Полигон админа']] : []),
  ];
  const region = tabs.find(([id]) => id === params.get('view'))?.[0] || 'westlands';
  const workspace = enabled && region!=='world';
  const RegionButton = workspace ? 'button' : Button;
  return (
    <Container className={`map-page mt-3${workspace?' frontier-page':''}`}>
      <Row className="d-flex justify-content-center align-items-center mb-4">
        <Col xs={12} md={12} lg={12}>
          {!workspace&&<h1 className="fantasy-text-gold text-center mb-4">🗺️ Карта Мира</h1>}
          <nav aria-label="Разделы карты" className={workspace?'frontier-region-tabs':'d-flex gap-2 mb-3 flex-wrap'}>
            {tabs.map(([id,title]) =>
              <RegionButton type="button" key={id} aria-pressed={region===id} onClick={() => setParams({view:id})}>{title}</RegionButton>)}
          </nav>
          {region==='westlands' && (enabled ? <FrontierCommand enabled={enabled}/> : <FrontierMap/>)}
          {region==='world' && <InteractiveMap place={params.get('place')} label={params.get('label')}/>}
          {region==='polygon' && <FrontierPolygon/>}
        </Col>
      </Row>
    </Container>
  );
});

export default Map;
