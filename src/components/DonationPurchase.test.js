import React from 'react';
import {createRoot} from 'react-dom/client';
import {act,Simulate} from 'react-dom/test-utils';
import {Context} from '../index';
import DonationTab from './DonationTab';
import GetDataById from '../http/GetData';
import {premiumPurchase,getAbodeTransferOptions} from '../http/premiumApi';

jest.mock('../index',()=>({Context:require('react').createContext(null)}));
jest.mock('../http/GetData',()=>jest.fn());
jest.mock('../http/premiumApi',()=>({premiumPurchase:jest.fn(),getAbodeTransferOptions:jest.fn(),createPaymentOrder:jest.fn(),checkPaymentStatus:jest.fn(),performAbodeTransfer:jest.fn()}));
jest.mock('./HeadContractPanel',()=>()=>null);
let root,container,user;
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const dialog=()=>document.body.querySelector('[role=dialog]');
const button=(text,scope=dialog())=>[...scope.querySelectorAll('button')].find(node=>node.textContent===text);
const confirm=()=>[...dialog().querySelectorAll('button')].find(node=>/Купить|Подтвердить покупку|Покупаем/.test(node.textContent));
const click=async node=>act(async()=>Simulate.click(node));
const render=async()=>{await act(async()=>root.render(<Context.Provider value={{user}}><DonationTab/></Context.Provider>));await act(async()=>jest.advanceTimersByTime(1000));};
const open=async text=>{const card=[...container.querySelectorAll('.fantasy-card')].find(node=>node.textContent.includes(text));await click(card.querySelector('button'));};
beforeEach(()=>{
  jest.useFakeTimers();jest.clearAllMocks();localStorage.clear();localStorage.setItem('id','71');
  user={user:{id:71},setPlayer:jest.fn(),updatePlayerData:jest.fn()};
  GetDataById.mockResolvedValue({data:{name:'Fixture',daleons:100000,upgrades:[]}});getAbodeTransferOptions.mockResolvedValue({data:{options:[]}});
  container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();jest.clearAllTimers();jest.useRealTimers();});

test.each(['Камень забвения','Пожинатель на 30 дней','Пожинатель на 7 дней'])('%s has one paid request for same-tick and sequential confirmations',async product=>{
  await render();await open(product);const purchase=defer();premiumPurchase.mockReturnValue(purchase.promise);const submit=confirm();
  await act(async()=>{Simulate.click(submit);Simulate.click(submit);});await click(submit);
  expect(premiumPurchase).toHaveBeenCalledTimes(1);expect(confirm().disabled).toBe(true);expect(button('Отмена').disabled).toBe(true);
  expect([...dialog().querySelectorAll('input,textarea,select')].every(node=>node.disabled)).toBe(true);
  const args=premiumPurchase.mock.calls[0];expect(args[4].requestId).toMatch(/^[a-f0-9-]{36}$/i);
  await act(async()=>purchase.resolve({status:200}));expect(user.updatePlayerData).toHaveBeenCalledTimes(1);expect(GetDataById).toHaveBeenCalledTimes(2);
});

test('lost response retry, even after remount, reuses the order; the next confirmed purchase gets a new id',async()=>{
  await render();await open('Камень забвения');premiumPurchase.mockRejectedValueOnce(new Error('response lost'));
  await click(confirm());const first=premiumPurchase.mock.calls[0][4].requestId;expect(confirm().disabled).toBe(false);expect(dialog().textContent).toContain('response lost');
  await act(async()=>root.unmount());root=createRoot(container);await render();await open('Камень забвения');
  premiumPurchase.mockResolvedValue({status:200});await click(confirm());expect(premiumPurchase.mock.calls[1][4].requestId).toBe(first);
  await open('Камень забвения');await click(confirm());expect(premiumPurchase.mock.calls[2][4].requestId).not.toBe(first);
});

test('a definitive refusal releases the lock and permits corrected quantity with a new order',async()=>{
  await render();await open('Камень забвения');premiumPurchase.mockRejectedValueOnce(Object.assign(new Error('not enough'),{status:400,definitive:true}));
  await click(confirm());const first=premiumPurchase.mock.calls[0][4].requestId;expect(confirm().disabled).toBe(false);expect(button('Отмена').disabled).toBe(false);
  await act(async()=>Simulate.change(dialog().querySelector('input[type=number]'),{target:{value:'2'}}));
  premiumPurchase.mockResolvedValue({status:200});await click(confirm());expect(premiumPurchase.mock.calls[1][2]).toBe(2);expect(premiumPurchase.mock.calls[1][4].requestId).not.toBe(first);
});

test('quantity and product cannot change while the paid request is unresolved',async()=>{
  await render();await open('Камень забвения');const purchase=defer();premiumPurchase.mockReturnValue(purchase.promise);await click(confirm());
  const input=dialog().querySelector('input[type=number]');await act(async()=>Simulate.change(input,{target:{value:'2'}}));
  await click(button('Отмена'));expect(input.value).toBe('1');expect(dialog().textContent).toContain('Камень забвения');expect(premiumPurchase.mock.calls[0][2]).toBe(1);
  await act(async()=>purchase.resolve({status:200}));
});

test('late success after an account switch does not overwrite the new player',async()=>{
  await render();await open('Камень забвения');const purchase=defer();premiumPurchase.mockReturnValue(purchase.promise);await click(confirm());
  await act(async()=>{user.user={id:81};localStorage.setItem('id','81');root.render(<Context.Provider value={{user}}><DonationTab/></Context.Provider>);});
  const updates=user.updatePlayerData.mock.calls.length;await act(async()=>purchase.resolve({status:200}));
  expect(user.updatePlayerData).toHaveBeenCalledTimes(updates);expect(container.textContent).not.toContain('успешна!');
});
