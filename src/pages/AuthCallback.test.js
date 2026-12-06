import React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {MemoryRouter, Routes, Route, useLocation} from 'react-router-dom';
import AuthCallback from './AuthCallback';
import {Context} from '../index';
import UserStore from '../store/UserStore';
jest.mock('../index',()=>({Context:require('react').createContext(null)}));
let root, container, user;
const response=data=>({ok:true,status:200,json:async()=>data});
beforeEach(()=>{localStorage.clear();user=new UserStore();container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);global.fetch=jest.fn();});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();jest.useRealTimers();});
const LoginMessage = () => <p>{useLocation().state?.loginError}</p>;
const render=async()=>act(async()=>root.render(<Context.Provider value={{user}}><MemoryRouter initialEntries={['/auth/99/bot-fixture']}><Routes><Route path="/auth/:id/:token" element={<AuthCallback/>}/><Route path="/inventory" element={<p>Инвентарь открыт</p>}/><Route path="/notauth" element={<LoginMessage/>}/></Routes></MemoryRouter></Context.Provider>));
test('restored bot login uses one API prefix and opens inventory',async()=>{
 fetch.mockResolvedValue(response({status:200,access_token:'access-fixture'}));
 await render();expect(container.textContent).toBe('Инвентарь открыт');expect(user.IsAuth).toBe(true);
 expect(fetch.mock.calls[0][0]).toBe(`${window.location.origin}/api/login`);
 expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({player_id:99,token:'bot-fixture'});
});

test('an expired bot link explains how to get a new link', async () => {
  fetch.mockResolvedValue({status:401, ok:false});
  await render();
  expect(container.textContent).toContain('Запросите новую командой «Приложение»');
  expect(user.IsAuth).toBe(false);
});

test('a temporary server error keeps the same bot link retryable', async () => {
  fetch.mockResolvedValue({status:503, ok:false});
  await render();
  expect(container.textContent).toContain('откройте ссылку из бота ещё раз');
  expect(user.IsAuth).toBe(false);
});
