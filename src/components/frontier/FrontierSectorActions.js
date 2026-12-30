import React, {useEffect, useId, useState} from 'react';
import {Button, Form} from 'react-bootstrap';

export const marchActions={
  capture:'Захватить сектор', raid:'Совершить набег', reinforce:'Усилить гарнизон'
};

function attackCondition(data, owner, castle=false){
  if(owner===null)return '';
  if(owner===data.guild_id)return `${castle?'Замок':'Сектор'} принадлежит вашей гильдии.`;
  const treaties=(data.treaties||[]).filter(t=>t.guilds.includes(owner));
  if(treaties.some(t=>
    (['nap','alliance'].includes(t.kind)&&(t.status==='active'||t.break_until>data.clock))
    || (t.kind==='truce'&&t.expires>data.clock)
  ))return castle?'Договор с владельцем замка запрещает осаду.':'Договор с владельцем запрещает нападение.';
  const war=(data.wars||[]).some(w=>w.status==='active'&&
    w.sides.some((side,i)=>side.includes(data.guild_id)&&w.sides[1-i].includes(owner)));
  if(war)return '';
  return castle?'Для осады нужна война с владельцем замка.':'Для нападения нужна война с владельцем.';
}

export function canReinforceSector(data, sectorId, sector){
  const friendly=owner=>owner===data.guild_id||(data.treaties||[]).some(t=>
    t.kind==='alliance'&&t.guilds.includes(owner)&&t.status==='active'&&(!t.expires||t.expires>data.clock));
  return Boolean((sector&&!sector.stale&&friendly(sector.owner))||(data.bases||[]).some(base=>
    friendly(base.guild_id)&&base.entries?.includes(sectorId)));
}

export function marchOptions(data, sectorId, sector){
  const moves=canReinforceSector(data,sectorId,sector)?['reinforce']:[];
  if(!sector||sector.stale)return {moves,reason:moves.length
    ? 'Свой или союзный вход в поселение можно усилить до разведки сектора.'
    : 'Сначала разведайте сектор.'};
  const reason=attackCondition(data,sector.owner);
  if(!reason)moves.push('capture','raid');
  return {moves,reason:moves.length?'':reason};
}

export function FrontierSectorPanel({sector, brief, onClose, children}){
  const id=useId();
  return <aside className="frontier-sector-panel" aria-label="Действия с сектором"
    onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();onClose();}}}>
    <header className="frontier-sector-heading">
      <div>
        <h3 id={id}>{sector}</h3>
        <p>{brief}</p>
      </div>
      <button type="button" className="frontier-sector-close" aria-label="Закрыть карточку сектора"
        onClick={onClose}>×</button>
    </header>
    <div className="frontier-sector-body" aria-labelledby={id}>{children}</div>
  </aside>;
}

