import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import api from '../http/apiClient';
import GameDraftKeyboard from '../components/GameDraftKeyboard';
import {normalizeKeyboard} from '../utils/gameDraftProtocol';
import {mergeGameSnapshot,normalizeGameHistory} from '../utils/gameLiveHistory';
import './GameDraft.css';
import { dict_translator } from '../utils/Helpers';
import {CHARACTER_QUESTS_ROUTE, INVENTORY_ROUTE, NOT_AUTH_ROUTE} from '../utils/constants';

const freshId=()=>{
  if(window.crypto.randomUUID)return window.crypto.randomUUID();
  const b=window.crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
  const hex=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
};
const startupKeyboard=normalizeKeyboard({buttons:[[{action:{type:'text',label:'Где я'}},{action:{type:'text',label:'Персонаж'}}]]});
const IDLE_POLL_MS = 5000;
const REPLY_POLL_MS = 1000;
const REPLY_WINDOW_MS = 6000;
const HIDDEN_POLL_MS = 20000;

function messageText(message, start = 0) {
  const text = message?.text || '';
  if (message?.role !== 'bot' || !Array.isArray(message.emphasis) || !message.emphasis.length) {
    return text.slice(start);
  }
  const parts = [];
  let position = start;
  for (const span of message.emphasis) {
    const {offset, length, type} = span || {};
    if (!Number.isInteger(offset) || !Number.isInteger(length) ||
        offset < 0 || length < 1 || offset + length > text.length) {
      continue;
    }
    const left = Math.max(offset, start);
    const end = offset + length;
    if (left < position || end <= left) continue;
    const Tag = type === 'italic' ? 'em' : 'strong';
    parts.push(text.slice(position, left), <Tag key={left}>{text.slice(left, end)}</Tag>);
    position = end;
  }
  if (!parts.length) return text.slice(start);
  parts.push(text.slice(position));
  return parts;
}

function MessageImage({url,onLoad}){
  const element=useRef(null);
  const [src,setSrc]=useState(''),[failed,setFailed]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let blobUrl,started=false,stopped=false;
    const controller=new AbortController();
    const load=async()=>{
      if(started)return;started=true;
      try{
        const response=await api.get(url.replace(/^\/api/,''),{responseType:'blob',signal:controller.signal});
        if(!stopped){blobUrl=URL.createObjectURL(response.data);setSrc(blobUrl);}
      }catch(error){if(!stopped)setFailed(true);}
    };
    const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){load();observer.disconnect();}
    },{rootMargin:'200px'}):null;
    if(observer)observer.observe(element.current);else load();
    return()=>{stopped=true;controller.abort();observer?.disconnect();if(blobUrl)URL.revokeObjectURL(blobUrl);};
  },[url,attempt]);
  const retry=()=>{
    setFailed(false);
    setSrc('');
    setExpanded(false);
    setAttempt(value=>value+1);
  };
  const toggleLabel=expanded?'Свернуть иллюстрацию':'Увеличить иллюстрацию';
  return <div ref={element} className="game-live-image">{src?<button type="button" className="game-live-image-toggle" aria-label={toggleLabel} aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>
    <img className="game-draft-message__image" src={src} alt="Иллюстрация игрового события" onLoad={onLoad}
         onError={()=>{setSrc('');setFailed(true);}}/>
    <span>{expanded?'Свернуть':'Увеличить'}</span>
  </button>:failed?<div className="game-live-image-error">
    <span>Картинка недоступна</span>
    <button type="button" onClick={retry}>Повторить загрузку</button>
  </div>:<span>Загружаем иллюстрацию…</span>}</div>;
}

