import React, {useCallback,useEffect,useId,useRef,useState} from 'react';
import {Alert,Button,Modal,Spinner} from 'react-bootstrap';
import api from '../../http/apiClient';
import {nearestBoundary,sectorAt} from './geometry';
import {WESTERN_ROAD_PATH} from './westernRoad';
import ELEMENTS from './elements.json';
import GuildColourPicker from './GuildColourPicker';
import {isFrontierObservationHost} from './observation';
import './FrontierMap.css';

const HOME={x:210,y:0,w:1460,h:1341};
const NEUTRAL='#808080';
const mapStatus = {idle:'На стоянке', march:'В походе', garrison:'Гарнизон', battle:'В бою',
  moving:'В пути', held:'Остановлен', isolated:'Отрезан', convoy:'Сопровождает караван'};
export const ownerColour=(owner,strategy)=>owner===null||owner===undefined?NEUTRAL:strategy?.guild_colours?.[owner]||strategy?.guilds?.find(g=>g.id===owner)?.colour||(owner===strategy?.guild_id?strategy.guild_colour:null)||`hsl(${(Number(owner)*137.508+20)%360} 65% 48%)`;
export default function FrontierMap({strategy:suppliedStrategy,onSector=null,onStrategyChange=null,
  activeSector='',polygon=false,onPolygonColour=null,renderSector=null,onArmy=null,activeArmy=''}) {
  const sectorPickerId=useId();
  const [loadedStrategy,setLoadedStrategy]=useState(null);
  const strategy=suppliedStrategy===undefined?loadedStrategy:suppliedStrategy;
  const refreshStrategy=useCallback(async()=>{
    const {data}=await api.get('/frontier-strategy/state');
    if(data.available){setLoadedStrategy(data);onStrategyChange?.(data);}
  },[onStrategyChange]);
  useEffect(()=>{if(!polygon&&suppliedStrategy===undefined&&isFrontierObservationHost())refreshStrategy().catch(()=>{});},[polygon,suppliedStrategy,refreshStrategy]);
  const [grid,setGrid]=useState(null),[state,setState]=useState(null),[error,setError]=useState('');
  const [selected,setSelected]=useState(null),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const [view,setView]=useState(HOME),[labels,setLabels]=useState(false);
  const svg=useRef(null),pointers=useRef(new Map()),gesture=useRef(null),viewRef=useRef(HOME);
  const canSelect=!!onSector&&!state?.can_place;
  const panelOpen=Boolean(canSelect&&activeSector&&renderSector);
  const updateView=useCallback(v=>{viewRef.current=v;setView(v);},[]);
  useEffect(()=>{
    const canvas=svg.current;
    if(panelOpen&&window.matchMedia?.('(max-width: 767.98px)').matches
      &&canvas?.getBoundingClientRect().top>window.innerHeight/4){
      canvas.scrollIntoView({block:'start'});
    }
  },[panelOpen]);
  useEffect(()=>{
    let live=true;
    fetch(`${process.env.PUBLIC_URL || ''}/maps/westlands-grid.json`).then(r=>{if(!r.ok)throw new Error('Не удалось загрузить сетку карты.');return r.json();})
      .then(data=>{if(live)setGrid(data);}).catch(e=>{if(live)setError(e.message);});
    if (!polygon) api.get('/frontier-map/state').then(r=>{if(live)setState(r.data);})
      .catch(e=>{
        if(!live)return;
        if(e.response?.status===404){
          setState({can_place:false,position:null,reason:'Выбор места поселения пока недоступен. Карту можно просматривать.'});
          return;
        }
        setError(e.response?.data?.detail || 'Не удалось загрузить данные поселения.');
      });
    return ()=>{live=false;};
  },[polygon]);
  const point=useCallback((x,y)=>{
    const p=svg.current.createSVGPoint();p.x=x;p.y=y;
    const q=p.matrixTransform(svg.current.getScreenCTM().inverse());return {x:q.x,y:q.y};
  },[]);
  const zoom=useCallback((factor,center)=>{
    const old=viewRef.current, w=Math.max(220,Math.min(2560,old.w*factor)),ratio=w/old.w;
    const c=center || {x:old.x+old.w/2,y:old.y+old.h/2};
    updateView({x:c.x+(old.x-c.x)*ratio,y:c.y+(old.y-c.y)*ratio,w,h:old.h*ratio});
  },[updateView]);
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const wheel=e=>{
      e.preventDefault();
      if(gesture.current)gesture.current.moved=true;
      zoom(e.deltaY>0?1.15:.87,point(e.clientX,e.clientY));
    };
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>el.removeEventListener('wheel',wheel);
  },[grid,point,zoom]);
  const start=e=>{
    if(e.button && e.button!==0)return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const values=[...pointers.current.values()];
    gesture.current={view:{...viewRef.current},start:{x:e.clientX,y:e.clientY},moved:values.length>1,
      army:e.target.closest('[data-frontier-army]')?.getAttribute('data-frontier-army'),
      span:values.length===2 ? Math.hypot(values[0].x-values[1].x,values[0].y-values[1].y):null,
      center:values.length===2 ? point((values[0].x+values[1].x)/2,(values[0].y+values[1].y)/2):null};
  };
  const move=e=>{
    if(!pointers.current.has(e.pointerId)||!gesture.current)return;
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const values=[...pointers.current.values()],g=gesture.current;
    if(values.length===2 && g.span){
      const ratio=g.span/Math.max(1,Math.hypot(values[0].x-values[1].x,values[0].y-values[1].y));
      const w=Math.max(220,Math.min(2560,g.view.w*ratio)),r=w/g.view.w,c=g.center;
      updateView({x:c.x+(g.view.x-c.x)*r,y:c.y+(g.view.y-c.y)*r,w,h:g.view.h*r});g.moved=true;
    } else if(values.length===1 && !g.span){
      const dx=e.clientX-g.start.x,dy=e.clientY-g.start.y;
      if(Math.hypot(dx,dy)<6 && !g.moved)return;
      g.moved=true;
      const scale=svg.current.getScreenCTM().a;
      updateView({...g.view,x:g.view.x-dx/scale,y:g.view.y-dy/scale});
    }
  };
  const end=e=>{
    if(!pointers.current.has(e.pointerId))return;
    const g=gesture.current;pointers.current.delete(e.pointerId);
    const tapped=g&&!g.moved&&Math.hypot(e.clientX-g.start.x,e.clientY-g.start.y)<6;
    if(tapped&&g.army&&onArmy&&!state?.can_place){
      onArmy(g.army);
    }else if(tapped&&onSector&&grid&&!state?.can_place){
      const hit=sectorAt(grid.sectors,point(e.clientX,e.clientY));
      if(hit)onSector(hit.id);
    }
    if(tapped && state?.can_place && !busy && grid){
      const found=nearestBoundary(grid,state.biome,point(e.clientX,e.clientY));
      if(found && found.distance<30){setSelected(found);setNotice('');setError('');}
      else setError('Выберите границу секторов своего биома.');
    }
    if(!pointers.current.size)gesture.current=null;
  };
  const cancelGesture=e=>{
    if(!pointers.current.delete(e.pointerId))return;
    if(!pointers.current.size)gesture.current=null;
    else if(gesture.current)gesture.current.moved=true;
  };
  const save=async()=>{
    if(busy||!selected)return;
    setBusy(true);setError('');
    try {
      const {data}=await api.post('/frontier-map/settlement',{boundary_id:selected.boundary_id,x:selected.x,y:selected.y,version:grid.version,intent:state.intent});
      setState({...state,can_place:false,position:data.position,reason:'Место поселения уже выбрано.'});
      setSelected(null);setNotice(data.message);setConfirm(false);
      if(onStrategyChange)refreshStrategy().catch(()=>{});
    }catch(e){setError(e.response?.data?.detail || 'Не удалось сохранить место. Повторите запрос.');setConfirm(false);}
    finally{setBusy(false);}
  };
  if(!grid)return error ? <Alert variant="danger">{error}</Alert> : <Spinner role="status" animation="border"/>;
  const intel=new Map((strategy?.sectors||[]).map(s=>[s.id,s]));
  const positions=new Map(grid.sectors.map(s=>[s.id,s.label]));
  (strategy?.bases||[]).forEach(base=>positions.set(`base:${base.guild_id}`,[base.x,base.y]));
  const routes=[
    ...(strategy?.orders||[]).filter(order=>order.path?.length>1),
    ...(strategy?.caravans||[]).filter(caravan=>caravan.status==='moving'&&caravan.path?.length>1)
  ];
  const markers=[
    ...(strategy?.armies||[]).map(army=>({...army,selectable:Boolean(onArmy&&!state?.can_place)})),
    ...(strategy?.enemy_armies||[]),
    ...(strategy?.caravans||[]).map(caravan=>({...caravan,caravan:true}))
  ];
  const stacked=new Map();
  const biome=grid.biomes.find(b=>b.id===state?.biome),placed=state?.position;
  const personalBase=placed||(strategy?.bases||[]).find(base=>base.guild_id===strategy?.guild_id);
  const sectorPanel=canSelect&&renderSector?.(grid.adjacency?.[activeSector]||[]);
  const chooseSector=id=>{
    onSector(id);
    const coords=positions.get(id);
    if(coords)updateView({x:coords[0]-200,y:coords[1]-180,w:400,h:360});
  };
  const focusRoute=()=>{
    const route=routes.find(order=>order.army===activeArmy||order.escort===activeArmy)
      ||routes.find(order=>order.target===activeSector)||routes[0];
    const path=route.path.slice(route.step).map(id=>positions.get(id)).filter(Boolean);
    if(!path.length)return;
    const xs=path.map(([x])=>x),ys=path.map(([,y])=>y);
    const width=Math.max(250,Math.max(...xs)-Math.min(...xs)+100,Math.max(...ys)-Math.min(...ys)+100);
    updateView({x:(Math.min(...xs)+Math.max(...xs)-width)/2,y:(Math.min(...ys)+Math.max(...ys)-width)/2,w:width,h:width});
  };
  return <section className="frontier-map-panel fantasy-paper" aria-label="Карта Западных Диких Земель">
    <h2>Западные Дикие Земли</h2>
    <p>{canSelect?'Нажмите на клетку, чтобы открыть её действия.':'Перетаскивайте карту и меняйте масштаб, чтобы рассмотреть границы.'}</p>
    <div className="frontier-tools">
      <Button onClick={()=>zoom(.7)} aria-label="Приблизить карту">＋</Button><Button onClick={()=>zoom(1.4)} aria-label="Отдалить карту">−</Button>
      <Button onClick={()=>updateView(HOME)}>Вся область</Button>
      {strategy&&!polygon&&<Button onClick={()=>refreshStrategy().catch(e=>setError(e.response?.data?.detail||'Не удалось обновить владения.'))}>Обновить владения</Button>}
      {personalBase && <Button onClick={()=>updateView({x:personalBase.x-200,y:personalBase.y-180,w:400,h:360})}>К поселению</Button>}
      {routes.length>0&&<Button onClick={focusRoute}>К маршруту</Button>}
      <label><input type="checkbox" checked={labels} onChange={e=>setLabels(e.target.checked)}/> Номера секторов</label>
    </div>
    <div className="frontier-legend">{grid.biomes.map(b=><span key={b.id}><i style={{background:b.colour}}/>{b.name}</span>)}</div>
    {strategy&&<><p>{polygon&&!strategy.guild_colour?'На полигоне видны все секторы и маршруты.':'Владельцы секторов видны по данным разведки.'} Круги показывают отряды, ромбы — караваны. Пунктир отмечает оставшийся путь.</p><div className="frontier-legend" aria-label="Владельцы секторов"><span><i style={{background:NEUTRAL}}/>Защитники Обителей и Диких Земель</span>{[...(strategy.guild_id==null?[]:[{id:strategy.guild_id,name:strategy.guild_name}]),...(strategy.guilds||[])].filter(g=>g.id===strategy.guild_id||(strategy.sectors||[]).some(s=>s.owner===g.id)).map(g=><span key={g.id}><i style={{background:ownerColour(g.id,strategy)}}/>{g.name}</span>)}</div>{strategy.guild_colour&&isFrontierObservationHost()&&(!polygon||onPolygonColour)&&<GuildColourPicker data={strategy} onSaved={refreshStrategy} submit={onPolygonColour}/>}</>}
    {error && <Alert variant="danger" role="alert">{error}</Alert>}{notice && <Alert variant="success" role="status">{notice}</Alert>}
    {state?.can_place ? <p><strong>{state.intent==='found'?'Основание поселения':'Выбор места поселения'}: {biome?.name}.</strong> Нажмите рядом с границей соседних секторов этого биома. Место выбирается один раз.</p> : state && <p>{state.reason}</p>}
    {canSelect&&<details className="frontier-sector-picker">
      <summary>Выбрать сектор из списка</summary>
      <label className="visually-hidden" htmlFor={sectorPickerId}>Сектор на карте</label>
      <select className="form-select" id={sectorPickerId} value={activeSector} onChange={event=>chooseSector(event.target.value)}>
        <option value="">Выберите сектор</option>
        {grid.biomes.map(region=><optgroup key={region.id} label={region.name}>
          {grid.sectors.filter(s=>s.biome===region.id).map(s=><option key={s.id} value={s.id}>{s.id}</option>)}
        </optgroup>)}
      </select>
    </details>}
    <div className={sectorPanel?'frontier-map-layout frontier-map-layout--actions':'frontier-map-layout'}>
    <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="frontier-map-canvas" role={onArmy?'group':'img'} aria-label="Секторы Диких Земель"
      data-frontier-selectable={canSelect?'true':undefined}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture}>
      <image href={`${process.env.PUBLIC_URL || ''}/maps/westlands-base.jpg`} width={grid.width} height={grid.height}/>
      {grid.sectors.map(s=>{const known=intel.get(s.id),element=ELEMENTS[known?.element];return <polygon key={s.id} data-sector-id={s.id} points={s.polygon.map(p=>p.join(',')).join(' ')} fill={known?ownerColour(known.owner,strategy):state?.can_place&&s.biome===state.biome?'#efd06b22':'none'} fillOpacity={known?(known.stale ? .45 : .68):1} stroke={known?known.owner===strategy?.guild_id?'#fff4c7':'#38434b':grid.biomes.find(b=>b.id===s.biome).colour} strokeWidth={known?'2':'1.2'} vectorEffect="non-scaling-stroke"><title>{s.id}{known?` · ${known.owner===null?'Защитники Диких Земель':known.owner===strategy.guild_id?strategy.guild_name:strategy.guilds?.find(g=>g.id===known.owner)?.name||`Гильдия ${known.owner}`}${element?` · ${element.name}`:''}${known.stale?' · Сведения устарели':''}`:' · Не разведан'}</title></polygon>;})}
      <g aria-label="Западная дорога" fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
        <path d={WESTERN_ROAD_PATH} stroke="#573a21" strokeWidth="12"/>
        <path d={WESTERN_ROAD_PATH} stroke="#efb34e" strokeWidth="6"/>
      </g>
      {(strategy?.roads||[]).map(edge=>{const [a,b]=edge.split('|').map(id=>grid.sectors.find(s=>s.id===id));return a&&b?<line key={edge} x1={a.label[0]} y1={a.label[1]} x2={b.label[0]} y2={b.label[1]} stroke="#d6b256" strokeWidth="3" pointerEvents="none"/>:null;})}
      {activeSector&&<polygon points={grid.sectors.find(s=>s.id===activeSector)?.polygon.map(p=>p.join(',')).join(' ')}
        fill="none" stroke="#fff4c7" strokeWidth="3" pointerEvents="none" vectorEffect="non-scaling-stroke"/>}
      {routes.map(order=>{
        const points=order.path.slice(order.step).map(id=>positions.get(id)).filter(Boolean);
        const chosen=order.army===activeArmy||order.escort===activeArmy;
        return points.length>1&&<g key={order.id} data-frontier-route={order.id} fill="none" pointerEvents="none">
          <title>{order.path.slice(order.step).join(' → ')}</title>
          <polyline points={points.map(p=>p.join(',')).join(' ')} stroke="#271e18" strokeWidth={chosen?6:4}
            strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
          <polyline points={points.map(p=>p.join(',')).join(' ')} stroke={order.owner===null?'#f4e3bf':ownerColour(order.owner,strategy)}
            strokeWidth={chosen?3:2} strokeDasharray={order.kind==='scout'?'2 4':'7 4'} vectorEffect="non-scaling-stroke"/>
        </g>;
      })}
      {(strategy?.sectors||[]).flatMap(s=>{const cell=grid.sectors.find(c=>c.id===s.id);return cell?(s.features||[]).map((f,i)=><text key={s.id+':'+i} x={cell.label[0]+i*13} y={cell.label[1]} fontSize="16" pointerEvents="none"><title>{f.name}{f.sealed?' · запечатано':''}</title>{f.kind==='castle'?'🏰':f.kind==='abode'?'✦':'⛏'}</text>):[];})}
      {(strategy?.bases||[]).map(base=><g key={base.guild_id} pointerEvents="none"><circle cx={base.x} cy={base.y} r="9" fill={ownerColour(base.guild_id,strategy)} stroke="#fff3cf" strokeWidth="2"/><title>{base.name}</title></g>)}
      {markers.map(marker=>{
        const at=positions.get(marker.at);if(!at)return null;
        const stack=stacked.get(marker.at)||0;stacked.set(marker.at,stack+1);
        const [x,y]=[at[0]+12+(stack%3)*11,at[1]-14-Math.floor(stack/3)*12];
        const fill=ownerColour(marker.owner,strategy);
        const chosen=marker.id===activeArmy;
        const label=`${marker.caravan?'Караван ':''}${marker.name||marker.id} · ${marker.at} · ${mapStatus[marker.status]||marker.status}`;
        return <g key={marker.id} data-frontier-marker={marker.id} data-sector={marker.at}
          data-frontier-army={marker.selectable?marker.id:undefined}
          role={marker.selectable?'button':undefined} tabIndex={marker.selectable?0:undefined}
          aria-label={marker.selectable?label:undefined}
          onKeyDown={marker.selectable?event=>{
            if(event.key==='Enter'||event.key===' '){event.preventDefault();onArmy(marker.id);}
          }:undefined}
          fill={fill} stroke={chosen?'#fff':'#fff3cf'} strokeWidth={chosen?3:1.5}>
          <title>{label}</title>
          {marker.caravan?<path d={`M${x},${y-7} L${x+7},${y} L${x},${y+7} L${x-7},${y} Z`}/>:<circle cx={x} cy={y} r="7"/>}
        </g>;
      })}
      {labels && grid.sectors.map(s=><text key={s.id} x={s.label[0]} y={s.label[1]} textAnchor="middle" className="frontier-sector-label">{s.id}</text>)}
      <circle cx={grid.fargos.x} cy={grid.fargos.y} r="8" fill="#8c3226" stroke="#fff" strokeWidth="2"/><text x={grid.fargos.x+12} y={grid.fargos.y+18} className="frontier-city-label">Фаргос</text>
      {placed && <g aria-label="Поселение вашей гильдии"><circle cx={placed.x} cy={placed.y} r="10" fill={strategy?ownerColour(strategy.guild_id,strategy):'#8c3226'} stroke="#fff3cf" strokeWidth="3"/><text x={placed.x+14} y={placed.y-12} className="frontier-city-label">{state.guild_name}</text></g>}
      {selected && <g aria-label="Выбранное место"><circle cx={selected.x} cy={selected.y} r="10" fill="#f6bd38" stroke="#35291a" strokeWidth="3"/><circle cx={selected.x} cy={selected.y} r="18" fill="none" stroke="#fff8dd" strokeWidth="2"/></g>}
    </svg>
    {sectorPanel}
    </div>
    {selected && state?.can_place && <div className="frontier-selection"><p>Выбрана граница: <strong>{selected.sectors.join(' / ')}</strong> · {biome?.name}</p>
      <Button className="fantasy-btn" disabled={busy} onClick={()=>setConfirm(true)}>{state.intent==='found'?'Основать поселение здесь':'Закрепить место поселения'}</Button></div>}
    <Modal show={confirm} onHide={()=>!busy&&setConfirm(false)} centered backdrop={busy?'static':true}>
      <Modal.Header closeButton={!busy}><Modal.Title>Подтвердить место поселения</Modal.Title></Modal.Header>
      <Modal.Body>{biome?.name}, граница {selected?.sectors.join(' / ')}. Перенос поселения после подтверждения недоступен.</Modal.Body>
      <Modal.Footer><Button disabled={busy} onClick={()=>setConfirm(false)}>Назад</Button><Button disabled={busy} onClick={save}>{busy?'Сохраняем…':'Подтвердить место'}</Button></Modal.Footer>
    </Modal>
  </section>;
}
