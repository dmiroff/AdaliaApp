import React, {useCallback,useEffect,useId,useMemo,useRef,useState} from 'react';
import {Alert,Button,Modal,Spinner} from 'react-bootstrap';
import api from '../../http/apiClient';
import {nearestBoundary,sectorAt} from './geometry';
import {WESTERN_ROAD_PATH} from './westernRoad';
import ELEMENTS from './elements.json';
import GuildColourPicker from './GuildColourPicker';
import FrontierOperations, {mapOperations, OperationPreview, locationName} from './FrontierOperations';
import {isFrontierObservationHost} from './observation';
import './FrontierMap.css';
import './FrontierWorkspace.css';

const NEUTRAL='#808080';
const mapStatus = {idle:'На стоянке', march:'В походе', garrison:'Гарнизон', battle:'В бою',
  moving:'В пути', held:'Остановлен', isolated:'Отрезан', convoy:'Сопровождает караван'};
const featureSymbols={
  castle:{symbol:'🏰',label:'Замок'},
  abode:{symbol:'✦',label:'Обитель'},
  dungeon:{symbol:'⛏',label:'Подземелье'}
};
const mapSymbols=[...Object.values(featureSymbols),
  {symbol:'■',label:'Поселение'}, {symbol:'●',label:'Отряд'},
  {symbol:'◆',label:'Караван'}, {symbol:'┄',label:'Маршрут'}
];
export const ownerColour=(owner,strategy)=>owner===null||owner===undefined?NEUTRAL:strategy?.guild_colours?.[owner]||strategy?.guilds?.find(g=>g.id===owner)?.colour||(owner===strategy?.guild_id?strategy.guild_colour:null)||`hsl(${(Number(owner)*137.508+20)%360} 65% 48%)`;
const boundsFor=(points, map)=>{
  const xs=points.map(([x])=>x), ys=points.map(([,y])=>y);
  const x1=Math.min(...xs), x2=Math.max(...xs), y1=Math.min(...ys), y2=Math.max(...ys);
  const aspect=map.w/map.h;
  const width=Math.min(map.w,Math.max(270,x2-x1+100,(y2-y1+100)*aspect));
  const height=width/aspect;
  return {x:(x1+x2-width)/2,y:(y1+y2-height)/2,w:width,h:height};
};
const zoomFrom=(view,map,factor,center)=>{
  const w=Math.min(map.w,Math.max(220,view.w*factor));
  const ratio=w/view.w;
  return {
    x:center.x+(view.x-center.x)*ratio,
    y:center.y+(view.y-center.y)*ratio,
    w,h:map.h*(w/map.w)
  };
};
const routeHitPath=points=>points.slice(1).map(([x,y],index)=>{
  const [a,b]=points[index];
  return `M${a+(x-a)*.22} ${b+(y-b)*.22} L${a+(x-a)*.78} ${b+(y-b)*.78}`;
}).join(' ');
export default function FrontierMap({strategy:suppliedStrategy,onSector=null,onStrategyChange=null,
  activeSector='',polygon=false,onPolygonColour=null,renderSector=null,onArmy=null,activeArmy='',
  tactical=false,focusArmy='',focusSector=null,battle=null,onReport=null,unitNames,
  armyAction='Открыть в «Армиях»',canOpenArmy=null,enabled=isFrontierObservationHost()}) {
  const sectorPickerId=useId();
  const [loadedStrategy,setLoadedStrategy]=useState(null);
  const strategy=suppliedStrategy===undefined?loadedStrategy:suppliedStrategy;
  const refreshStrategy=useCallback(async()=>{
    const {data}=await api.get('/frontier-strategy/state');
    if(data.available){setLoadedStrategy(data);onStrategyChange?.(data);}
  },[onStrategyChange]);
  useEffect(()=>{if(!polygon&&suppliedStrategy===undefined&&enabled)refreshStrategy().catch(()=>{});},[polygon,suppliedStrategy,refreshStrategy,enabled]);
  const [grid,setGrid]=useState(null),[state,setState]=useState(null),[error,setError]=useState('');
  const [selected,setSelected]=useState(null),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const [view,setView]=useState(null),[labels,setLabels]=useState(false);
  const [ownership,setOwnership]=useState(true),[showRoutes,setShowRoutes]=useState(true);
  const [operationKey,setOperationKey]=useState(''),[sectorQuery,setSectorQuery]=useState('');
  const svg=useRef(null),viewport=useRef(null),pointers=useRef(new Map()),gesture=useRef(null),viewRef=useRef(null);
  const initialArmy=useRef(focusArmy),sectorSearch=useRef(null);
  const handledSectorFocus=useRef(null);
  const canSelect=!!onSector&&!state?.can_place;
  const showOperations=tactical&&!!strategy&&!state?.can_place;
  const operations=useMemo(()=>showOperations?mapOperations(strategy):[],[showOperations,strategy]);
  const operation=operations.find(item=>item.key===operationKey);
  const panelOpen=Boolean(operation||(canSelect&&activeSector&&renderSector));
  const overview=useMemo(()=>grid&&{x:0,y:0,w:grid.width,h:grid.height},[grid]);
  const updateView=useCallback(v=>{
    const next=v&&{
      ...v,
      x:Math.max(0,Math.min(v.x,overview.w-v.w)),
      y:Math.max(0,Math.min(v.y,overview.h-v.h))
    };
    viewRef.current=next;
    setView(next);
  },[overview]);
  const positions=useMemo(()=>{
    const points=new Map((grid?.sectors||[]).map(sector=>[sector.id,sector.label]));
    for(const base of strategy?.bases||[])points.set(`base:${base.guild_id}`,[base.x,base.y]);
    return points;
  },[grid,strategy?.bases]);
  const fitOperation=useCallback(item=>{
    const route=item.route;
    const path=(route?.path?.slice(route.step)||[item.at]).map(id=>positions.get(id)).filter(Boolean);
    if(path.length)updateView(boundsFor(path,overview));
  },[positions,overview,updateView]);
  const inspectOperation=useCallback((item,fit=false)=>{
    setOperationKey(item.key);
    if(item.route)setShowRoutes(true);
    if(fit){
      fitOperation(item);
      viewport.current?.scrollIntoView?.({block:'nearest'});
    }
  },[fitOperation]);
  useEffect(()=>{
    if(!grid||!initialArmy.current)return;
    const item=operations.find(row=>row.army?.id===initialArmy.current);
    if(item){
      inspectOperation(item,true);
      initialArmy.current='';
    }
  },[grid,operations,inspectOperation]);
  useEffect(()=>{
    if(!grid||!focusSector||handledSectorFocus.current===focusSector)return;
    const coords=positions.get(focusSector.sector);
    if(!coords)return;
    handledSectorFocus.current=focusSector;
    setOperationKey('');
    updateView(boundsFor([coords],overview));
    if(!window.matchMedia?.('(max-width: 850px)').matches)viewport.current?.scrollIntoView?.({block:'nearest'});
  },[grid,focusSector,positions,overview,updateView]);
  useEffect(()=>{
    if(panelOpen&&window.matchMedia?.('(max-width: 850px)').matches)
      viewport.current?.parentElement?.querySelector('.frontier-sector-panel')?.scrollIntoView?.({block:'start'});
  },[grid,panelOpen,activeSector,operationKey,focusSector]);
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
    const old=viewRef.current||overview;
    const c=center || {x:old.x+old.w/2,y:old.y+old.h/2};
    updateView(zoomFrom(old,overview,factor,c));
  },[overview,updateView]);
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
    gesture.current={view:viewRef.current||overview,start:{x:e.clientX,y:e.clientY},moved:values.length>1,
      army:e.target.closest('[data-frontier-army]')?.getAttribute('data-frontier-army'),
      operation:e.target.closest('[data-frontier-operation]')?.getAttribute('data-frontier-operation'),
      span:values.length===2 ? Math.hypot(values[0].x-values[1].x,values[0].y-values[1].y):null,
      center:values.length===2 ? point((values[0].x+values[1].x)/2,(values[0].y+values[1].y)/2):null};
  };
  const move=e=>{
    if(!pointers.current.has(e.pointerId)||!gesture.current)return;
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const values=[...pointers.current.values()],g=gesture.current;
    if(values.length===2 && g.span){
      const ratio=g.span/Math.max(1,Math.hypot(values[0].x-values[1].x,values[0].y-values[1].y));
      updateView(zoomFrom(g.view,overview,ratio,g.center));
      g.moved=true;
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
    const item=tapped&&g.operation&&operations.find(row=>row.key===g.operation);
    if(item){
      inspectOperation(item);
    }else if(tapped&&g.army&&onArmy&&!state?.can_place){
      onArmy(g.army);
    }else if(tapped&&onSector&&grid&&!state?.can_place){
      const hit=sectorAt(grid.sectors,point(e.clientX,e.clientY));
      if(hit){setOperationKey('');onSector(hit.id);}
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
  const frame=view||overview;
  const intel=new Map((strategy?.sectors||[]).map(s=>[s.id,s]));
  const routes=[
    ...(strategy?.orders||[]).filter(order=>order.path?.length>1),
    ...(strategy?.caravans||[]).filter(caravan=>caravan.status==='moving'&&caravan.path?.length>1)
  ];
  const markers=[
    ...(strategy?.armies||[]).map(army=>({...army,selectable:Boolean(onArmy&&!state?.can_place)})),
    ...(strategy?.enemy_armies||[]),
    ...(strategy?.caravans||[]).filter(caravan=>caravan.at).map(caravan=>({...caravan,caravan:true}))
  ];
  const stacked=new Map();
  const biome=grid.biomes.find(b=>b.id===state?.biome),placed=state?.position;
  const personalBase=placed||(strategy?.bases||[]).find(base=>base.guild_id===strategy?.guild_id);
  const sectorPanel=!operation&&canSelect&&renderSector?.(grid.adjacency?.[activeSector]||[]);
  const centerOn=id=>{
    const coords=positions.get(id);
    if(coords)updateView(boundsFor([coords],overview));
  };
  const chooseSector=id=>{
    setOperationKey('');
    onSector(id);
    centerOn(id);
    viewport.current?.scrollIntoView?.({block:'center'});
    if(sectorSearch.current)sectorSearch.current.open=false;
    setSectorQuery('');
  };
  const focusRoute=()=>{
    if(operation){inspectOperation(operation,true);return;}
    const route=routes.find(order=>order.army===activeArmy||order.escort===activeArmy)
      ||routes.find(order=>order.target===activeSector)||routes[0];
    if(!route)return;
    setShowRoutes(true);
    const path=route.path.slice(route.step).map(id=>positions.get(id)).filter(Boolean);
    if(path.length)updateView(boundsFor(path,overview));
  };
  const ToolButton=tactical?'button':Button;
  const tools=<div className="frontier-tools" role="group" aria-label="Навигация по карте">
      <ToolButton type="button" onClick={()=>zoom(.7)} aria-label="Приблизить карту">＋</ToolButton>
      <ToolButton type="button" onClick={()=>zoom(1.4)} aria-label="Отдалить карту">−</ToolButton>
      <ToolButton type="button" onClick={()=>updateView(null)}>Вся область</ToolButton>
      {!tactical&&strategy&&!polygon&&<Button onClick={()=>refreshStrategy().catch(e=>setError(e.response?.data?.detail||'Не удалось обновить владения.'))}>Обновить владения</Button>}
      {personalBase && <ToolButton type="button" onClick={()=>updateView(boundsFor([[personalBase.x,personalBase.y]],overview))}>К поселению</ToolButton>}
      {canSelect&&activeSector&&<ToolButton type="button" className="frontier-map-locate-sector"
        onClick={()=>centerOn(activeSector)}>К сектору {activeSector}</ToolButton>}
      {routes.length>0&&<ToolButton type="button" onClick={focusRoute}>К маршруту</ToolButton>}
      {!tactical&&<label><input type="checkbox" checked={labels} onChange={e=>setLabels(e.target.checked)}/> Номера секторов</label>}
  </div>;
  const symbols=strategy&&<ul className="frontier-map-symbols" aria-label="Обозначения на карте">
    {mapSymbols.map(({symbol,label})=><li key={label}><span aria-hidden="true">{symbol}</span>{label}</li>)}
  </ul>;
  const colourLegend=<>
    <div className="frontier-legend">{grid.biomes.map(b=><span key={b.id}><i style={{background:b.colour}}/>{b.name}</span>)}</div>
    {strategy&&<><div className="frontier-legend" aria-label="Владельцы секторов"><span><i style={{background:NEUTRAL}}/>Защитники Обителей и Диких Земель</span>{[...(strategy.guild_id==null?[]:[{id:strategy.guild_id,name:strategy.guild_name}]),...(strategy.guilds||[])].filter(g=>g.id===strategy.guild_id||(strategy.sectors||[]).some(s=>s.owner===g.id)).map(g=><span key={g.id}><i style={{background:ownerColour(g.id,strategy)}}/>{g.name}</span>)}</div>{strategy.guild_colour&&enabled&&(!polygon||onPolygonColour)&&<GuildColourPicker data={strategy} onSaved={refreshStrategy} submit={onPolygonColour}/>}</>}
  </>;
  const query=sectorQuery.toLocaleUpperCase('ru-RU').replace(/\s/g,'').replace(/^C/,'С');
  const sites=strategy?.landmarks?.catalogue||[];
  const bySector=new Map(sites.map(site=>[site.sector_id,site]));
  const matches=query?grid.sectors.filter(s=>s.id.includes(query)||
    bySector.get(s.id)?.name.toLocaleUpperCase('ru-RU').replace(/\s/g,'').includes(query)).slice(0,8):[];
  const preview=operation&&<OperationPreview item={operation} clock={strategy.clock} polygon={polygon}
    onClose={()=>setOperationKey('')} onLocate={centerOn} onFit={()=>inspectOperation(operation,true)}
    unitNames={unitNames||strategy.unit_names} armyAction={armyAction}
    onOpenArmy={operation.army&&!operation.observed&&onArmy&&(!canOpenArmy||canOpenArmy(operation.army))&&(()=>{
      setOperationKey('');
      onArmy(operation.army.id);
    })}/>;
  const next=positions.get(operation?.route?.path?.[(operation.route.step??0)+1]);
  return <section className={tactical?'frontier-map-panel frontier-tactical-map':'frontier-map-panel fantasy-paper'} aria-label="Карта Западных Диких Земель">
    {tactical?<div className="frontier-map-toolbar">
      <h3>Западные Дикие Земли</h3>
      <div className="frontier-map-controls">
        {canSelect&&<details className="frontier-map-popover" ref={sectorSearch}>
          <summary>Найти сектор</summary>
          <form className="frontier-map-popover-body" onSubmit={event=>{
            event.preventDefault();
            const exact=matches.find(sector=>sector.id===query);
            if(exact||matches.length===1)chooseSector((exact||matches[0]).id);
          }}>
            <input id={sectorPickerId} type="search" aria-label="Номер сектора" placeholder={sites.length?"Сектор или название объекта":"Например, С060"}
              autoComplete="off" value={sectorQuery} onChange={event=>setSectorQuery(event.target.value)}/>
            {!query&&sites.length>0&&<ul className="frontier-sector-results">
              {sites.map(site=><li key={site.sector_id}><button type="button" onClick={()=>chooseSector(site.sector_id)}>
                <strong>{site.sector_id}</strong><span>{site.name}</span>
              </button></li>)}
            </ul>}
            {query&&(matches.length?<ul className="frontier-sector-results">
              {matches.map(s=><li key={s.id}><button type="button" onClick={()=>chooseSector(s.id)}>
                <strong>{s.id}</strong><span>{bySector.get(s.id)?.name||grid.biomes.find(b=>b.id===s.biome)?.name}</span>
              </button></li>)}
            </ul>:<p>Сектор не найден.</p>)}
          </form>
        </details>}
        <details className="frontier-map-popover">
          <summary>Слои карты</summary>
          <div className="frontier-map-popover-body">
            {strategy&&<><label><input type="checkbox" checked={ownership} onChange={event=>setOwnership(event.target.checked)}/> Владения</label>
              <label><input type="checkbox" checked={showRoutes} onChange={event=>setShowRoutes(event.target.checked)}/> Маршруты</label></>}
            <label><input type="checkbox" checked={labels} onChange={event=>setLabels(event.target.checked)}/> Номера секторов</label>
            <details><summary>Цвета секторов</summary>{colourLegend}</details>
          </div>
        </details>
      </div>
    </div>:<>
      <h2>Западные Дикие Земли</h2>
      <p>{canSelect?'Нажмите на клетку, чтобы открыть её действия.':'Перетаскивайте карту и меняйте масштаб, чтобы рассмотреть границы.'}</p>
      {tools}{symbols}{colourLegend}
    </>}
    {error && <Alert variant="danger" role="alert">{error}</Alert>}{notice && <Alert variant="success" role="status">{notice}</Alert>}
    {state?.can_place ? <p><strong>{state.intent==='found'?'Основание поселения':'Выбор места поселения'}: {biome?.name}.</strong> Нажмите рядом с границей соседних секторов этого биома. Место выбирается один раз.</p> : state&&(!tactical||!state.position)&&<p>{state.reason}</p>}
    {!tactical&&canSelect&&<details className="frontier-sector-picker">
      <summary>Выбрать сектор из списка</summary>
      <label className="visually-hidden" htmlFor={sectorPickerId}>Сектор на карте</label>
      <select className="form-select" id={sectorPickerId} value={activeSector} onChange={event=>chooseSector(event.target.value)}>
        <option value="">Выберите сектор</option>
        {grid.biomes.map(region=><optgroup key={region.id} label={region.name}>
          {grid.sectors.filter(s=>s.biome===region.id).map(s=><option key={s.id} value={s.id}>{s.id}</option>)}
        </optgroup>)}
      </select>
    </details>}
    <div className={tactical?`frontier-tactical-layout${showOperations||sectorPanel?' frontier-tactical-layout--sidebar':''}`:sectorPanel?'frontier-map-layout frontier-map-layout--actions':'frontier-map-layout'}>
    <div ref={viewport} className={tactical?'frontier-map-viewport':undefined}>
    {tactical&&tools}
    <svg ref={svg} viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`} preserveAspectRatio="xMidYMid meet"
      style={{aspectRatio:`${grid.width} / ${grid.height}`,touchAction:frame.w===overview.w?'pan-y':'none'}}
      className="frontier-map-canvas" role={onArmy||showOperations?'group':'img'} aria-label="Секторы Диких Земель"
      data-frontier-selectable={canSelect?'true':undefined}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture}>
      <image href={`${process.env.PUBLIC_URL || ''}/maps/westlands-base.jpg`} width={grid.width} height={grid.height}/>
      {grid.sectors.map(s=>{const known=intel.get(s.id),element=ELEMENTS[known?.element],tint=known&&ownership;return <polygon key={s.id} data-sector-id={s.id} points={s.polygon.map(p=>p.join(',')).join(' ')} fill={tint?ownerColour(known.owner,strategy):state?.can_place&&s.biome===state.biome?'#efd06b22':'none'} fillOpacity={tint?(known.stale ? .4 : tactical ? .56 : .68):1} stroke={tint?known.owner===strategy?.guild_id?'#fff4c7':'#38434b':grid.biomes.find(b=>b.id===s.biome).colour} strokeWidth={tint?'2':'1.2'} vectorEffect="non-scaling-stroke"><title>{s.id}{known?` · ${known.owner===null?'Защитники Диких Земель':known.owner===strategy.guild_id?strategy.guild_name:strategy.guilds?.find(g=>g.id===known.owner)?.name||`Гильдия ${known.owner}`}${element?` · ${element.name}`:''}${known.stale?' · Сведения устарели':''}`:' · Не разведан'}</title></polygon>;})}
      <g aria-label="Западная дорога" fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
        <path d={WESTERN_ROAD_PATH} stroke="#573a21" strokeWidth="12"/>
        <path d={WESTERN_ROAD_PATH} stroke="#efb34e" strokeWidth="6"/>
      </g>
      {(strategy?.roads||[]).map(edge=>{const [a,b]=edge.split('|').map(id=>grid.sectors.find(s=>s.id===id));return a&&b?<line key={edge} x1={a.label[0]} y1={a.label[1]} x2={b.label[0]} y2={b.label[1]} stroke="#d6b256" strokeWidth="3" pointerEvents="none"/>:null;})}
      {activeSector&&<polygon points={grid.sectors.find(s=>s.id===activeSector)?.polygon.map(p=>p.join(',')).join(' ')}
        fill="#ffd88a33" stroke="#ffd88a" strokeWidth="3" pointerEvents="none" vectorEffect="non-scaling-stroke"/>}
      {showRoutes&&routes.map(order=>{
        const points=order.path.slice(order.step).map(id=>positions.get(id)).filter(Boolean);
        const row=operations.find(item=>item.route?.id===order.id);
        const chosen=operation?operation.route?.id===order.id:order.army===activeArmy||order.escort===activeArmy;
        const colour=chosen&&tactical?'#ffd88a':order.owner===null?'#f4e3bf':ownerColour(order.owner,strategy);
        return points.length>1&&<g key={order.id} data-frontier-route={order.id} fill="none" pointerEvents="none">
          <title>{order.path.slice(order.step).map(locationName).join(' → ')}</title>
          <polyline points={points.map(p=>p.join(',')).join(' ')} stroke="#271e18" strokeWidth={chosen?6:4}
            strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
          <polyline points={points.map(p=>p.join(',')).join(' ')} stroke={colour}
            className={tactical&&chosen?'frontier-highlighted-route':undefined}
            strokeWidth={chosen?3:2} strokeDasharray={order.kind==='scout'?'2 4':'7 4'} vectorEffect="non-scaling-stroke"/>
          {row&&<path d={routeHitPath(points)} stroke="transparent" strokeWidth="14" pointerEvents="stroke"
            className="frontier-map-route-hit" data-frontier-operation={row.key} vectorEffect="non-scaling-stroke"/>}
        </g>;
      })}
      {showRoutes&&next&&<circle cx={next[0]} cy={next[1]} r="11" fill="#ffd88a66" stroke="#fff4c7"
        strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none"/>}
      {(strategy?.sectors||[]).flatMap(s=>{const cell=grid.sectors.find(c=>c.id===s.id);return cell?(s.features||[]).map((f,i)=><text key={s.id+':'+i} x={cell.label[0]+i*13} y={cell.label[1]} fontSize="16" pointerEvents="none"><title>{f.name}{f.sealed?' · запечатано':''}</title>{featureSymbols[f.kind]?.symbol||'•'}</text>):[];})}
      {(strategy?.landmarks?.catalogue||[]).map(site=>{const cell=grid.sectors.find(c=>c.id===site.sector_id);if(!cell)return null;
        return <g key={site.sector_id} pointerEvents="none"><title>{site.name} · {site.description}</title>
          <circle cx={cell.label[0]} cy={cell.label[1]} r="10" fill={site.color||'#f0cd89'} stroke="#1c2930" strokeWidth="1.5"/>
          <text x={cell.label[0]} y={cell.label[1]+4} fontSize="12" fontWeight="700" textAnchor="middle" fill="#172630">{site.number}</text>
        </g>;})}
      {(strategy?.bases||[]).map(base=><g key={base.guild_id} pointerEvents="none"><rect x={base.x-8} y={base.y-8} width="16" height="16" rx="2" fill={ownerColour(base.guild_id,strategy)} stroke="#fff3cf" strokeWidth="2"/><title>{base.name}</title></g>)}
      {markers.map(marker=>{
        const at=positions.get(marker.at);if(!at)return null;
        const stack=stacked.get(marker.at)||0;stacked.set(marker.at,stack+1);
        const [x,y]=[at[0]+12+(stack%3)*11,at[1]-14-Math.floor(stack/3)*12];
        const fill=ownerColour(marker.owner,strategy);
        const row=operations.find(item=>marker.caravan?item.key===`caravan:${marker.id}`:item.army?.id===marker.id);
        const chosen=operation?row?.key===operation.key:marker.id===activeArmy;
        const selectable=Boolean(row||marker.selectable);
        const label=`${marker.caravan?'Караван ':''}${marker.name||marker.id} · ${marker.at} · ${mapStatus[marker.status]||marker.status}`;
        return <g key={marker.id} data-frontier-marker={marker.id} data-sector={marker.at}
          data-frontier-army={selectable&&!marker.caravan?marker.id:undefined}
          data-frontier-operation={row?.key}
          role={selectable?'button':undefined} tabIndex={selectable?0:undefined}
          aria-label={selectable?label:undefined}
          onKeyDown={selectable?event=>{
            if(event.key==='Enter'||event.key===' '){
              event.preventDefault();
              if(row)inspectOperation(row);
              else onArmy(marker.id);
            }
          }:undefined}
          fill={fill} stroke={chosen?'#fff':'#fff3cf'} strokeWidth={chosen?3:1.5}
          className={row?'frontier-map-marker':undefined}>
          <title>{label}</title>
          {marker.caravan?<path d={`M${x},${y-7} L${x+7},${y} L${x},${y+7} L${x-7},${y} Z`}/>:<circle cx={x} cy={y} r="7"/>}
        </g>;
      })}
      {labels && grid.sectors.map(s=><text key={s.id} x={s.label[0]} y={s.label[1]} textAnchor="middle" className="frontier-sector-label">{s.id}</text>)}
      <circle cx={grid.fargos.x} cy={grid.fargos.y} r="8" fill="#8c3226" stroke="#fff" strokeWidth="2" pointerEvents="none"/>
      {!tactical&&<text x={grid.fargos.x+12} y={grid.fargos.y+18} className="frontier-city-label">Фаргос</text>}
      {placed && <g aria-label="Поселение вашей гильдии" pointerEvents="none"><rect x={placed.x-9} y={placed.y-9} width="18" height="18" rx="2" fill={strategy?ownerColour(strategy.guild_id,strategy):'#8c3226'} stroke="#fff3cf" strokeWidth="3"/><text x={placed.x+14} y={placed.y-12} className="frontier-city-label">{state.guild_name}</text></g>}
      {selected && <g aria-label="Выбранное место"><circle cx={selected.x} cy={selected.y} r="10" fill="#f6bd38" stroke="#35291a" strokeWidth="3"/><circle cx={selected.x} cy={selected.y} r="18" fill="none" stroke="#fff8dd" strokeWidth="2"/></g>}
    </svg>
    {tactical&&symbols}
    </div>
    {tactical?<div className="frontier-tactical-sidebar">
      {preview||sectorPanel}
      {showOperations&&<FrontierOperations items={operations} activeKey={operationKey}
        onSelect={item=>inspectOperation(item,true)} battle={battle} onReport={onReport}/>}
    </div>:sectorPanel}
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