export default function GameLive({showCharacterLinks = false}){
  const [data,setData]=useState(null),[error,setError]=useState(''),[commandError,setCommandError]=useState(''),[text,setText]=useState('');
  const [pending,setPending]=useState(null),[retry,setRetry]=useState(null),[loading,setLoading]=useState(true);
  const [showHistory,setShowHistory]=useState(false),[clock,setClock]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[]);
  const log=useRef(null),sending=useRef(false),session=useRef(null),keepBottom=useRef(true);
  const production = ['adaliagame.ru', 'www.adaliagame.ru'].includes(window.location.hostname);
  const accessToken=localStorage.getItem('access_token');
  const authenticated=Boolean(accessToken);
  const snapshot = useRef(null), requestNumber = useRef(0), lastApplied = useRef(0);
  const applySnapshot = useCallback((response, number) => {
    if (number < lastApplied.current) return;
    lastApplied.current = number;
    const merged = mergeGameSnapshot(snapshot.current, response);
    snapshot.current = merged;
    setData(normalizeGameHistory(merged));
    setPending(merged.pending_command);
    setError('');
    setLoading(false);
  }, []);
  const refresh = useCallback(async signal => {
    const number = ++requestNumber.current;
    const cursor = snapshot.current?.cursor;
    const response = await api.get('/game/messages', {signal, ...(cursor && {params: {cursor}})});
    if (!signal.aborted) applySnapshot(response.data, number);
  }, [applySnapshot]);
  useEffect(()=>{
    snapshot.current=null;
    lastApplied.current=++requestNumber.current;
    sending.current=false;
    setData(null);
    setPending(null);
    setRetry(null);
    setText('');
    setError('');
    setCommandError('');
    setLoading(authenticated);
    if(!authenticated){session.current=null;return;}
    const controller=new AbortController();
    let timer, waitingForReply;
    let polling = false, refreshQueued = false;
    let nextRegistration = 0;
    const schedule = () => {
      clearTimeout(timer);
      const current = snapshot.current;
      const waiting = waitingForReply && Date.now() < waitingForReply.until &&
        (current?.pending_command?.status === 'running' || (current?.revision ?? '0') === waitingForReply.revision);
      if (!waiting) waitingForReply = null;
      const delay = document.hidden ? HIDDEN_POLL_MS : waiting ? REPLY_POLL_MS : IDLE_POLL_MS;
      timer = setTimeout(poll, delay);
    };
    const poll=async()=>{
      clearTimeout(timer);
      if (controller.signal.aborted) return;
      if (polling) {
        refreshQueued = true;
        return;
      }
      polling = true;
      if (Date.now() >= nextRegistration) {
        nextRegistration = Date.now() + 5 * 60 * 1000;
        Promise.resolve(api.post('/game/session', null, {signal: controller.signal}))
          .then(() => { nextRegistration = Date.now() + 6 * 60 * 60 * 1000; })
          .catch(() => {}); // History remains readable while enrollment is retried.
      }
      try{await refresh(controller.signal);}catch(e){if(!controller.signal.aborted&&e.code!=='ERR_CANCELED'){
        setLoading(false);
        setError(e.response?.status===404?'Игровой чат ещё не включён на сервере.':e.response?.status===401?'Войдите в приложение заново по ссылке из бота.':'Не удалось получить сообщения. Повторим подключение автоматически.');
      }}
      polling = false;
      if (controller.signal.aborted) return;
      const refreshAgain = refreshQueued && !document.hidden;
      refreshQueued = false;
      if (refreshAgain) void poll();
      else schedule();
    };
    session.current = {
      signal: controller.signal,
      refreshAfterCommand(revision) {
        waitingForReply = {revision, until: Date.now() + REPLY_WINDOW_MS};
        void poll();
      },
    };
    const onVisibilityChange = () => {
      if (!document.hidden) void poll();
      else if (!polling) schedule();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  },[accessToken,authenticated,refresh]); // One polling loop per authenticated session.
  const scrollBottom=()=>{if(log.current&&keepBottom.current)log.current.scrollTop=log.current.scrollHeight;};
  useEffect(scrollBottom,[data]);
  const deliver=async(body)=>{
    const channel=session.current;
    const signal=channel?.signal;
    if(!signal||signal.aborted||sending.current)return;
    const revision=snapshot.current?.revision ?? '0';
    sending.current=true;setCommandError('');setPending({request_id:body.request_id,status:'running'});keepBottom.current=true;
    try{
      await api.post('/game/commands',body,{timeout:20000,signal});
      if(signal.aborted)return;
      setRetry(null);setText('');
      channel.refreshAfterCommand(revision);
    }catch(e){
      if(signal.aborted)return;
      if(e.response&&[400,401,403,409,422].includes(e.response.status)){
        setCommandError(typeof e.response.data?.detail==='string'?e.response.data.detail:'Команда не принята. Обновите сообщения.');
        setPending(null);setRetry(null);
      }else{
        setRetry(body);setPending({request_id:body.request_id,status:'unknown'});
        setCommandError('Ответ не получен. Проверка отправит тот же идентификатор запроса и не выполнит команду второй раз.');
      }
    }finally{if(!signal.aborted)sending.current=false;}
  };
  const send=(command,revision,label,payload,sourceId)=>{
    if(!command?.trim()||pending||retry||sending.current)return;
    // A plain VK text button is also a valid typed command. If an old worker
    // dated its latest keyboard before the input, the API still identifies
    // an earlier keyboard. Preserve payload provenance; send only the current
    // plain text action through the ordinary text-command path in this case.
    const source=data?.messages.find(message=>message.id===sourceId);
    const expectedSource=source?.keyboard?.inline?data?.revision:data?.keyboard_source;
    const legacyText=source&&data.legacySources.includes(sourceId)&&sourceId!==expectedSource&&!payload;
    deliver({request_id:freshId(),text:command.trim(),revision:data?.revision||'0',source_message_id:legacyText?null:sourceId||null});
  };
  const acknowledge=async()=>{
    const signal=session.current?.signal;
    if(!signal||signal.aborted)return;
    if(!window.confirm('Вы проверили сообщения и состояние персонажа? Это разрешит новые команды, прежняя команда повторяться не будет.'))return;
    try {
      const response = await api.post(`/game/commands/${pending.request_id}/acknowledge`, {checked:true}, {signal});
      if(signal.aborted)return;
      applySnapshot(response.data, ++requestNumber.current);
      setRetry(null);
      setCommandError('');
    }
    catch(e){if(!signal.aborted)setCommandError('Не удалось подтвердить проверку результата.');}
  };
  const player=data?.player;
  const messages=data?.messages || [];
  const currentMessage=messages.find(message=>message.id===data?.displayMessageId);
  const currentKeyboard=currentMessage?.keyboard?normalizeKeyboard(currentMessage.keyboard):null;
  const replyKeyboard = data?.displayKeyboard ? normalizeKeyboard(data.displayKeyboard) : startupKeyboard;
  const activeKeyboard = currentKeyboard?.inline ? currentKeyboard : replyKeyboard;
  const hasRefresh = (!currentKeyboard?.inline || currentMessage.id === data?.displayRevision) &&
      activeKeyboard.rows.some(row => row.some(button =>
          button.kind === 'command' && button.command?.trim().toLocaleLowerCase('ru') === 'где я'));
  const lastBot=[...messages].reverse().find(message=>message.role==='bot');
  const gameplayReply=[...messages].reverse().find(message=>message.role==='bot'&&!message.passive_notice);
  const restMatch=gameplayReply?.text?.match(/Вы начинаете отдых \((\d+) секунд\)/);
  const restLeft=restMatch?Math.max(0,Math.ceil((Number(gameplayReply.time)+Number(restMatch[1])*1000-clock)/1000)):0;
  const battle=player?.in_fight?[...messages].reverse().find(message=>message.role==='bot'&&/Текущий ход:|Свободных очков действий:/.test(message.text)):null;
  const battleAP=battle?.text.match(/🏃\s*(\d+)|Свободных очков действий:\s*(\d+)/);
  const combat=player?.in_fight?player?.combat:null;
  const actionPoints=combat?.current_action_points??(battleAP?Number(battleAP[1]??battleAP[2]):null);
  const warnings=battle?.text.split('\n').filter(line=>/◈|⚠️/.test(line)) || [];
  const statusIndex=battle?.text.search(/Текущий ход:|Команда 2:/) ?? -1;
  const battleState=messageText(battle, Math.max(0,statusIndex));
  const inlinePrompt = battleState && currentKeyboard?.inline && currentMessage.id !== battle.id &&
    currentMessage.id === data?.displayRevision ? messageText(currentMessage) : null;
  const turnLog=battle && statusIndex>0?battle.text.slice(0,statusIndex).trim():'';
  const health=Number(combat?.current_health??player?.current_health)||0,maxHealth=Number(combat?.max_health??player?.max_health)||1;
  return <section className="game-draft game-live-mobile" aria-labelledby="game-live-title">
    <header className="game-draft-heading"><div><h1 id="game-live-title">Игровой чат</h1></div>
      {authenticated&&showCharacterLinks&&<nav className="game-live-links" aria-label="Разделы персонажа">
        <Link className="game-draft-app-link" to={CHARACTER_QUESTS_ROUTE}>Квесты</Link>
        <Link className="game-draft-app-link" to={INVENTORY_ROUTE}>К рюкзаку</Link>
      </nav>}
    </header>
    {!authenticated?<div className="game-draft-banner"><strong>Войдите в приложение</strong><Link to={NOT_AUTH_ROUTE}>Как получить ссылку для входа</Link></div>:<>
      <div className="game-draft-banner" role="status"><strong>{pending?.status==='running'?'Бот выполняет команду':data?(production?'Подключено к боту основы':'Подключено к боту зеркала'):'Подключаемся к боту'}</strong><span className="game-live-environment">{production ? 'Основа' : 'Зеркало'} · те же команды и действия, что в боте.</span></div>
      {error&&<div className="game-live-error" role="alert">{error}</div>}
      {(commandError||retry)&&<div className="game-live-error" role="alert">{commandError}{retry&&<button type="button" className="game-draft-action" disabled={sending.current} onClick={()=>deliver(retry)}>Проверить отправку</button>}</div>}
      {pending?.status==='unknown'&&!retry&&<div className="game-live-error" role="alert">Результат предыдущей команды требует проверки. Посмотрите сообщения и персонажа перед продолжением.<button type="button" className="game-draft-action" onClick={acknowledge}>Проверено: продолжить</button></div>}
      <div className="game-draft-layout"><aside className="game-draft-side"><div className="game-draft-hero"><span className="game-draft-hero__crest" aria-hidden="true">А</span><div><h2>{player?.name?<em>{player.name}</em>:'Ваш персонаж'}</h2><span>{player?`Уровень ${player.level}`:'Загружаем данные'}</span></div></div>
        <div className="game-draft-stats"><span>Здоровье <strong>{health}/{maxHealth}</strong></span><span>Монеты <strong>{player?.money??'—'}</strong></span></div>
        <div className="game-draft-health" role="progressbar" aria-label="Здоровье персонажа" aria-valuenow={Math.max(0,health)} aria-valuemin={0} aria-valuemax={maxHealth}><span style={{width:`${Math.max(0,Math.min(100,health/maxHealth*100))}%`}}/></div>
        <p className="game-draft-location">{dict_translator[player?.location] || player?.location}</p>{player?.in_fight&&<p className="game-draft-enemy">Вы в бою</p>}
      </aside><div className="game-draft-chat"><div className="game-draft-chat__heading"><span>{player?.in_fight?'Бой':'Сейчас'}</span><button className="game-history-toggle" type="button" aria-expanded={showHistory} onClick={()=>setShowHistory(value=>!value)}>{showHistory?'К текущему событию':'История сообщений'}</button></div>
        {combat?.trial?.length > 0 && <details className="game-trial" open>
          <summary>{combat.trial[0]} · {combat.trial[1]}</summary>
          <div>{combat.trial.slice(2).map((line, index) => <p key={index}>{line}</p>)}</div>
        </details>}
        {!showHistory&&<section className="game-current-state" aria-label="Текущая ситуация">
          <div className="game-current-vitals"><strong>❤️ {health}/{maxHealth}</strong>{actionPoints!==null&&<strong>🏃 {actionPoints} ОД</strong>}{combat?.active_magic_slots!=null&&<strong>🔹 {combat.active_magic_slots} ОЗ</strong>}<em>{player?.name}</em></div>
          {restLeft>0&&<p role="status">Отдых · осталось {restLeft} сек.</p>}
          {warnings.map((warning,index)=><p key={index} className="game-current-warning">{warning}</p>)}
          {currentMessage?.image_url&&!player?.in_fight&&<MessageImage key={currentMessage.image_url} url={currentMessage.image_url}/>}
          <p className="game-current-text">{battleState || messageText(currentMessage) || (loading?'Загружаем ситуацию…':'Нажмите «Где я», чтобы обновить ситуацию.')}</p>
          {turnLog&&<details className="game-turn-log"><summary>События хода</summary><p className="game-current-text">{turnLog}</p></details>}
          {inlinePrompt&&<p className="game-current-text game-latest-reply">{inlinePrompt}</p>}
          {lastBot&&lastBot.id!==currentMessage?.id&&lastBot.id!==battle?.id&&<p className="game-current-text game-latest-reply">{messageText(lastBot)}</p>}
          {currentKeyboard?.inline&&<GameDraftKeyboard spellbook={data?.player?.spells} keyboard={currentKeyboard} revision={data?.revision} sourceId={currentMessage.id} disabled={!!pending||!!retry||currentMessage.id!==data?.displayRevision} onCommand={send}/>}
        </section>}
        <div hidden={!showHistory} ref={log} className="game-draft-log" role="log" aria-label="Сообщения бота" aria-live="polite" aria-relevant="additions" onScroll={()=>{keepBottom.current=log.current.scrollHeight-log.current.scrollTop-log.current.clientHeight<60;}}>
          {loading&&<p>Загружаем сообщения…</p>}{data&&!data.messages.length&&<p>Начните с «Где я», чтобы получить текущую локацию и клавиатуру бота.</p>}
          {data?.messages.map(message=><article className={`game-draft-message game-draft-message--${message.role}`} key={message.id}><div className="game-draft-message__meta"><strong>{message.role==='user'?'Вы':'Адалия'}</strong><time dateTime={new Date(message.time).toISOString()}>{new Date(message.time).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</time></div>
            {message.image_url&&<MessageImage key={message.image_url} url={message.image_url} onLoad={scrollBottom}/>}<p>{messageText(message)}</p>
            {message.keyboard&&normalizeKeyboard(message.keyboard).inline&&<GameDraftKeyboard spellbook={data?.player?.spells} keyboard={normalizeKeyboard(message.keyboard)} revision={data.revision} sourceId={message.id} disabled={!!pending||!!retry||message.id!==data.displayRevision} onCommand={send}/>}
          </article>)}
        </div><div className="game-draft-controls"><div className="game-controls-heading"><span>Действия бота</span>{!hasRefresh&&<button type="button" className="game-history-toggle" disabled={!data||!!pending||!!retry} onClick={()=>send('Где я')}>Обновить ситуацию</button>}</div>{!currentKeyboard?.inline&&<GameDraftKeyboard spellbook={data?.player?.spells} compactCosts={!!player?.in_fight} keyboard={replyKeyboard} revision={data?.revision} sourceId={data?.displayKeyboardSource} disabled={!data||!!pending||!!retry} onCommand={send}/>}
          <details className="game-manual-command" open={!!text}><summary>Ввести команду вручную</summary><form className="game-draft-composer" onSubmit={e=>{e.preventDefault();send(text);}}><label className="visually-hidden" htmlFor="game-live-command">Команда боту</label><input id="game-live-command" value={text} maxLength={500} disabled={!data||!!pending||!!retry} autoComplete="off" placeholder="Введите команду боту…" onChange={e=>setText(e.target.value)}/><button type="submit" disabled={!data||!!pending||!!retry||!text.trim()}>Отправить</button></form></details>
        </div></div></div>
    </>}
  </section>;
}
