import React from 'react';
import {createRoot} from 'react-dom/client';
import {act,Simulate} from 'react-dom/test-utils';
import PlayerEvents from './PlayerEvents';
import api from '../http/apiClient';

jest.mock('../http/apiClient',()=>({__esModule:true,default:{get:jest.fn(),post:jest.fn()}}));
const event=(id,extra={})=>({id,host_id:1,host_name:'Host',title:`Event ${id}`,rules:'Rules',tie_rule:'Rule',status:'open',starts_at:Date.now()/1000-60,ends_at:Date.now()/1000+86400,prizes:[100],participation_gold:0,escrow:100,limit:20,conditions:[],participants:{},leaderboard:[],history:[],...extra});
const list=(events=[event('A'),event('B')])=>({data:{player_id:1,money:10000,events}});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
let root,container,unmounted;
const button=text=>[...container.querySelectorAll('button')].find(node=>node.textContent===text);
const click=async node=>act(async()=>Simulate.click(node));
const select=async id=>click([...container.querySelectorAll('.player-event-card')].find(node=>node.textContent.startsWith(`Event ${id}`)));
const render=async()=>act(async()=>root.render(<PlayerEvents/>));
beforeEach(()=>{
  jest.clearAllMocks();jest.useFakeTimers();unmounted=false;
  container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
  api.get.mockImplementation(path=>Promise.resolve(path==='/player-events'?list():{data:event(path.split('/').pop())}));
});
afterEach(async()=>{if(!unmounted)await act(async()=>root.unmount());container.remove();jest.clearAllTimers();jest.useRealTimers();});

test('B stays selected and receives the action when B detail completes before old A detail',async()=>{
  const a=deferred(),b=deferred();api.get.mockImplementation(path=>path==='/player-events'?Promise.resolve(list()):path.endsWith('/A')?a.promise:b.promise);
  await render();await select('A');
  await act(async()=>Simulate.change(container.querySelector('.player-event-detail input'),{target:{value:'999'}}));
  await select('B');await act(async()=>b.resolve({data:event('B')}));
  expect(container.querySelector('.player-event-detail h2').textContent).toBe('Event B');
  expect(container.querySelector('.player-event-detail input').value).toBe('');
  await act(async()=>a.resolve({data:event('A',{title:'Late A'})}));
  expect(container.querySelector('.player-event-detail h2').textContent).toBe('Event B');
  api.post.mockResolvedValue({data:event('B',{status:'active'})});await click(button('Начать ивент'));
  expect(api.post).toHaveBeenCalledWith('/player-events/B/start',expect.objectContaining({request_id:expect.any(String)}));
});

test('a newer manual refresh wins over an older poll detail and its error/loading state',async()=>{
  await render();await select('A');const old=deferred(),fresh=deferred();let count=0;
  api.get.mockImplementation(path=>path==='/player-events'?Promise.resolve(list()):(++count===1?old.promise:fresh.promise));
  await act(async()=>jest.advanceTimersByTime(15000));await click(button('Обновить'));
  await act(async()=>fresh.resolve({data:event('A',{title:'Fresh manual'})}));
  expect(container.querySelector('.player-event-detail h2').textContent).toBe('Fresh manual');
  await act(async()=>old.reject(new Error('old poll failed')));
  expect(container.querySelector('.player-event-detail h2').textContent).toBe('Fresh manual');
  expect(container.querySelector('[role=alert]')).toBeNull();expect(container.textContent).not.toContain('Загрузка ивентов…');
});

test('a response already in flight before a mutation cannot undo its result',async()=>{
  await render();await select('A');const old=deferred();let first=true,current=event('A');
  api.get.mockImplementation(path=>path==='/player-events'?Promise.resolve(list([current,event('B')])):first?(first=false,old.promise):Promise.resolve({data:current}));
  await act(async()=>jest.advanceTimersByTime(15000));
  api.post.mockImplementation(()=>{current=event('A',{status:'active',title:'Started A'});return Promise.resolve({data:current});});
  await click(button('Начать ивент'));expect(container.querySelector('.player-event-detail').textContent).toContain('Идёт');
  await act(async()=>old.resolve({data:event('A',{title:'Stale open'})}));
  expect(container.querySelector('.player-event-detail h2').textContent).toBe('Started A');expect(button('Начать ивент')).toBeUndefined();
});

test('changing the closed filter prevents an old list from replacing the new list',async()=>{
  await render();const old=deferred(),latest=deferred();api.get.mockImplementation((path,config)=>config.params.closed?latest.promise:old.promise);
  await click(button('Обновить'));
  await act(async()=>Simulate.change(container.querySelector('input[type=checkbox]'),{target:{checked:true}}));
  await act(async()=>latest.resolve(list([event('C',{status:'finished'})])));
  await act(async()=>old.resolve(list([event('A')])));
  expect(container.querySelector('.player-event-card').textContent).toContain('Event C');expect(container.textContent).not.toContain('Event A');
});

test('an initial request resolved after unmount neither continues detail reads nor performs actions',async()=>{
  const initial=deferred();api.get.mockReturnValue(initial.promise);await render();await act(async()=>root.unmount());unmounted=true;
  await act(async()=>initial.resolve(list()));expect(api.get).toHaveBeenCalledTimes(1);expect(api.post).not.toHaveBeenCalled();
});

test('a list refresh does not select an event or replace the current organizer draft',async()=>{
  await render();await select('B');const input=container.querySelector('.player-event-detail input');
  await act(async()=>Simulate.change(input,{target:{value:'999'}}));
  await click(button('Обновить'));expect(container.querySelector('.player-event-detail h2').textContent).toBe('Event B');expect(container.querySelector('.player-event-detail input').value).toBe('999');
});
