import React,{useEffect,useState} from 'react';
import {Button} from 'react-bootstrap';
import './FrontierLandmarks.css';

export function LandmarkCard({site,active=false,selected=false,owned=false,clock=0}){
  const status=active?'Действует':!owned?'Достопримечательность':!site.supplied?'Нужен снабжённый гарнизон':
    site.ready_at>clock?`Доступно ${new Date(site.ready_at*1000).toLocaleString('ru-RU')}`:
    selected?'Выбран':'Доступен';
  return <article className="frontier-landmark-card">
    {owned&&<img src={`${process.env.PUBLIC_URL||''}/maps/landmarks/${site.type}.webp`} alt={site.name} loading="lazy"/>}
    <div><h4>{site.name}</h4><p>{site.description}</p><small>{site.sector_id} · {status}</small></div>
  </article>;
}

export default function FrontierLandmarks({data,order,disabled=false}){
  const info=data.landmarks;
  const committed=JSON.stringify(info?.selected||[]);
  const [chosen,setChosen]=useState(()=>JSON.parse(committed));
  useEffect(()=>{setChosen(JSON.parse(committed));},[committed]);
  if(!info)return null;
  const available=info.owned.filter(site=>site.available);
  const byType=new Map(available.map(site=>[site.type,site]));
  const canEdit=(data.can_lead_map??data.leader)&&!disabled&&data.clock>=info.next_change_at;
  const count=category=>chosen.filter(type=>(info.catalogue.find(site=>site.type===type)?.category)===category).length;
  const update=(site,checked)=>setChosen(value=>checked?[...value,site.type]:value.filter(type=>type!==site.type));
  const changed=JSON.stringify([...chosen].sort())!==JSON.stringify([...info.selected].sort());
  return <section className="frontier-landmarks" aria-label="Достопримечательности гильдии">
    <h3>Достопримечательности</h3>
    {!info.owned.length&&<p>Захватите отмеченный на карте сектор, чтобы получить его эффект.</p>}
    {info.owned.map(site=><LandmarkCard key={site.sector_id} site={site} owned clock={data.clock}
      active={info.active.includes(site.type)&&site.available} selected={info.selected.includes(site.type)}/>)}
    {!!(available.length||info.selected.length)&&<>
      <h4>Набор эффектов</h4>
      <p>До двух личных и одного стратегического эффекта. {canEdit?'':(data.can_lead_map??data.leader)?'Следующая смена '+new Date(info.next_change_at*1000).toLocaleString('ru-RU'):'Набор выбирают глава гильдии и заместитель.'}</p>
      {[...byType.values()].map(site=><label key={site.type} className="frontier-landmark-choice">
        <input type="checkbox" checked={chosen.includes(site.type)} disabled={!canEdit||(!chosen.includes(site.type)&&count(site.category)>=(site.category==='личный'?2:1))} onChange={event=>update(site,event.target.checked)}/>
        <span>{site.name} · {site.category}</span>
      </label>)}
      {chosen.filter(type=>!byType.has(type)).map(type=><label key={type} className="frontier-landmark-choice">
        <input type="checkbox" checked disabled={!canEdit} onChange={()=>setChosen(value=>value.filter(item=>item!==type))}/>
        <span>{info.catalogue.find(site=>site.type===type)?.name||type} · временно недоступен</span>
      </label>)}
      {(data.can_lead_map??data.leader)&&<Button disabled={!canEdit||!changed||chosen.some(type=>!byType.has(type))} onClick={()=>order('select_landmarks',{types:chosen},'Выбрать эффекты','Набор можно изменить через сутки.')}>Сохранить набор</Button>}
    </>}
  </section>;
}
