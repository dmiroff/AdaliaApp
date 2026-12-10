// Independent REACT-ACCEPT-01 regression, preserved from Kuhn acceptance.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {act,Simulate} from 'react-dom/test-utils';
import {Context} from '../index';
import DonationTab from './DonationTab';
import GetDataById from '../http/GetData';
import {premiumPurchase,getAbodeTransferOptions} from '../http/premiumApi';
import {clearSession,saveLoginSession} from '../http/session';
jest.mock('../index',()=>({Context:require('react').createContext(null)}));
jest.mock('../http/GetData',()=>jest.fn());
jest.mock('../http/premiumApi',()=>({premiumPurchase:jest.fn(),getAbodeTransferOptions:jest.fn(),createPaymentOrder:jest.fn(),checkPaymentStatus:jest.fn(),performAbodeTransfer:jest.fn()}));
jest.mock('./HeadContractPanel',()=>()=>null);
let root,container,user;
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const dialog=()=>document.body.querySelector('[role=dialog]');
const submit=()=>[...dialog().querySelectorAll('button')].find(x=>/^(Купить 1 шт\.|Подтвердить покупку|Покупаем…)$/.test(x.textContent));
const click=async node=>act(async()=>Simulate.click(node));
const mount=async()=>{root=createRoot(container);await act(async()=>root.render(<Context.Provider value={{user}}><DonationTab/></Context.Provider>));await act(async()=>jest.advanceTimersByTime(1000));};
const open=async(name='Камень забвения')=>click([...container.querySelectorAll('.fantasy-card')].find(x=>x.textContent.includes(name)).querySelector('button'));
beforeEach(()=>{
 jest.clearAllMocks();jest.useFakeTimers();localStorage.clear();clearSession();saveLoginSession({status:200,player_id:71,access_token:'access71',refresh_token:'refresh71',token_type:'bearer'});
 user={user:{id:71},setPlayer:jest.fn(),updatePlayerData:jest.fn()};
 GetDataById.mockResolvedValue({data:{name:'Fixture',daleons:10000,upgrades:[]}});getAbodeTransferOptions.mockResolvedValue({data:{options:[]}});
 container=document.createElement('div');document.body.appendChild(container);
});
afterEach(async()=>{if(root){await act(async()=>root.unmount());root=null;}container.remove();jest.clearAllTimers();jest.useRealTimers();});

test('original same-tick paid repeat is blocked for both consumable and permanent products',async()=>{
 await mount();await open();const first=defer();premiumPurchase.mockReturnValueOnce(first.promise);const button=submit();
 await act(async()=>{Simulate.click(button);Simulate.click(button);});expect(premiumPurchase).toHaveBeenCalledTimes(1);expect(submit().disabled).toBe(true);
 await act(async()=>first.resolve({status:200}));await open('Рысак');const second=defer();premiumPurchase.mockReturnValueOnce(second.promise);
 await act(async()=>{Simulate.click(submit());Simulate.click(submit());});expect(premiumPurchase).toHaveBeenCalledTimes(2);
 await act(async()=>second.resolve({status:200}));
});

test('an order that succeeds after leaving the shop is completed before a later intentional purchase',async()=>{
 await mount();await open();const first=defer();premiumPurchase.mockReturnValueOnce(first.promise);await click(submit());
 const firstKey=premiumPurchase.mock.calls[0][4].requestId;
 await act(async()=>root.unmount());root=null;
 // A definitive success reaches the old caller while this screen is unmounted.
 await act(async()=>first.resolve({status:200,data:{daleons:9950}}));
 GetDataById.mockResolvedValue({data:{name:'Fixture',daleons:9950,upgrades:[]}});
 await mount();await open();premiumPurchase.mockResolvedValue({status:200});await click(submit());
 const nextKey=premiumPurchase.mock.calls[1][4].requestId;
 expect(nextKey).not.toBe(firstKey); // This should be a new intentional order, not a replay of a completed order.
});

const pendingKeys=()=>Object.values(JSON.parse(localStorage.getItem('premium_pending_orders')) || {});
const login=id=>saveLoginSession({status:200,player_id:id,access_token:`access${id}`,refresh_token:`refresh${id}`,token_type:'bearer'});
const leave=async()=>{await act(async()=>root.unmount());root=null;};

test('an unknown outcome after unmount retains the same order for retry',async()=>{
 await mount();await open();const first=defer();premiumPurchase.mockReturnValueOnce(first.promise);await click(submit());
 const firstKey=premiumPurchase.mock.calls[0][4].requestId;await leave();const updates=user.updatePlayerData.mock.calls.length;
 await act(async()=>first.reject(new Error('response lost')));
 expect(pendingKeys()).toEqual([firstKey]);expect(user.updatePlayerData).toHaveBeenCalledTimes(updates);
 await mount();await open();premiumPurchase.mockResolvedValue({status:200});await click(submit());
 expect(premiumPurchase.mock.calls[1][4].requestId).toBe(firstKey);
});

