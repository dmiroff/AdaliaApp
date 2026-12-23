import React,{useEffect,useState} from 'react';
import api from '../http/apiClient';
import {spellElement,groupOrder,moveSpell,preparedSpellBook} from '../utils/spellBook';
import SpellLoadouts from './SpellLoadouts';
import SpellSortList from './SpellSortList';
import './SpellBook.css';

export default function SpellBook({spells={},onSaved,renderSpell}) {
 const initial=preparedSpellBook(spells);
 const [book,setBook]=useState(initial),[order,setOrder]=useState(Object.keys(initial)),[saved,setSaved]=useState(Object.keys(initial));
 const [busy,setBusy]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [showLoadouts,setShowLoadouts]=useState(false);
 const [loadoutsBusy,setLoadoutsBusy]=useState(false);
 const locked=busy||loadoutsBusy;
 const accept=data=>{const prepared=preparedSpellBook(data.prepared_magic);setBook(prepared);const keys=Array.isArray(data.order) ? data.order : Object.keys(prepared);setOrder(keys);setSaved(keys);setReady(true);};
 useEffect(()=>{
  const controller=new AbortController();
  api.get('/player/spells',{signal:controller.signal}).then(response=>{if(!controller.signal.aborted)accept(response.data);}).catch(e=>{if(!controller.signal.aborted)setError('Не удалось загрузить порядок заклинаний. Нажмите «Обновить список».');});
  return()=>controller.abort();
 },[]);
 const reload=async()=>{setBusy(true);setError('');try{accept((await api.get('/player/spells')).data);}catch{setError('Не удалось загрузить заклинания. Попробуйте ещё раз.');}finally{setBusy(false);}};
 const dirty=JSON.stringify(order)!==JSON.stringify(saved);
 const change=(key,index)=>{setOrder(current=>moveSpell(current,key,index));setNotice('');};
 const save=async()=>{
  if(!ready||locked)return;setBusy(true);setError('');setNotice('');
  try{
   const data=(await api.post('/player/spells/order',{order})).data;
   accept(data);onSaved?.(data.prepared_magic);setNotice('Порядок сохранён. Он применяется к выбору заклинаний в бою, в том числе в боте.');
  }catch(e){setError(e.response?.data?.detail||'Не удалось сохранить порядок. Повторное сохранение безопасно.');}
  finally{setBusy(false);}
 };
 return <section className="spell-book" aria-label="Книга заклинаний">
  <div className="spell-book-tools">
   <button type="button" aria-expanded={showLoadouts} disabled={loadoutsBusy}
    onClick={()=>setShowLoadouts(value=>!value)}>Сохранённые наборы</button>
  </div>
  {showLoadouts && <SpellLoadouts activeOrder={ready ? order : []} disabled={busy}
   onBusyChange={setLoadoutsBusy} onRestored={data=>{
   accept(data);onSaved?.(data.prepared_magic);setError('');setNotice('');
  }}/>}
  {showLoadouts && <h3 className="spell-book-heading">Текущие заклинания</h3>}
  <p>Перетащите карточку за ручку или выберите её позицию.</p>
  <div className="spell-book-tools">
   <button type="button" disabled={locked||!ready||!order.length} onClick={()=>{setOrder(groupOrder(order,book));setNotice('');}}>По стихиям</button>
   <button type="button" disabled={locked||!dirty} onClick={()=>{setOrder(saved);setNotice('');}}>Отменить изменения</button>
   <button type="button" disabled={locked||!dirty||!ready} onClick={save}>{busy?'Сохранение…':'Сохранить порядок'}</button>
   <button type="button" disabled={locked} onClick={reload}>Обновить список</button>
  </div>
  {error&&<p role="alert" className="spell-book-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {!ready&&!error&&<p role="status">Загрузка заклинаний…</p>}
  {ready&&!order.length&&<p>Подготовленных заклинаний пока нет.</p>}
  <SpellSortList order={order} disabled={!ready||locked}
    elementOf={key=>spellElement(book[key])} onMove={change}
    renderSpell={key=>renderSpell ? renderSpell(key,book[key]) : <h3>{book[key]?.name||key}</h3>}/>
 </section>;
}
