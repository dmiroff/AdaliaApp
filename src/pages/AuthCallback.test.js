import React from 'react';
import {createRoot} from 'react-dom/client';
import {act,Simulate} from 'react-dom/test-utils';
import {MemoryRouter, Routes, Route, useLocation,Link} from 'react-router-dom';
import AuthCallback from './AuthCallback';
import {Context} from '../index';
import UserStore from '../store/UserStore';
import {authTransport} from '../http/apiClient';
jest.mock('../http/apiClient',()=>({authTransport:{post:jest.fn()}}));
jest.mock('../index',()=>({Context:require('react').createContext(null)}));
let root, container, user;
const response=data=>({status:200,data});
beforeEach(()=>{localStorage.clear();user=new UserStore();container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);jest.clearAllMocks();});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();jest.useRealTimers();});
const LoginMessage = () => <p>{useLocation().state?.loginError}</p>;
const render=async()=>act(async()=>root.render(<Context.Provider value={{user}}><MemoryRouter initialEntries={['/auth/99/bot-fixture']}><Routes><Route path="/auth/:id/:token" element={<AuthCallback/>}/><Route path="/inventory" element={<p>Инвентарь открыт</p>}/><Route path="/notauth" element={<LoginMessage/>}/></Routes></MemoryRouter></Context.Provider>));
test('restored bot login uses one API prefix and opens inventory',async()=>{
 authTransport.post.mockResolvedValue(response({status:200,player_id:99,access_token:'access-fixture',refresh_token:'refresh-fixture',token_type:'bearer'}));
 await render();expect(container.textContent).toBe('Инвентарь открыт');expect(user.IsAuth).toBe(true);
 expect(authTransport.post.mock.calls[0][0]).toBe('/login');
 expect(authTransport.post.mock.calls[0][1]).toEqual({player_id:99,token:'bot-fixture'});
});

test('an expired bot link explains how to get a new link', async () => {
  authTransport.post.mockRejectedValue({response:{status:401}});
  await render();
  expect(container.textContent).toContain('Запросите новую командой «Приложение»');
  expect(user.IsAuth).toBe(false);
});

test('a temporary server error keeps the same bot link retryable', async () => {
  authTransport.post.mockRejectedValue({response:{status:503}});
  await render();
  expect(container.textContent).toContain('откройте ссылку из бота ещё раз');
  expect(user.IsAuth).toBe(false);
});

const deferred = () => {let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const sessionBody = id => ({status:200,player_id:id,access_token:`access-${id}`,refresh_token:`refresh-${id}`,token_type:'bearer'});
test('a previous callback cannot overwrite a newer account after route parameters change',async()=>{
 const old=deferred();authTransport.post.mockReturnValueOnce(old.promise).mockResolvedValueOnce(response(sessionBody(81)));
 await act(async()=>root.render(<Context.Provider value={{user}}><MemoryRouter initialEntries={['/auth/99/old']}><Link to="/auth/81/new">Switch</Link><Routes><Route path="/auth/:id/:token" element={<AuthCallback/>}/><Route path="/inventory" element={<p>Inventory</p>}/></Routes></MemoryRouter></Context.Provider>));
 await act(async()=>Simulate.click(container.querySelector('a'),{button:0}));
 expect(user.user.id).toBe(81);expect(localStorage.getItem('id')).toBe('81');
 await act(async()=>old.resolve(response(sessionBody(99))));
 expect(user.user.id).toBe(81);expect(localStorage.getItem('access_token')).toBe('access-81');expect(container.textContent).toContain('Inventory');
 expect(authTransport.post.mock.calls[0][2].signal.aborted).toBe(true);
});

test('an unmounted callback never writes the late successful session',async()=>{
 const old=deferred();authTransport.post.mockReturnValue(old.promise);await render();
 await act(async()=>root.render(<p>Another route</p>));await act(async()=>old.resolve(response(sessionBody(99))));
 expect(localStorage.getItem('access_token')).toBeNull();expect(user.IsAuth).toBe(false);expect(container.textContent).toBe('Another route');
});
