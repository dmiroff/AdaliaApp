import React,{useCallback,useEffect,useState,useId,useRef,createContext,useContext} from 'react';
import {Alert,Button,Form,Modal} from 'react-bootstrap';
import api from '../../http/apiClient';
import FrontierBattleReport from './FrontierBattleReport';
import FrontierMap from './FrontierMap';
import FrontierLandmarks,{LandmarkCard} from './FrontierLandmarks';
import {locationName} from './FrontierOperations';
import FrontierEconomy from './FrontierEconomy';
import FrontierSectorActions,{canReinforceSector,marchOptions,marchActions as actions} from './FrontierSectorActions';
import {isFrontierObservationHost} from './observation';
import './FrontierCommand.css';
const n=v=>Number(v||0).toLocaleString('ru-RU',{maximumFractionDigits:2});
const when=v=>v?new Date(v*1000).toLocaleString('ru-RU'):'—';
const attackTime=v=>new Date(v*1000).toLocaleString('ru-RU',{
 timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',year:'numeric',
 hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
})+' МСК';
const attackTitles={raid_base:'Набег на поселение',capture:'Захват сектора',raid:'Набег на сектор',siege:'Осада замка'};
const resources={food:'Провиант',essence:'Эссенция содержания',gold:'Монеты',daleons:'Далеоны',112:'Железная руда',114:'Брёвна',115:'Мешок угля',116:'Песчаник',117:'Мешок песка',118:'Стекло',119:'Доски',120:'Сталь',121:'Каменный блок',influence:'Влияние'};
const statuses={idle:'На стоянке',garrison:'Гарнизон',march:'В походе',battle:'В бою',convoy:'Охраняет караван',escort:'Охраняет караван',returned:'Возвращён в гарнизон',destroyed:'Уничтожен',isolated:'Отрезан от базы',moving:'В пути',held:'Проход закрыт',proposed:'Предложен',active:'Действует',broken:'Расторгнут',finished:'Завершена',offered:'Предложена',shipping:'Доставка',accepted:'Принят',rejected:'Отклонён',expired:'Истёк',lost:'Потерян',delivered:'Доставлен',cancelled:'Отменён',completed:'Выполнен',blocked:'Заблокирован'};
const treaties={nap:'Пакт о ненападении',alliance:'Союз',passage:'Право прохода',truce:'Перемирие'};
const key=()=>`frontier-order-pending:${localStorage.getItem('id')||'session'}`;
const stored=storageKey=>{try{return JSON.parse(localStorage.getItem(storageKey)||'null');}catch{return null;}};
function Select({label,value,onChange,children}){const id=useId();return <div className="frontier-select-field"><Form.Label htmlFor={id}>{label}</Form.Label><Form.Select id={id} value={value} onChange={e=>onChange(e.target.value)}>{children}</Form.Select></div>;}
function NumberField({label,value,onChange,min=0,max=1e9,step=1}){return <label>{label}<Form.Control type="number" min={min} max={max} step={step} value={value} onChange={e=>onChange(e.target.value)}/></label>;}
const ResourceNames=createContext(resources);
const auraLabels={attack:'Атака',defence:'Защита',initiative:'Инициатива',crit_chance:'Шанс критического удара, п.п.',magic_resist:'Магическое сопротивление',damage_bonus:'Урон',damage_reduction:'Снижение урона попаданий',opening_damage_bonus:'Урон первого раунда',heal_percent:'Лечение одного союзника за раунд'};
function AuraValues({values}){return <>{Object.entries(values||{}).filter(([key,value])=>auraLabels[key]&&Number(value)>0).map(([key,value])=><span className="frontier-cargo" key={key}>{auraLabels[key]}: {key==='damage_reduction'?'−':'+'}{n(['damage_bonus','damage_reduction','opening_damage_bonus'].includes(key)?value*100:value)}{['damage_bonus','damage_reduction','opening_damage_bonus','heal_percent'].includes(key)?'%':''}</span>)}</>;}
function Cargo({values}){const names=useContext(ResourceNames);return <>{Object.entries(values||{}).filter(([,v])=>v>0).map(([r,v])=><span key={r} className="frontier-cargo">{names[r]||r}: {n(v)}</span>)}</>;}

function NextTransition({route}){
 if(!route?.next)return null;
 const nextSector=locationName(route.path?.[route.step+1]);
 return <small>Следующий переход {nextSector&&`${nextSector} · `}{when(route.next)}</small>;
}

function AttackCountdown({deadline, clock, frozen}) {
 const [seconds, setSeconds] = useState(deadline - clock);
 useEffect(() => {
  const start = Date.now();
  const update = () => setSeconds(deadline - clock - Math.floor((Date.now() - start) / 1000));
  update();
  if (frozen) return;
  const timer = setInterval(update, 1000);
  return () => clearInterval(timer);
 }, [clock, deadline, frozen]);
 if (seconds <= 0) return <span> · Время атаки наступило</span>;
 const hours = Math.floor(seconds / 3600);
 const minutes = Math.floor(seconds / 60) % 60;
 return <span> · Осталось {hours > 0 && hours + ' ч '}{minutes} мин {seconds % 60} сек</span>;
}

function CastleTransfers({data, guildName, order, disabled}){
 const [recipient,setRecipient]=useState('');
 const [sector,setSector]=useState('');
 const offers=data.castle_offers||[];
 const holdings=data.castle_holdings||[];
 const canLead=data.can_lead_map??data.leader;
 const atWar=id=>data.wars.some(w=>w.status==='active'&&w.sides.flat().includes(id));
 const allies=data.treaties.filter(t=>t.kind==='alliance'&&t.status==='active'&&(!t.expires||t.expires>data.clock))
   .map(t=>t.guilds.find(id=>id!==data.guild_id)).filter(id=>id!=null&&!atWar(id));
 const available=holdings.filter(c=>!c.under_siege&&!offers.some(o=>o.sector===c.sector));
 const castle=available.find(c=>c.sector===sector);
 if(!offers.length&&(!canLead||!holdings.length))return null;
 return <section className="frontier-command-card" aria-label="Передача замков">
  <h3>Передача замков</h3>
  <p>Передать замок можно союзникам, когда обе гильдии вне войны. У получателя есть сутки на ответ. Земля остаётся у владельца.</p>
  {canLead&&holdings.length>0&&available.length===0&&!offers.length&&<p>Дождитесь окончания осады.</p>}
  {offers.map(o=>{
   const outgoing=o.from===data.guild_id;
   const canAccept=allies.includes(o.from)&&!atWar(data.guild_id);
   return <div key={o.id}>
    <p>{o.name} · {guildName(o.from)} → {guildName(o.to)} · до {attackTime(o.expires)}</p>
    {canLead&&<>
     {!outgoing&&<Button disabled={disabled||!canAccept} onClick={()=>order('accept_castle',{offer:o.id},
       'Принять замок '+o.name,'Ваша гильдия получит замок со всеми постройками и содержимым склада.')}>Принять замок</Button>}
     <Button variant="outline-secondary" disabled={disabled} onClick={()=>order('decline_castle',{offer:o.id},
       outgoing?'Отозвать предложение':'Отказаться от замка',o.name+' останется у владельца.')}>
       {outgoing?'Отозвать предложение':'Отказаться'}
     </Button>
    </>}
   </div>;
  })}
  {canLead&&available.length>0&&<>{atWar(data.guild_id)?<p>Сначала завершите войны вашей гильдии.</p>:
   !allies.length?<p>Для передачи нужен союзник вне войны.</p>:<>
    <div className="frontier-command-fields">
     <Select label="Замок для передачи" value={sector} onChange={setSector}>
      <option value="">Выберите замок</option>
      {available.map(c=><option key={c.sector} value={c.sector}>{c.name} · {c.sector}</option>)}
     </Select>
     <Select label="Союзная гильдия" value={recipient} onChange={setRecipient}>
      <option value="">Выберите союзника</option>
      {allies.map(id=><option key={id} value={id}>{guildName(id)}</option>)}
     </Select>
    </div>
    <Button disabled={disabled||!castle||recipient===''||!allies.includes(Number(recipient))}
     onClick={()=>order('offer_castle',{sector,guild:Number(recipient)},'Передать замок '+castle.name,
       'После согласия гильдии «'+guildName(Number(recipient))+'» ей перейдут замок, постройки и содержимое склада.')}>
     Предложить передачу
    </Button>
   </>}</>}
 </section>;
}