export default function FrontierSectorActions({data, sectorId, sector, guildName, armies, armyId, onArmy, onInspectArmy,
  order, onFormArmy, onClose, disabled, formatArmy, formatTime, requestedAction, describeMarch, children}){
  const [choosing,setChoosing]=useState(requestedAction?.action==='reinforce');
  const [draftAction,setDraftAction]=useState(requestedAction?.action||'');
  useEffect(()=>{
    if(requestedAction?.action==='reinforce'){
      setChoosing(true);
      setDraftAction('reinforce');
    }
  },[requestedAction]);
  const armySelectId=useId();
  const actionSelectId=useId();
  const hasBase=!data.bases||data.bases.some(base=>base.guild_id===data.guild_id);
  const canCommand=data.can_manage&&hasBase;
  const scouts=data.orders.filter(o=>o.kind==='scout');
  const scoutOnWay=scouts.some(o=>o.target===sectorId);
  const routes=data.orders.filter(o=>o.target===sectorId);
  const {moves,reason}=marchOptions(data,sectorId,sector);
  const currentArmy=armies.find(a=>a.id===armyId)||(armies.length===1?armies[0]:null);
  const action=moves.includes(draftAction)?draftAction:moves[0];
  const noPath=currentArmy&&data.march_routes&&!data.march_routes[currentArmy.at]?.[sectorId];
  const blocked=disabled||data.syncing;
  const owner=sector?.ownership_lost?'Владение потеряно':sector?(sector.owner===null?'Дикие Земли':guildName(sector.owner)):'Разведданных нет';
  const castle=sector?.features?.find(f=>f.kind==='castle');
  const canApply=data.can_lead_map??data.leader;
  const siegeReason=data.polygon?'На полигоне доступны осады нейтралов. Для боя игроков откройте игровую карту.':
    castle?.owner===null?'Свободный замок можно занять в Обители через «Заявить права».':
    castle?.legacy_siege?'На замок уже назначена осада.':
    sector?.stale?'Обновите разведку, чтобы узнать владельца замка.':
    castle?attackCondition(data,castle.owner,true):'';
  const canForm=!!moves.length&&(!data.armies.length||(requestedAction?.action==='reinforce'&&
    Object.values(data.home_units||{}).some(count=>count>0)));

  const submitMarch=()=>{
    if(!currentArmy||!action)return;
    order('move',{army:currentArmy.id,sector:sectorId,action},
      `${marchActions[action]} ${sectorId}`,
      describeMarch?.(currentArmy,sectorId,action)||`Отряд ${currentArmy.name||currentArmy.id} · ${formatArmy(currentArmy.at)} → ${sectorId}.`);
  };

  return <FrontierSectorPanel sector={sectorId}
    brief={sector?.stale?`${owner} · сведения устарели`:owner} onClose={onClose}>
    {castle&&castle.owner!==data.guild_id&&<div className="frontier-sector-route">
      <strong>{castle.name}</strong>
      {siegeReason?<p>{siegeReason}</p>:canApply?
        <Button disabled={blocked} onClick={()=>order('siege',{sector:sectorId,owner:castle.owner},
          'Осадить замок '+castle.name,
          'Заявка стоит 100 далеонов из вашего кошелька. Завтра в 20:00 МСК соберитесь в Обители замка. В бою участвуют игроки и их боевые спутники.')}>
          Осадить замок
        </Button>:<p>Заявку подаёт глава гильдии или заместитель.</p>}
    </div>}
    {canCommand&&<>
      <div className="frontier-sector-primary">
        <Button disabled={blocked||scoutOnWay||scouts.length>=3} onClick={()=>
          order('scout',{sector:sectorId},`Разведать ${sectorId}`,'Разведданные актуальны сутки.')}>
          {scoutOnWay?'Разведчик в пути':'Разведать'}
        </Button>
        <Button variant="outline-secondary" disabled={blocked||!moves.length||!armies.length}
          aria-expanded={choosing&&!!moves.length&&!!armies.length}
          onClick={()=>setChoosing(open=>!open)}>Отправить отряд</Button>
      </div>
      {data.syncing&&<p className="frontier-sector-hint">Идёт автобой. Приказы снова станут доступны после расчёта.</p>}
      {scouts.length>=3&&!scoutOnWay&&<p className="frontier-sector-hint">Все три разведчика в пути.</p>}
      {reason&&<p className="frontier-sector-hint">{reason}</p>}
      {!!moves.length&&!armies.length&&data.armies.length>0&&
        <p className="frontier-sector-hint">Свободных отрядов нет.</p>}
      {choosing&&!!moves.length&&!!armies.length&&<form className="frontier-sector-march" onSubmit={event=>{
        event.preventDefault();
        if(!blocked)submitMarch();
      }}>
        <Form.Label htmlFor={armySelectId}>Отряд</Form.Label>
        <Form.Select id={armySelectId} value={currentArmy?.id||''} onChange={event=>onArmy(event.target.value)} required>
          <option value="" disabled>Выберите отряд</option>
          {armies.map(a=><option value={a.id} key={a.id}>{a.name||a.id} · {formatArmy(a.at)}</option>)}
        </Form.Select>
        <Form.Label htmlFor={actionSelectId}>Приказ</Form.Label>
        <Form.Select id={actionSelectId} value={action} onChange={event=>setDraftAction(event.target.value)}>
          {moves.map(kind=><option value={kind} key={kind}>{marchActions[kind]}</option>)}
        </Form.Select>
        {noPath&&<p>Нет известного пути. Проверьте владения и право прохода.</p>}
        <Button type="submit" disabled={blocked||!currentArmy||!!noPath}>Подготовить приказ</Button>
      </form>}
      {canForm&&<Button variant="outline-secondary" disabled={blocked} className="frontier-sector-wide" onClick={onFormArmy}>
        Сформировать отряд
      </Button>}
    </>}
    {!hasBase&&data.can_manage&&<p className="frontier-sector-hint">Для приказов нужно место поселения.</p>}
    {routes.map(route=>{
      const marchingArmy=data.armies.find(a=>a.id===route.army);
      return <div key={route.id} className="frontier-sector-route">
        <strong>{marchingArmy?.name||marchingArmy?.id||(route.kind==='scout'?'Разведка':'Поход')} → {route.target}</strong>
        {route.next&&<span>Следующий переход {formatTime(route.next)}</span>}
        {marchingArmy&&<Button variant="outline-secondary" onClick={()=>onInspectArmy(marchingArmy.id)}>Открыть отряд</Button>}
      </div>;
    })}
    {children}
  </FrontierSectorPanel>;
}