test.each([400,500])('an unmounted HTTP200 business failure (%s) does not acknowledge the order',async status=>{
 await mount();await open();const first=defer();premiumPurchase.mockReturnValueOnce(first.promise);await click(submit());
 const firstKey=premiumPurchase.mock.calls[0][4].requestId;await leave();
 await act(async()=>first.resolve({status,message:'No confirmed purchase'}));expect(pendingKeys()).toEqual([firstKey]);
 await mount();await open();premiumPurchase.mockResolvedValue({status:200});await click(submit());expect(premiumPurchase.mock.calls[1][4].requestId).toBe(firstKey);
});

test('a definitive HTTP refusal after unmount ends only that failed order',async()=>{
 await mount();await open();const first=defer();premiumPurchase.mockReturnValueOnce(first.promise);await click(submit());
 const firstKey=premiumPurchase.mock.calls[0][4].requestId;await leave();
 await act(async()=>first.reject(Object.assign(new Error('insufficient balance'),{status:400,definitive:true})));
 expect(pendingKeys()).toEqual([]);await mount();await open();premiumPurchase.mockResolvedValue({status:200});await click(submit());
 expect(premiumPurchase.mock.calls[1][4].requestId).not.toBe(firstKey);
});

test('late success for the old owner leaves another account pending order and store untouched',async()=>{
 await mount();await open();const old=defer();premiumPurchase.mockReturnValueOnce(old.promise);await click(submit());const oldKey=premiumPurchase.mock.calls[0][4].requestId;
 await leave();login(81);user={user:{id:81},setPlayer:jest.fn(),updatePlayerData:jest.fn()};
 await mount();await open();const fresh=defer();premiumPurchase.mockReturnValueOnce(fresh.promise);await click(submit());const freshKey=premiumPurchase.mock.calls[1][4].requestId;
 const updates=user.setPlayer.mock.calls.length;await act(async()=>old.resolve({status:200}));
 expect(pendingKeys()).toEqual([freshKey]);expect(freshKey).not.toBe(oldKey);expect(user.updatePlayerData).not.toHaveBeenCalled();expect(user.setPlayer).toHaveBeenCalledTimes(updates);
 expect(submit().disabled).toBe(true);await act(async()=>fresh.resolve({status:200}));
});

test('late success cannot clear a newer UUID for the same owner and purchase parameters',async()=>{
 await mount();await open();const old=defer();premiumPurchase.mockReturnValueOnce(old.promise);await click(submit());const oldKey=premiumPurchase.mock.calls[0][4].requestId;await leave();
 // A remounted retry acknowledges the first receipt before the original caller gets its reply.
 await mount();await open();premiumPurchase.mockResolvedValueOnce({status:200});await click(submit());expect(premiumPurchase.mock.calls[1][4].requestId).toBe(oldKey);
 await open();const fresh=defer();premiumPurchase.mockReturnValueOnce(fresh.promise);await click(submit());const freshKey=premiumPurchase.mock.calls[2][4].requestId;
 expect(freshKey).not.toBe(oldKey);const updates=user.updatePlayerData.mock.calls.length;await act(async()=>old.resolve({status:200}));
 expect(pendingKeys()).toEqual([freshKey]);expect(user.updatePlayerData).toHaveBeenCalledTimes(updates);expect(submit().disabled).toBe(true);
 await act(async()=>fresh.resolve({status:200}));
});

test('a later intentional purchase after the unmounted success charges and grants a second time',async()=>{
 const receipts=new Map(),first=defer();let balance=10000,granted=0;
 GetDataById.mockImplementation(()=>Promise.resolve({data:{name:'Fixture',daleons:balance,upgrades:[]}}));
 premiumPurchase.mockImplementation((product,duration,count,extra,{requestId})=>{
  if(!receipts.has(requestId)){balance-=50;granted+=1;receipts.set(requestId,{status:200,data:{daleons:balance,count:granted}});}
  return premiumPurchase.mock.calls.length===1 ? first.promise : Promise.resolve(receipts.get(requestId));
 });
 await mount();await open();await click(submit());const firstKey=premiumPurchase.mock.calls[0][4].requestId;
 expect(granted).toBe(1);await leave();await act(async()=>first.resolve(receipts.get(firstKey)));
 await mount();expect(user.setPlayer).toHaveBeenLastCalledWith(expect.objectContaining({daleons:9950}));await open();await click(submit());
 expect(premiumPurchase.mock.calls[1][4].requestId).not.toBe(firstKey);expect(granted).toBe(2);expect(balance).toBe(9900);
 expect(user.setPlayer).toHaveBeenLastCalledWith(expect.objectContaining({daleons:9900}));
});