function IncomingAttacks({data,guildName,onOpen,polygon}){
 const attacks=Array.isArray(data.incoming_attacks)?[...data.incoming_attacks].sort((a,b)=>a.attack_at-b.attack_at):[];
 const hasBase=!data.bases||data.bases.some(base=>base.guild_id===data.guild_id);
 if(!attacks.length)return null;
 return <section className="frontier-incoming" aria-label="Входящие нападения">
  <h3>Входящие нападения <span aria-live="polite">· {attacks.length}</span></h3>
  <ul>{attacks.map(attack=>{
   const sector=data.sectors?.find(s=>s.id===attack.sector);
   const attendance = data.field_attendance?.find(row => row.id === attack.id);
   const count = attendance?.count ?? attack.defenders_joined;
   const manualSiege=attack.action==='siege';
   const canReinforce=data.can_manage&&hasBase&&!manualSiege&&canReinforceSector(data,attack.sector,sector);
   return <li key={attack.id} className="frontier-incoming-attack">
    <div>
     <h4>{attackTitles[attack.action]||'Нападение'} · {attack.label&&attack.label!==attack.sector?`${attack.label} (${attack.sector})`:attack.sector}</h4>
     <p>Нападающие: {attack.attacker_guild_id==null?'Местные войска':guildName(attack.attacker_guild_id)}.
      {' '}{manualSiege&&attack.attacker_guild_id!=null?'':attack.troops==null?'Численность неизвестна.':`Бойцов: ${n(attack.troops)}.`}</p>
     {attack.defender_guild_id!==data.guild_id&&<p>Защитник: {guildName(attack.defender_guild_id)}.</p>}
     <p className="frontier-incoming-time">Начало атаки <time dateTime={new Date(attack.attack_at*1000).toISOString()}>{attackTime(attack.attack_at)}</time>
      {Number.isFinite(data.clock) && <AttackCountdown deadline={attack.attack_at} clock={data.clock} frozen={polygon}/>}
     </p>
     {count != null && <p>Записались на защиту · {count}{attendance?.joined && ' · Вы участвуете'}</p>}
     {manualSiege&&attack.attacker_guild_id==null&&<p>До начала осады войдите в Обитель замка в игре. Оставьте защитника на земле у знамени. Если враги удержат донжон два раунда, замок падёт.</p>}
     {manualSiege&&attack.attacker_guild_id!=null&&<p>До начала осады войдите в Обитель замка. Защищают замок игроки и их боевые спутники.</p>}
    </div>
    <div className="frontier-incoming-actions">
     <Button variant="outline-secondary" onClick={()=>onOpen(attack,false)}>К сектору</Button>
     {canReinforce&&<Button onClick={()=>onOpen(attack,true)}>Усилить гарнизон</Button>}
    </div>
   </li>;
  })}</ul>
 </section>;
}

function formationQuote(data,commander,units,days){
 const leader=data.commanders?.find(c=>c.id===commander);
 const roster={...units};
 if(leader?.unit_id)roster[leader.unit_id]=Math.max(1,Number(units[leader.unit_id]||0));
 const selected=Object.entries(units).filter(([,v])=>Number(v)>0);
 const total={food:0,essence:0,gold:0};
 let load=0;
 for(const [id,count] of Object.entries(roster)){
  const cost=data.unit_costs?.[id];
  load+=Number(count)*(cost?.weight??1);
  for(const key of Object.keys(total))total[key]+=Math.round((cost?.daily[key]||0)*1e6)*Number(count);
 }
 const discount = leader?.upkeep_discount_percent ?? 0;
 const reserve = Object.fromEntries(['food','essence'].map(key => {
  const daily = Math.floor(total[key] * (100 - discount) / 100);
  return [key, Math.ceil(daily * Number(days)) / 1e6];
 }));
 const over=load>(leader?.capacity??Infinity);
 const short=Object.keys(reserve).some(key=>reserve[key]>(data.balances?.[key]??Infinity));
 const invalid=Object.entries(roster).some(([id,count])=>!Number.isInteger(Number(count))||count<0||Number(count)>(data.home_units[id]||0));
 const busy=commander==='player'&&data.armies.some(a=>a.commander_player!=null&&a.commander_player===data.player_id);
 return {load,capacity:leader?.capacity,discount,reserve,over,short,busy,invalid,disabled:!selected.length||over||short||invalid||busy||
  days===''||Number(days)<0||Number(days)>7||!leader};
}

function RecentArmyMarches({events,armies,viewReport}){
 const recent=[...(events||[])].reverse();
 const listed=new Set(armies.map(a=>a.id));
 const marches=[];
 for(const event of recent){
  if(event.title!=='Армия получила приказ'||listed.has(event.army))continue;
  listed.add(event.army);
  const outcome=recent.find(row=>row.at>=event.at&&(
    (row.army===event.army&&row.title==='Армия вернулась в поселение')||
    (row.battle&&row.losses&&Object.hasOwn(row.losses,event.army))
  ));
  marches.push({event,outcome});
  if(marches.length===6)break;
 }
 if(!marches.length)return null;
 return <details className="frontier-army-history" open>
  <summary>Недавние походы выбывших отрядов</summary>
  {marches.map(({event,outcome})=><div key={event.id} className="frontier-command-card">
   <strong>Отряд {event.army} → {locationName(event.target)}</strong>
   <p>Приказ отдан {when(event.at)}{outcome&&` · ${outcome.title}`}</p>
   {outcome?.battle&&<Button variant="outline-secondary" onClick={()=>viewReport(outcome.battle)}>Отчёт о бое</Button>}
  </div>)}
 </details>;
}

function PolygonTurn({battle, order, disabled}) {
 const {turn} = battle;
 const play = (action, target, label) => order('field_turn', {
   battle: battle.id, step: turn.step, action, target
 }, label, 'Бой за ' + battle.sector + ' · Раунд ' + turn.round);
 return <>
   <p>Раунд {turn.round} · Ход {turn.active} · {turn.hp}/{turn.max_hp} ОЗ</p>
   {turn.log.map((line, index) => <p key={index}>{line}</p>)}
   {turn.your_turn ? <div className="frontier-command-actions">
     {turn.targets.map(target => <Button key={target.id} disabled={disabled}
       onClick={() => play('attack', target.id, 'Атаковать ' + target.name)}>
       Атаковать {target.name} · {target.hp}/{target.max_hp} ОЗ
     </Button>)}
     <Button disabled={disabled} onClick={() => play('defend', undefined, 'Защищаться')}>Защищаться</Button>
   </div> : <p>Переключите управление на гильдию этого героя, чтобы сделать ход.</p>}
 </>;
}

export default function FrontierCommand({polygon=null,enabled=isFrontierObservationHost()}){
 const storageKey=polygon?`${key()}:${polygon.id}:${polygon.data.guild_id}`:key();
 const [liveData,setData]=useState(null),[tab,setTab]=useState('map'),[sector,setSector]=useState(''),[army,setArmy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[loading,setLoading]=useState(false);
 const data=polygon?polygon.data:liveData;
 const [isAdmin,setIsAdmin]=useState(false),[testConfirm,setTestConfirm]=useState(false),[testRunning,setTestRunning]=useState(false),[testResult,setTestResult]=useState(null),[testError,setTestError]=useState('');
 const [pending,setPending]=useState(()=>stored(storageKey)),[busy,setBusy]=useState(false),[report,setReport]=useState(null);
 const lastClock=useRef(data?.clock);
 useEffect(()=>{
  if(lastClock.current!==data?.clock){setNotice('');if(!pending)setError('');lastClock.current=data?.clock;}
 },[data?.clock,pending]);
 const [formFromMap,setFormFromMap]=useState(false);
 const [mapArmy,setMapArmy]=useState('');
 const [sectorFocus,setSectorFocus]=useState(null);
 const armyHeading=useRef(null),focusArmyHeading=useRef(false);
 const formation=useRef(null);
 const [name,setName]=useState(''),[commander,setCommander]=useState('player'),[units,setUnits]=useState({}),[days,setDays]=useState('2'),[action,setAction]=useState('capture'),[reserve,setReserve]=useState(null);
 const [purchase, setPurchase] = useState({resource: 'food', amount: '', escort: ''});
 const [supply, setSupply] = useState({resource: 'food', amount: '', escort: ''});
 const [availableOnly,setAvailableOnly]=useState(false);
 const [trade, setTrade] = useState({resource: 'food', amount: '', escort: ''});
 const [unitSale, setUnitSale] = useState('');
 const unitsForSale=data?.trade_units||{};
 const [sectorEscort,setSectorEscort]=useState(null);
 const [farmChoice,setFarmChoice]=useState(null);
 const [other,setOther]=useState(''),[contract,setContract]=useState('nap'),[objective,setObjective]=useState('sector'),[resource,setResource]=useState('food'),[amount,setAmount]=useState(''),[price,setPrice]=useState(''),[roadTo,setRoadTo]=useState('');
 const [peaceWar,setPeaceWar]=useState(''),[winner,setWinner]=useState('0'),[terms,setTerms]=useState([]),[termAsset,setTermAsset]=useState(''),[termOwner,setTermOwner]=useState('');
 const load=useCallback(async(quiet=false)=>{if(!quiet)setLoading(true);try{setData((await api.get('/frontier-strategy/state')).data);if(!quiet)setError('');}catch(e){if(e.response?.status===403){setData({available:false,reason:e.response?.data?.detail||'Для приказов нужно состоять в гильдии.'});if(!quiet)setError('');}else if(!quiet)setError(e.response?.status===404?'Стратегическая карта пока недоступна.':e.response?.data?.detail||'Не удалось получить состояние Диких Земель.');}finally{if(!quiet)setLoading(false);}},[]);
 useEffect(()=>{if(polygon||!enabled)return;load();if(isFrontierObservationHost())api.get('/player').then(r=>{const p=r.data?.data||r.data;setIsAdmin(p?.is_admin===true);}).catch(()=>{});const timer=setInterval(()=>load(true),15000);return()=>clearInterval(timer);},[load,polygon,enabled]);
 useEffect(()=>{
  if(tab==='armies'&&focusArmyHeading.current){
   focusArmyHeading.current=false;
   armyHeading.current?.focus();
  }
 },[tab]);
 useEffect(()=>{
  if(tab==='armies'&&formFromMap){
   formation.current?.scrollIntoView?.({block:'start'});
   formation.current?.querySelector('summary')?.focus({preventScroll:true});
  }
 },[tab,formFromMap]);
 if(!enabled)return null;
 const runTest=async()=>{setTestRunning(true);setTestResult(null);setTestError('');setError('');try{setTestResult((await api.post('/frontier-strategy/self-test',{}, {timeout:120000})).data);setTestConfirm(false);setError('');}catch(e){setTestError(e.response?.data?.detail||'Проверка не завершилась. Тестовые изменения откатываются сервером.');}finally{setTestRunning(false);}};
 const guild=id=>data?.guild_id===id?data.guild_name:data?.guilds?.find(g=>g.id===id)?.name||`Гильдия ${id}`;
 const selected=data?.sectors?.find(s=>s.id===sector),a=data?.armies?.find(a=>a.id===army),manage=data?.can_manage,leader=data?.can_lead_map??data?.leader;
 const proposal=(kind,args,title,details)=>{if(pending){setError('Сначала завершите открытое подтверждение.');return;}const request={kind,args,guild_id:data.guild_id,request_id:crypto.randomUUID(),title,details,uncertain:false};localStorage.setItem(storageKey,JSON.stringify(request));setPending(request);setError('');setNotice('');};
 const cancel=()=>{if(busy||pending?.uncertain)return;localStorage.removeItem(storageKey);setPending(null);};
 const send=async()=>{
  if(!pending||busy)return;
  setBusy(true);setError('');
  try{
   const {kind,args,guild_id,request_id}=pending;
   const request={kind,args,guild_id,request_id};
   const result=await (polygon?polygon.submit(request):api.post('/frontier-strategy/order',request));
   localStorage.removeItem(storageKey);setPending(null);setNotice(result.data.message);
   if(args.army)setArmy(args.army);
   if(kind==='buy')setPurchase(draft=>({...draft,amount:''}));
   if(kind==='supply')setSupply(draft=>({...draft,amount:''}));
   if(kind==='offer_trade'){setUnitSale('');setTrade(draft=>({...draft,amount:''}));setPrice('');}
   if(kind==='form_army'){
    setUnits({});setName('');
    if(result.data.id)setArmy(result.data.id);
    if(formFromMap){setFormFromMap(false);setTab('map');}
   }
   if(!polygon)await load(true);
  }catch(e){
   const uncertain=!e.response||e.response.status>=500;
   const saved={...pending,uncertain};
   setPending(saved);localStorage.setItem(storageKey,JSON.stringify(saved));
   const detail=e.response?.data?.detail;
   setError(typeof detail==='string'?detail:uncertain
     ?'Ответ не получен. Повтор использует сохранённый номер приказа.'
     :'Не удалось отправить приказ. Проверьте его параметры.');
  }finally{setBusy(false);}
 };
 const order=(kind,args,title,details='Обычные походы и разведка не расходуют далеоны.')=>proposal(kind,args,title,details);
 const viewReport=async id=>{try{setReport((await api.get(`/frontier-strategy/${polygon?`polygon/${polygon.id}/`:''}battles/${id}`)).data);}catch(e){setError(e.response?.data?.detail||'Отчёт недоступен.');}};
 const armies=data?.armies||[];
 const marchingCount=armies.filter(a=>a.status==='march').length;
 const stationary=armies.filter(a=>['idle','garrison','isolated'].includes(a.status));
 const canMarch=stationary.includes(a);
 const canJoin=a&&['idle','garrison'].includes(a.status);
 const accompanied=armies.find(troop=>troop.players?.includes(data.player_id));
 const isCommander=a?.commander_player!=null&&a.commander_player===data.player_id;
 const routesByArmy=new Map((data?.orders||[]).filter(o=>o.army).map(o=>[o.army,o]));
 for(const caravan of data?.caravans||[]){
  if(caravan.owner===data.guild_id&&caravan.escort&&caravan.status==='moving'){
   routesByArmy.set(caravan.escort,caravan);
  }
 }
 const armyRoute=routesByArmy.get(army);
 const completedBattles=new Set((data?.events||[]).filter(event=>event.winner!==undefined).map(event=>event.battle));
 const latestBattle=[...(data?.events||[])].reverse().find(event=>event.battle&&event.winner!==undefined);
 const openArmy=id=>{
  focusArmyHeading.current=true;
  setArmy(id);
  setFormFromMap(false);
  setSectorFocus(null);
  setTab('armies');
 };
 const quote=data?.available?formationQuote(data,commander,units,days):null;
 const options=data?.available&&sector?marchOptions(data,sector,selected):{moves:[]};
 const targetAction=options.moves.includes(action)?action:options.moves[0];
 const routeTo=(troop,destination)=>data.march_routes?.[troop?.at]?.[destination];
 const describeMarch=(troop,destination,kind)=>{
  const path=routeTo(troop,destination);
  const title=`Отряд ${troop.name||troop.id} · ${locationName(troop.at)} → ${destination}.`;
  const site=data.landmarks?.owned?.find(s=>s.sector_id===troop.at&&s.supplied);
  const siteWarning=site?` Проверьте гарнизон «${site.name}». Без снабжённого отряда бонус отключится.`:'';
  const expansionWarning=kind==='capture'&&ownSectors.length===10
    ? ' Это будет 11-й сектор. Если стихия потеряла 20% земель, нейтралы смогут совершать вылазки каждые 12 часов и нападать на поселение раз в сутки даже без замка. Проверьте гарнизон.'
    : '';
  const warning=siteWarning+expansionWarning;
  if(!path)return title+warning;
  const seconds=(path.length-1)*60;
  const target=data.sectors.find(cell=>cell.id===destination);
  const enemy=target?.owner;
  const duration=enemy!=null&&enemy!==data.guild_id&&kind!=='reinforce'?Math.max(seconds,600):seconds;
  const supplies=['food','essence'].filter(key=>troop.daily?.[key]>0).map(key=>`${resourceNames[key]} ${n((troop.supply?.[key]||0)/troop.daily[key])} сут.`);
  return `${title} Путь ${path.map(locationName).join(' → ')}. Ожидается ${attackTime(data.clock+duration)}. ${supplies.length?'Запас отряда · '+supplies.join(', '):''}${warning}`;
 };
 const armyOptions=<><option value="">Выберите отряд</option>{data?.armies?.map(a=><option key={a.id} value={a.id}>{a.name||a.id} · {locationName(a.at)} · {statuses[a.status]||a.status}</option>)}</>;
 const provisionOptions = <><option value="food">Провиант</option><option value="essence">Эссенция содержания</option></>;
 const escortOptions = <>
  <option value="">Без охраны</option>
  {stationary.filter(troop=>troop.at===`base:${data?.guild_id}`).map(troop=><option key={troop.id}
   value={troop.id}>{troop.name||troop.id}</option>)}
 </>;
 const purchaseCost = (data?.prices?.[purchase.resource] || 0) * Number(purchase.amount);
 const routeBlocked = data?.purchase_routes?.[purchase.escort ? 'escort' : 'direct'] === false;
 const resourceNames={...resources,...data?.resource_names};
 const resourceOptions=Object.entries(resourceNames).filter(([id])=>data?.tradable_resources?data.tradable_resources.includes(id):!['gold','daleons','influence'].includes(id)).map(([id,title])=><option key={id} value={id}>{title}</option>);
 const ownSectors=data?.sectors?.filter(s=>s.owner===data.guild_id)||[];
 const reserveValue=reserve?.sector===sector?reserve.value:(selected?.reserve_days??2);
 const sectorEscortValue=sectorEscort?.sector===sector?sectorEscort.value:(selected?.escort||'');
 const costText=(cost,multiplier=1)=>Object.entries(cost).map(([id,count])=>`${n(count*multiplier)} · ${resourceNames[id]||id}`).join(', ');
 const roadPrice=data?.prices?.road||{114:10,116:10,gold:1000};
 const outpostPrice=data?.prices?.outpost||{114:20,116:20,gold:5000};
 const farm=selected?.farm;
 const farmResource=farm?.resource||(farmChoice?.sector===sector?farmChoice.resource:'food');
 const nextFarmLevel=(farm?.level||0)+1;
 const nextFarm=data?.prices?.farms?.[nextFarmLevel];
 const farmTitle=value=>value==='essence'?'Источник эссенции':'Ферма';
 const activeWars=data?.wars?.filter(w=>w.status==='active')||[],war=activeWars.find(w=>w.id===peaceWar);
 const assetOptions=(data?.sectors||[]).filter(s=>war&&war.sides.flat().includes(s.owner)&&
   !(war.objective.kind==='sector'&&s.id===war.objective.sector))
   .map(s=>({id:'sector:'+s.id,kind:'sector',sector:s.id,name:s.id,owner:s.owner}));
 const addTerm=()=>{const asset=assetOptions.find(x=>x.id===termAsset);if(!asset||termOwner==='')return;const {id,...t}=asset;if(!terms.some(v=>v.kind===t.kind&&v.sector===t.sector&&v.castle_id===t.castle_id))setTerms([...terms,{...t,owner:Number(termOwner)}]);};
 const selectSector=id=>{setSector(id);setRoadTo('');setSectorFocus(null);};
 const openIncoming=(attack,reinforce)=>{
  setSector(attack.sector);setRoadTo('');setMapArmy('');setTab('map');setFormFromMap(false);
  setSectorFocus({sector:attack.sector,action:reinforce?'reinforce':''});
 };
 const renderSector=adjacent=>{
  if(!sector)return null;
  const neighbours=ownSectors.filter(s=>adjacent.includes(s.id)&&!(data.roads||[]).includes([sector,s.id].sort().join('|')));
  const roadTarget=neighbours.some(s=>s.id===roadTo)?roadTo:'';
  const ownedLandmark=data.landmarks?.owned?.find(site=>site.sector_id===sector);
  const landmark=ownedLandmark||data.landmarks?.catalogue?.find(site=>site.sector_id===sector);
  return <FrontierSectorActions key={sector} data={data} sectorId={sector} sector={selected} guildName={guild}
    armies={stationary.filter(a=>Object.values(a.units||{}).some(count=>count>0))} armyId={army}
    onArmy={setArmy} onInspectArmy={openArmy} order={order} disabled={busy||!!pending}
    onFormArmy={()=>{setFormFromMap(true);setTab('armies');}} onClose={()=>selectSector('')}
    requestedAction={sectorFocus?.sector===sector?sectorFocus:null}
    formatTime={when} formatArmy={locationName} describeMarch={describeMarch}>
    {landmark&&<LandmarkCard site={landmark} owned={!!ownedLandmark} clock={data.clock} active={!!ownedLandmark&&landmark.available&&data.landmarks.active.includes(landmark.type)} selected={data.landmarks.selected.includes(landmark.type)}/>}
    {Object.values(selected?.daily||{}).some(amount=>amount>0)&&<p className="frontier-sector-yield">
      <strong>Добыча за сутки</strong> <Cargo values={selected.daily}/>
    </p>}
    {selected?.features?.map(f=><p className="frontier-sector-feature" key={f.code||f.name}>
      {f.name}{f.sealed?' · вход запечатан':''}{f.kind==='castle'?` · ${f.owner===null?'Дикие Земли':guild(f.owner)}`:''}
    </p>)}
    {selected&&<details className="frontier-sector-details">
      <summary>{selected.owner===data.guild_id&&manage?'Резерв и постройки':'Сведения о секторе'}</summary>
      <p>Разведка {when(selected.observed_at)}. Аванпост {selected.outpost||0}/3.</p>
      {farm&&<p>{farmTitle(farm.resource)} · уровень {farm.level}/3.</p>}
      <p>Местный склад <Cargo values={selected.stock}/></p>
      {Object.keys(selected.defenders||{}).length>0&&<p>
        Защитники {Object.entries(selected.defenders).map(([id,count])=>`${data.unit_names[id]||id} × ${count}`).join(', ')}
      </p>}
      {manage&&selected.owner===data.guild_id&&<>
        <div className="frontier-command-fields">
          <NumberField label="Резерв провианта и эссенции, суток" value={reserveValue}
            onChange={value=>setReserve({sector,value})} max={14}/>
          <Select label="Охрана полуночного каравана" value={sectorEscortValue}
            onChange={value=>setSectorEscort({sector,value})}>
            <option value="">Без охраны</option>
            {stationary.filter(a=>a.at===sector).map(a=><option key={a.id} value={a.id}>{a.name||a.id}</option>)}
          </Select>
        </div>
        <div className="frontier-command-actions">
          <Button disabled={busy||!!pending||data.syncing} onClick={()=>order('sector_settings',
            {sector,reserve_days:Number(reserveValue),escort:sectorEscortValue},`Настроить гарнизон ${sector}`)}>
            Сохранить резерв и охрану
          </Button>
          {leader&&selected.outpost<3&&<Button disabled={busy||!!pending||data.syncing} onClick={()=>order('improve',
            {sector},`Улучшить аванпост ${sector}`,
            `Следующий уровень ${selected.outpost+1}. Стоимость — ${costText(outpostPrice,selected.outpost+1)}.`)}>
            Улучшить аванпост
          </Button>}
        </div>
        {leader&&selected.farmable&&data?.prices?.farms&&<div className="frontier-command-fields">
          {!farm&&<Select label="Хозяйство сектора" value={farmResource}
            onChange={value=>setFarmChoice({sector,resource:value})}>
            <option value="food">Ферма · провиант</option>
            <option value="essence">Источник эссенции снабжения</option>
          </Select>}
          {nextFarm&&<Button disabled={busy||!!pending||data.syncing||!!selected.battle}
            onClick={()=>order('develop_farm',{sector,resource:farmResource},
              `${farmTitle(farmResource)} · уровень ${nextFarmLevel} · ${sector}`,
              `Выпуск ${n(nextFarm[farmResource])} ${resourceNames[farmResource]} в сутки. Стоимость — ${costText(nextFarm.cost)}. Хозяйство заменяет природную добычу сектора.`)}>
            {farm?'Улучшить хозяйство':`Построить: ${farmTitle(farmResource)}`}
          </Button>}
          {farm&&<Button variant="outline-secondary" disabled={busy||!!pending||data.syncing||!!selected.battle}
            onClick={()=>order('dismantle_farm',{sector},`Разобрать хозяйство ${sector}`,
              'Хозяйство будет разобрано, природная добыча восстановится. Потраченные ресурсы не возвращаются.')}>Разобрать хозяйство</Button>}
        </div>}
        {leader&&!!neighbours.length&&<div className="frontier-command-fields">
          <Select label="Соседний сектор для дороги" value={roadTarget} onChange={setRoadTo}>
            <option value="">Выберите свой сектор</option>
            {neighbours.map(s=><option key={s.id} value={s.id}>{s.id}</option>)}
          </Select>
          <Button disabled={busy||!!pending||data.syncing||!roadTarget}
            onClick={()=>order('build_road',{from:sector,to:roadTarget},`Дорога ${sector} — ${roadTarget}`,
              `Стоимость — ${costText(roadPrice)}. Дорога снижает риск засады.`)}>Проложить дорогу</Button>
        </div>}
      </>}
    </details>}
  </FrontierSectorActions>;
 };
 return <ResourceNames.Provider value={resourceNames}><section className={`frontier-command frontier-workspace${tab==='map'?' frontier-workspace--map':''}`} aria-label="Приказы гильдии">
  <div className="frontier-command-heading">
    <div><h2>{data?.guild_name||(polygon?'Приказы тестовой гильдии':'Дикие Земли')}</h2>
      {data?.available&&<div className="frontier-workspace-totals">
        <span>Секторы <strong>{ownSectors.length}</strong></span>
        <span>Отряды <strong>{armies.length}</strong></span>
        {marchingCount>0&&<span>В походе <strong>{marchingCount}</strong></span>}
        {data.syncing&&<span>Готовится бой</span>}
      </div>}
    </div>
    {!polygon&&<button type="button" className="frontier-workspace-refresh" disabled={loading||busy}
      onClick={()=>load()}>{loading?'Загрузка…':'Обновить'}</button>}
  </div>
  {((error&&!pending)||notice)&&<div className="frontier-order-feedback">
   {error&&!pending&&<Alert variant="danger" role="alert">{error}</Alert>}
   {notice&&<Alert variant="success" role="status">{notice}</Alert>}
  </div>}
  {!data&&!error&&<p role="status">Собираем донесения…</p>}{data?.available===false&&<p className="frontier-note" role="status">{data.reason}</p>}
  {data?.available&&<>
    <details><summary>Когда нападают нейтралы</summary>
     <p>Нейтралы защищают свои земли с первого дня. Вылазки, засады и осады начинаются, когда гильдии вместе захватят хотя бы 20% земель этой стихии.</p>
    </details>
    {data.castle_offers?.length>0&&<Button variant="outline-secondary" onClick={()=>setTab('wars')}>
      Передача замков · {data.castle_offers.length}
    </Button>}
    <IncomingAttacks data={data} guildName={guild} onOpen={openIncoming} polygon={!!polygon}/>
    {data.landmarks?.active?.length > 0 && <details className="frontier-incoming">
      <summary>Бонусы владений · {data.landmarks.active.length}</summary>
      <ul>{data.landmarks.owned.filter(site => data.landmarks.active.includes(site.type) && site.available)
        .map(site => <li key={site.sector_id}><strong>{site.name} · {site.sector_id}</strong> {site.description}</li>)}</ul>
    </details>}
    {data.field_battles?.map(battle => <section key={battle.id} className="frontier-incoming" aria-label="Ручной бой">
      <h3>Ручной бой · {battle.sector}</h3>
      {battle.turn ? <PolygonTurn battle={battle} order={order} disabled={busy || !!pending}/> :
        <p>{battle.participating ? 'Вы участвуете. Продолжите бой в игровом чате.' : 'Герои сражаются за сектор.'}</p>}
      <Button variant="outline-secondary" onClick={()=>viewReport(battle.id)}>Отчёт о бое</Button>
    </section>)}
    {data.field_attendance?.length > 0 && <section className="frontier-incoming" aria-label="Явка героев">
      <h3>Участие в бою</h3>
      <p>Если с обеих сторон придёт хотя бы один герой, начнётся ручной бой. Иначе сразятся только армии.</p>
      <ul>{data.field_attendance.map(attack => {
        const label = attack.joined ? 'Отменить участие' : 'Записаться на бой';
        return <li key={attack.id} className="frontier-incoming-attack">
          <div>
            <h4>{attackTitles[attack.action]} · {attack.sector}</h4>
            <p>{attack.side === 'attacker' ? 'Атака' : 'Защита'} · Записались {attack.count}</p>
            <p>До {attackTime(attack.attack_at)}</p>
            {!attack.joined && attack.available === false && <p>{attack.reason||'Герой сейчас занят или ранен.'}</p>}
          </div>
          <Button disabled={busy || !!pending || (!attack.joined && attack.available === false)} onClick={() => order('field_attendance', {
            attack_id: attack.id, announced_at: attack.announced_at, join: !attack.joined
          }, label, attack.sector + ' · ' + attackTime(attack.attack_at))}>{label}</Button>
        </li>;
      })}</ul>
    </section>}
    <div className="frontier-command-tabs">
      {[
        ['map','Карта и разведка'],['armies','Армии'],...(data.landmarks?[['landmarks','Особые клетки']]:[]),['supply','Поставки и торговля'],
        ['wars','Войны и договоры'],['treasury','Казна'],['journal','Донесения']
      ].map(([id,title])=><button type="button" key={id} aria-pressed={tab===id}
        onClick={()=>{setTab(id);setMapArmy('');setSectorFocus(null);if(id!=='armies')setFormFromMap(false);setResource('food');setAmount('');}}>{title}</button>)}
    </div>
  </>}
  {tab==='map'&&<FrontierMap enabled={enabled} tactical strategy={data?.available?data:null} polygon={!!polygon}
    onPolygonColour={polygon?.submit} onStrategyChange={setData} activeSector={sector}
    onSector={data?.available?selectSector:null} renderSector={renderSector}
    activeArmy={army} focusArmy={mapArmy} focusSector={sectorFocus} onArmy={data?.available?openArmy:null}
    battle={latestBattle} onReport={viewReport}/>}
  {data?.available&&<>
  {tab==='landmarks'&&<FrontierLandmarks data={data} order={order} disabled={busy||!!pending}/>}
  {tab==='armies'&&<>
   <h3 ref={armyHeading} className="frontier-army-heading" tabIndex={-1}>Отряды гильдии</h3>
   {armies.length ? <ul className="frontier-army-list">
    {[...armies].sort((a,b)=>Number(b.status==='march')-Number(a.status==='march')).map(item=>{
     const route=routesByArmy.get(item.id);
     return <li key={item.id}>
      <button type="button" className="frontier-army-option" aria-pressed={army===item.id}
       onClick={()=>setArmy(item.id)}>
       <strong>{item.name||item.id}</strong>
       <span>{statuses[item.status]||item.status} · {locationName(item.at)}
        {route?.target&&` → ${locationName(route.target)}`}</span>
       <NextTransition route={route}/>
      </button>
     </li>;
    })}
   </ul> : <p>Действующих отрядов нет.</p>}
   {a&&<div className="frontier-command-card" aria-label="Сведения об отряде">
   <div className="frontier-command-heading"><h3>{a.name||a.id}</h3>
    <Button variant="outline-secondary" onClick={()=>{setSectorFocus(null);setMapArmy(a.id);setTab('map');}}>Показать на карте</Button>
   </div>
   {armyRoute?.path?.length>1&&<p>Оставшийся маршрут {armyRoute.path.slice(armyRoute.step).map(locationName).join(' → ')}</p>}
   {a.capacity!=null&&<p>Нагрузка {n(a.load)} / {n(a.capacity)}</p>}
   <p>{a.castle_supply?'Обеспечение замка без линии снабжения':a.connected?'Есть связь с базой':'Нет линии снабжения'} · Готовность {n(a.readiness*100)}%</p><p>{Object.entries(a.units).map(([id,count])=>`${data.unit_names[id]||id}: ${count}`).join(', ')}</p><p>Запас: <Cargo values={a.supply}/></p><p>Содержание за сутки: <Cargo values={a.daily}/>{a.upkeep_discount_percent > 0 && ` · Прагматик −${a.upkeep_discount_percent}%`}</p><p>Груз: <Cargo values={a.cargo}/></p><p>Индекс силы: {n(a.strength)}. Он не является вероятностью победы.</p>
   <p>Сопровождение: {(a.players||[]).map(id=>data.players.find(p=>p.id===id)?.name||id).join(', ')||'нет игроков'}{a.hero?` · герой ${a.hero.name}`:''}</p>
   {a.support&&<details><summary>Действующая поддержка армии</summary><p><AuraValues values={a.support}/></p>{a.support.class_bonuses?.map(row=><p key={row.class}><strong>{row.class} · {row.name}</strong><br/><AuraValues values={row.effects}/></p>)}<p>Готовность влияет на урон. В начале раунда лечение получает один наиболее раненый боец на сторону. В ручном бою для отряда лечение считается по здоровью одного бойца.</p></details>}
   {canMarch&&<div className="frontier-command-actions">{canJoin&&isCommander&&<span>Вы командуете этим отрядом.</span>}
    {canJoin&&!isCommander&&accompanied===a&&<Button onClick={()=>order('leave',{army},'Покинуть сопровождение')}>Покинуть отряд</Button>}
    {canJoin&&!isCommander&&!accompanied&&<Button onClick={()=>order('join',{army},'Присоединиться к армии')}>Сопровождать</Button>}
    {canJoin&&!isCommander&&accompanied&&accompanied!==a&&<span>Вы уже сопровождаете отряд «{accompanied.name||accompanied.id}».</span>}
    {manage&&<><Button onClick={()=>order('return',{army},'Вернуть отряд в поселение',
    data.landmarks?.owned?.some(site=>site.sector_id===a.at&&site.supplied)?'Без снабжённого гарнизона бонус особой клетки отключится.':'Отряд вернётся в домашний гарнизон.')}>Вернуть на базу</Button><Button disabled={a.status!=='idle'||a.at!==`base:${data.guild_id}`} onClick={()=>order('disband',{army},'Распустить отряд на базе')}>В домашний гарнизон</Button></>}</div>}
   {manage&&canMarch&&<>
    <div className="frontier-command-fields">
     <label>Целевой сектор<Form.Control value={sector} onChange={e=>setSector(e.target.value.toUpperCase().trim().replace(/^C/,'С'))}/></label>
     <Select label="Приказ" value={targetAction||''} onChange={setAction}>
      {!targetAction&&<option value="">Нет доступных приказов</option>}
      {options.moves.map(id=><option key={id} value={id}>{actions[id]}</option>)}
     </Select>
    </div>
    {options.reason&&<p>{options.reason}</p>}
    {targetAction&&data.march_routes&&!routeTo(a,sector)&&<p>Нет известного пути. Проверьте владения и право прохода.</p>}
    <Button disabled={!targetAction||(!!data.march_routes&&!routeTo(a,sector))} onClick={()=>order('move',{army,sector,action:targetAction},
      `${actions[targetAction]} ${sector}`,describeMarch(a,sector,targetAction))}>Отправить армию</Button>
   {canJoin&&ownSectors.some(cell=>cell.id===a.at)&&<div className="frontier-command-fields"><Select label="Груз с местного склада" value={resource} onChange={setResource}>{resourceOptions}</Select><NumberField label="Количество груза" value={amount} onChange={setAmount}/><Button onClick={()=>order('load_cargo',{army,cargo:{[resource]:Number(amount)}},'Погрузить местные ресурсы','Груз останется у армии до её возвращения.')}>Забрать груз</Button></div>}</>}
   </div>}
   <RecentArmyMarches events={data.events} armies={armies} viewReport={viewReport}/>
   {manage&&<details ref={formation} className="frontier-formation" open={formFromMap||!armies.length||undefined}><summary>Сформировать отряд из домашнего гарнизона</summary><div className="frontier-command-fields"><label>Название<Form.Control value={name} onChange={e=>setName(e.target.value)} maxLength={80}/></label><Select label="Командир" value={commander} onChange={setCommander}>{data.commanders.map(c=><option key={c.id} value={c.id}>{c.name} · вместимость {c.capacity}</option>)}</Select><NumberField label="Походный запас на суток" value={days} onChange={setDays} min={0} max={7} step={.25}/></div><div className="frontier-command-roster">{Object.entries(data.home_units).map(([id,count])=><NumberField key={id} label={`${data.unit_names[id]||id} · доступно ${count}${data.unit_costs?.[id]?' · вес '+n(data.unit_costs[id].weight):''}`} value={units[id]||''} onChange={v=>setUnits({...units,[id]:v})} max={count}/>)}</div>
    <div className="frontier-formation-quote" aria-live="polite">
     <strong>Нагрузка {n(quote.load)} / {n(quote.capacity)}</strong>
     {quote.over?<p role="alert">Превышение на {n(quote.load-quote.capacity)}. Уменьшите состав.</p>:<p>Свободно {n(quote.capacity-quote.load)}</p>}
     {quote.discount > 0 && <p>Прагматик снижает расход провианта и эссенции на {quote.discount}%.</p>}
     {data.unit_costs&&<p>Припасы на {days||0} сут. · Провиант {n(quote.reserve.food)} · Эссенция {n(quote.reserve.essence)}</p>}
     {data.balances&&<p>Останется в казне · Провиант {n(data.balances.food-quote.reserve.food)} · Эссенция {n(data.balances.essence-quote.reserve.essence)}</p>}
     {quote.invalid&&<p role="alert">Проверьте количество бойцов в гарнизоне.</p>}
     {quote.short&&<p role="alert">Недостаточно припасов.</p>}
     {quote.busy&&<p role="alert">Командир уже ведёт другой отряд.</p>}
    </div>
    <Button disabled={quote.disabled} onClick={()=>order('form_army',{name,commander,units:Object.fromEntries(Object.entries(units).filter(([,v])=>Number(v)>0).map(([id,v])=>[id,Number(v)])),days:Number(days)},'Сформировать отряд',`Состав: ${Object.entries(units).filter(([,v])=>Number(v)>0).map(([id,v])=>`${data.unit_names[id]||id}: ${v}`).join(', ')}. Запас на ${days} сут. · Провиант ${n(quote.reserve.food)}, эссенция ${n(quote.reserve.essence)}. Нагрузка ${n(quote.load)} / ${n(quote.capacity)}.`)}>Выделить бойцов и припасы</Button></details>}
   {!!data.class_support_catalogue?.length&&<details><summary>Поддержка всех классов</summary><p>Одинаковые ауры действуют один раз. В ручном бою атака, защита, шанс критического удара и сопротивление магии округляются до целого.</p>{data.class_support_catalogue.map(row=><p key={row.class}><strong>{row.class} · {row.name}</strong><br/><AuraValues values={row.effects}/></p>)}</details>}
   {!!data.t3_support_catalogue?.length&&<details><summary>Поддержка Т3 · {data.t3_support_catalogue.length} классов</summary>
     <p>Класс Т3 даёт ауру указанного предшественника. Если в армии уже есть эта аура, второй раз она не прибавляется.</p>
     {data.t3_support_catalogue.map(row=><p key={row.class}><strong>{row.class} · {row.parent}</strong><br/><AuraValues values={row.effects}/></p>)}
   </details>}
   {(data.hero_recovery||[]).map(h=><p key={h.hero}>Герой {h.hero} восстанавливается до {when(h.at)}.</p>)}<h3>Раненые</h3>{data.wounded.length?data.wounded.map(r=><p key={r.id}>{data.unit_names[r.unit]||r.unit}: {r.amount} · Возвращение в строй {when(r.ready_at)}</p>):<p>Раненых нет.</p>}
  </>}
  {tab==='supply'&&<>
   <h3>Караваны</h3>{data.caravans.length?data.caravans.map(c=><div className="frontier-command-card" key={c.id}><strong>{c.id} · {guild(c.owner)}</strong><p>{c.incoming_trade?'Ваша покупка':locationName(c.at)} → {locationName(c.target)} · {statuses[c.status]}
    {c.incoming_trade?c.eta&&` · Ожидается ${attackTime(c.eta)}`: ` · Переход: ${when(c.next)}`}</p><p>{c.troops&&Object.keys(c.troops).length>0?Object.entries(c.troops).map(([id,count])=>`${data.unit_names[id]||id} × ${n(count)}`).join(', '):<Cargo values={c.cargo}/>}</p><p>{c.escort?`Охрана: ${c.escort}`:'Без охраны'}</p>{manage&&!c.incoming_trade&&c.owner!==data.guild_id&&<Button disabled={!army} onClick={()=>order('intercept',{army,caravan:c.id},'Перехватить караван','Нужна война с его владельцем и наблюдение в секторе.')}>Перехватить выбранной армией</Button>}{manage&&c.owner===data.guild_id&&c.status==='held'&&<Button onClick={()=>order('reroute_caravan',{caravan:c.id},'Повторить поиск пути каравана')}>Продолжить доставку</Button>}</div>):<p>Караванов в наблюдении нет.</p>}
   {leader&&<>
    <h3>Закупка в Фаргосе</h3>
    <div className="frontier-command-fields">
     <Select label="Покупка" value={purchase.resource}
      onChange={resource=>setPurchase(draft=>({...draft,resource}))}>{provisionOptions}</Select>
     <NumberField label="Купить единиц" value={purchase.amount}
      onChange={amount=>setPurchase(draft=>({...draft,amount}))} min={1} max={1000000}/>
    </div>
    <Select label="Охрана закупки" value={purchase.escort}
     onChange={escort=>setPurchase(draft=>({...draft,escort}))}>{escortOptions}</Select>
    <p>Цена: {n(purchaseCost)} монет. Доставка физическим караваном.</p>
    {routeBlocked&&<p>Нет пути для доставки из Фаргоса. {purchase.escort&&data.purchase_routes.direct
      ? 'Охрана не может войти в Фаргос. Договоритесь о проходе или закажите доставку без охраны.'
      : 'Проверьте право прохода по пути к поселению.'}</p>}
    <Button disabled={routeBlocked||!Number.isInteger(Number(purchase.amount))||Number(purchase.amount)<1||Number(purchase.amount)>1000000||purchaseCost>(data.balances?.gold??Infinity)} onClick={()=>order('buy',{...purchase,amount:Number(purchase.amount)},'Купить с доставкой',
     `${n(purchaseCost)} монет из казны. Груз можно потерять по пути.`)}>Заказать поставку</Button>
   </>}
   {manage&&<>
    <h3>Снабжение армии</h3>
    <div className="frontier-command-fields">
     <Select label="Получатель" value={army} onChange={setArmy}>{armyOptions}</Select>
     <Select label="Отправить" value={supply.resource}
      onChange={resource=>setSupply(draft=>({...draft,resource}))}>{provisionOptions}</Select>
     <NumberField label="Единиц обеспечения" value={supply.amount}
      onChange={amount=>setSupply(draft=>({...draft,amount}))} min={1}/>
     <Select label="Охрана с базы" value={supply.escort}
      onChange={escort=>setSupply(draft=>({...draft,escort}))}>{escortOptions}</Select>
    </div>
    <Button disabled={!army||!Number.isInteger(Number(supply.amount))||Number(supply.amount)<=0||Number(supply.amount)>(data.balances?.[supply.resource]??Infinity)} onClick={()=>order('supply',{army,cargo:{[supply.resource]:Number(supply.amount)},escort:supply.escort},
     'Отправить обеспечение','Охрана действительно покидает базу. Нужен путь через свои или разрешённые сектора.')}>Отправить караван</Button>
   </>}
   {leader&&<>
    <h3>Торговое предложение гильдии</h3>
    <div className="frontier-command-fields">
     <Select label="Покупатель" value={other} onChange={setOther}><option value="">Выберите гильдию</option>
      {data.guilds.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
     </Select>
     {Object.keys(unitsForSale).length>0&&<Select label="Вид поставки" value={unitSale}
      onChange={unit=>{setUnitSale(unit);setTrade(draft=>({...draft,amount:''}));}}>
      <option value="">Ресурсы</option>
      {Object.entries(unitsForSale).map(([id,count])=><option key={id} value={id}>{data.unit_names[id]||id} · {n(count)} в гарнизоне</option>)}
     </Select>}
     {!unitSale&&<>
     {data.trade_stock&&<label><input type="checkbox" checked={availableOnly} onChange={e=>{
      setAvailableOnly(e.target.checked);
      if(e.target.checked&&!data.trade_stock[trade.resource]){
       const first=resourceOptions.find(option=>data.trade_stock[option.props.value]>0);
       setTrade(draft=>({...draft,resource:first?.props.value||''}));
      }
     }}/> Только товары в наличии</label>}
     <Select label="Товар" value={trade.resource}
      onChange={resource=>setTrade(draft=>({...draft,resource}))}>{resourceOptions.filter(option=>!availableOnly||data.trade_stock?.[option.props.value]>0)}</Select>
     {data.trade_stock&&<p>В наличии {n(data.trade_stock[trade.resource])}</p>}
     </>}
     <NumberField label={unitSale?'Бойцов':'Товар, единиц'} value={trade.amount}
      onChange={amount=>setTrade(draft=>({...draft,amount}))} min={1}/>
     <NumberField label="Общая цена, монет" value={price} onChange={setPrice} min={1}/>
    </div>
    <Select label="Охрана торговой поставки" value={trade.escort}
     onChange={escort=>setTrade(draft=>({...draft,escort}))}>{escortOptions}</Select>
    <Button disabled={other===''||!Number.isInteger(Number(trade.amount))||Number(trade.amount)<=0||Number(trade.amount)>(unitSale?unitsForSale[unitSale]||0:data.trade_stock?data.trade_stock[trade.resource]||0:Infinity)||!Number.isInteger(Number(price))||Number(price)<=0} onClick={()=>order('offer_trade',
     {...(unitSale?{unit:unitSale,escort:trade.escort}:trade),guild:Number(other),amount:Number(trade.amount),price:Number(price)},'Предложить торговую поставку',
     unitSale?'Бойцы резервируются на сутки. Покупатель платит при принятии. Бойцы прибудут в его гарнизон после доставки каравана.':'Товар резервируется на сутки. После принятия покупателем он отправится караваном.')}>Предложить сделку</Button>
   </>}
   {(data.trades||[]).map(t=><div key={t.id} className="frontier-command-card"><p>{guild(t.seller)} → {guild(t.buyer)}: {t.unit_name||resourceNames[t.resource]||t.resource} ×{n(t.amount)}, {n(t.price)} монет · {statuses[t.status]||t.status}</p>{leader&&t.status==='offered'&&<>{t.buyer===data.guild_id&&<Button onClick={()=>order('accept_trade',{trade:t.id},'Принять поставку',`Списать ${n(t.price)} монет. ${t.unit?'Бойцы прибудут в гарнизон':'Товар прибудет'} караваном.`)}>Принять</Button>}<Button onClick={()=>order('cancel_trade',{trade:t.id},'Отклонить или отменить поставку',t.unit?'Бойцы вернутся в гарнизон продавца.':'Зарезервированный товар вернётся продавцу.')}>Отменить</Button></>}</div>)}
  </>}
  {tab==='wars'&&<>
   <CastleTransfers data={data} guildName={guild} order={order} disabled={busy||!!pending||data.syncing}/>
   {leader&&<><div className="frontier-command-fields"><Select label="Другая гильдия" value={other} onChange={setOther}><option value="">Выберите гильдию</option>{data.guilds.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</Select><Select label="Договор" value={contract} onChange={setContract}>{Object.entries(treaties).filter(([id])=>id!=='truce').map(([id,title])=><option key={id} value={id}>{title}</option>)}</Select></div><Button disabled={other===''} onClick={()=>order('propose_treaty',{guild:Number(other),type:contract},`Предложить: ${treaties[contract]}`,'100 далеонов резервируются до принятия. При отказе или истечении срока возвращаются.')}>Предложить договор</Button>
   <h3>Объявление войны</h3><div className="frontier-command-fields"><label>Разведанный сектор цели<Form.Control value={sector} onChange={e=>setSector(e.target.value.toUpperCase())}/></label><Select label="Цель войны" value={objective} onChange={setObjective}><option value="sector">Удержание сектора</option><option value="castle">Захват замка в секторе</option></Select></div><Button disabled={other===''||!sector} variant="danger" onClick={()=>order('declare_war',{guild:Number(other),sector,objective},'Объявить войну','Оформление: 100 далеонов. Победы, набеги и удержание цели изменяют счёт до ±100.')}>Объявить войну</Button></>}
   <h3>Договоры</h3>{data.treaties.map(t=><div className="frontier-command-card" key={t.id}><strong>{treaties[t.kind]} · {t.guilds.map(guild).join(' / ')}</strong><p>{statuses[t.status]||t.status}{t.expires?` · До ${when(t.expires)}`:''}{t.break_until?` · Запрет атак до ${when(t.break_until)}`:''}</p>{leader&&t.status==='proposed'&&<>{t.proposer!==data.guild_id&&<Button onClick={()=>order('accept_treaty',{treaty:t.id},'Принять договор','Условия начнут действовать сразу после принятия.')}>Принять</Button>}<Button onClick={()=>order('reject_treaty',{treaty:t.id},'Отклонить предложение','Плата вернётся инициатору.')}>Отклонить</Button></>}{leader&&t.status==='active'&&t.kind!=='truce'&&<Button onClick={()=>order('break_treaty',{treaty:t.id},'Расторгнуть договор','После разрыва ненападения или союза атаки запрещены ещё трое суток.')}>Расторгнуть</Button>}</div>)}
   <h3>Войны</h3>{data.wars.map(w=><div key={w.id} className="frontier-command-card"><strong>{w.sides[0].map(guild).join(', ')} против {w.sides[1].map(guild).join(', ')}</strong><p>Цель: {w.objective.name||w.objective.sector} · {w.objective.kind==='castle'?'Замок':'Сектор'} · {statuses[w.status]}</p><div className="frontier-war-score" role="meter" aria-label="Счёт войны" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={w.score}><span style={{left:`${(w.score+100)/2}%`}}/></div><p>−100 ← <strong>{n(w.score)}</strong> → +100</p>{w.truce_until&&<p>Перемирие до {when(w.truce_until)}. {w.peace_kind==='negotiated'?'Владения переданы по согласованным условиям.':'Закреплён фактический контроль.'}</p>}{leader&&w.status==='active'&&!w.sides.flat().includes(data.guild_id)&&w.sides.flat().map(ally=><Button key={ally} onClick={()=>order('join_war',{war:w.id,ally},`Вступить в войну на стороне ${guild(ally)}`,'Нужен союз. Оформление: 100 далеонов; договоры с противником проверяются.')}>Поддержать {guild(ally)}</Button>)}</div>)}
   {leader&&activeWars.some(w=>w.sides.flat().includes(data.guild_id))&&<><h3>Досрочный мир</h3><p>Если цель войны — сектор, он переходит победителю. Замок остаётся у текущего владельца. Остальные владения добавляйте по договорённости. Нужны согласия глав обеих сторон и владельцев уступаемых земель. Оформление — 100 далеонов, при отказе резерв возвращается.</p><div className="frontier-command-fields"><Select label="Война для мира" value={peaceWar} onChange={id=>{setPeaceWar(id);setTerms([]);}}><option value="">Выберите войну</option>{activeWars.filter(w=>w.sides.flat().includes(data.guild_id)).map(w=><option key={w.id} value={w.id}>{w.objective.name||w.objective.sector} · счёт {n(w.score)}</option>)}</Select>{war&&<Select label="Победитель" value={winner} onChange={setWinner}>{war.sides.map((s,i)=><option key={i} value={i}>{guild(s[0])}</option>)}</Select>}</div>{war&&<><p>{war.objective.kind==='castle'?'Замок остаётся у владельца':('Передача сектора '+war.objective.sector+' → '+guild(war.sides[Number(winner)][0]))}.</p><div className="frontier-command-fields"><Select label="Дополнительное владение" value={termAsset} onChange={setTermAsset}><option value="">Выберите уступку или возврат</option>{assetOptions.map(t=><option key={t.id} value={t.id}>{t.name} · {guild(t.owner)}</option>)}</Select><Select label="Передать гильдии" value={termOwner} onChange={setTermOwner}><option value="">Получатель</option>{war.sides.flat().map(id=><option key={id} value={id}>{guild(id)}</option>)}</Select><Button onClick={addTerm}>Добавить условие</Button></div>{terms.map((t,i)=><p key={i}>{t.name} → {guild(t.owner)} <Button size="sm" onClick={()=>setTerms(terms.filter((_,j)=>j!==i))}>Убрать</Button></p>)}<Button onClick={()=>order('propose_peace',{war:peaceWar,winner:Number(winner),terms:terms.map(({kind,sector,castle_id,owner})=>({kind,sector,...(castle_id!==undefined?{castle_id}:{}),owner}))},'Предложить досрочный мир',`${war.objective.kind==='castle'?'Замок остаётся у владельца':'Цель → '+guild(war.sides[Number(winner)][0])}; дополнительных передач: ${terms.length}. Зарезервировать 100 далеонов.`)}>Отправить условия мира</Button></>}</>}
   {(data.peace_offers||[]).map(o=><div className="frontier-command-card" key={o.id}><h4>Условия мира · {statuses[o.status]||o.status}</h4>{o.terms.map((t,i)=><p key={i}>{t.mandatory?'Цель войны: ':''}{t.name||t.sector} → {guild(t.owner)}</p>)}<p>Согласились: {o.accepted.map(guild).join(', ')}. Требуются: {o.required.map(guild).join(', ')}. До {when(o.expires)}.</p>{leader&&o.status==='proposed'&&<>{o.required.includes(data.guild_id)&&!o.accepted.includes(data.guild_id)&&<Button onClick={()=>order('accept_peace',{offer:o.id},'Принять все условия мира','При последнем согласии передаются указанные секторы. Начинается перемирие на неделю.')}>Принять условия</Button>}<Button onClick={()=>order('reject_peace',{offer:o.id},'Отклонить условия мира','Война продолжится, резерв оформления вернётся инициатору.')}>Отклонить</Button></>}</div>)}
  </>}
  {tab==='treasury'&&(polygon?<div className="frontier-command-card">
   <h3>Казна тестовой гильдии</h3>
   <Cargo values={Object.fromEntries(['gold','daleons','food','essence'].map(resource=>[resource,data.account[resource]]))}/>
   <p>Влияние {n(data.influence)}.</p>
   <h3>Склад поселения</h3><Cargo values={data.storage}/>
  </div>:<FrontierEconomy full enabled={enabled}/>)}
  {tab==='journal'&&<><h3>Последние донесения</h3>{data.recruitment&&<p>Эссенция найма: {n(data.recruitment.current)} / {n(data.recruitment.capacity)}. Награды в резерве: {n(data.recruitment.pending_rewards)}. За победу — {n(data.recruitment.battle_reward_percent)}% стоимости погибших врагов; раненые и призванные не учитываются. Резерв поступает по мере освобождения места.</p>}{[...data.events].reverse().filter(e=>!completedBattles.has(e.battle)||e.winner!==undefined||e.recruitment_essence>0).map(e=><div key={e.id} className="frontier-command-card"><strong>{e.title}</strong><p>{when(e.at)}{e.sector?` · ${e.sector}`:''}{e.target?` → ${locationName(e.target)}`:''}{e.score!==undefined?` · Счёт ${n(e.score)}`:''}</p>{e.recruitment_essence>0&&<p>Эссенция найма за бой: +{n(e.recruitment_essence)}</p>}{e.cargo&&<p><Cargo values={Object.fromEntries(Object.entries(e.cargo).map(([k,v])=>[k,v/1e6]))}/></p>}{e.winner!==undefined&&<p>{e.winner===1?'Победили атакующие':e.winner===2?'Победили защитники':'Ничья'}
   {e.controller!==undefined&&` · Владелец ${e.controller===null?'Нейтралы':guild(e.controller)}`}</p>}
   {e.casualties&&<p>Атака · погибло {e.casualties[1].dead}, ранено {e.casualties[1].wounded}. Защита · погибло {e.casualties[2].dead}, ранено {e.casualties[2].wounded}.</p>}
   {e.battle&&(!e.recruitment_essence||!completedBattles.has(e.battle))&&<Button onClick={()=>viewReport(e.battle)}>Отчёт о бое</Button>}</div>)}</>}
  </>}
  {isAdmin&&<div className="frontier-command-card">
    <h3>Проверка администратора зеркала</h3>
    <p>Проверка приказов, автобоя, каравана и досрочного мира на временных гильдиях с полным откатом.</p>
    <Button disabled={testRunning} onClick={()=>{setTestError('');setTestConfirm(true);}}>
      {testRunning?'Проверяем…':'Проверить систему с откатом'}
    </Button>
    {testResult&&<>
      <p role="status">{testResult.status==='passed'&&testResult.rolled_back&&testResult.actor_unchanged
        ?'Проверка пройдена. Откат подтверждён.':'Проверка требует внимания.'}</p>
      {testResult.steps?.map((step,i)=><p key={i}>{step}</p>)}
    </>}
  </div>}
  <Modal className="frontier-operation-modal" backdropClassName="frontier-operation-backdrop" centered show={!!pending} onHide={cancel} backdrop="static"><Modal.Header closeButton={!busy&&!pending?.uncertain}><Modal.Title>{pending?.title}</Modal.Title></Modal.Header><Modal.Body><p>{pending?.details}</p>{pending?.uncertain&&<Alert variant="warning">Результат запроса пока неизвестен. Повторите подтверждение: номер приказа сохранён и повторное списание исключено.</Alert>}{error&&<Alert variant="danger">{error}</Alert>}</Modal.Body><Modal.Footer><Button disabled={busy||pending?.uncertain} onClick={cancel}>Отмена</Button><Button disabled={busy||!data?.available} onClick={send}>{busy?'Отправка…':'Подтвердить приказ'}</Button></Modal.Footer></Modal>
  <Modal className="frontier-operation-modal" backdropClassName="frontier-operation-backdrop" centered show={testConfirm} onHide={()=>!testRunning&&setTestConfirm(false)} backdrop="static"><Modal.Header closeButton={!testRunning}><Modal.Title>Проверить приказы зеркала</Modal.Title></Modal.Header><Modal.Body><p>Сервер создаст две временные гильдии и прогонит реальные обработчики. После проверки транзакция полностью откатывается. Персонаж и его ресурсы сохранятся.</p>{testError&&<Alert variant="danger">{testError}</Alert>}</Modal.Body><Modal.Footer><Button disabled={testRunning} onClick={()=>setTestConfirm(false)}>Отмена</Button><Button disabled={testRunning} onClick={runTest}>{testRunning?'Проверяем…':'Запустить проверку'}</Button></Modal.Footer></Modal>
  <FrontierBattleReport report={report} guildId={data?.guild_id} onHide={()=>setReport(null)}/>
 </section></ResourceNames.Provider>;
}
