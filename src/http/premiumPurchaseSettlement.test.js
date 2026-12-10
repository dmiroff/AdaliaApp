import api from './apiClient';
import {premiumPurchase} from './premiumApi';
import {clearSession,readSession,saveLoginSession} from './session';
import {purchaseOrder,completePurchaseOrder} from '../utils/pendingPurchase';

const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const login=id=>saveLoginSession({status:200,player_id:id,access_token:`access-${id}`,refresh_token:`refresh-${id}`,token_type:'bearer'});
const pending=()=>JSON.parse(localStorage.getItem('premium_pending_orders')) || {};
const ok=(config,body={status:200})=>({status:200,statusText:'OK',headers:{},config,data:body});
const send=(order,id=5)=>premiumPurchase(id,null,1,{}, {requestId:order.requestId,order});
beforeEach(()=>{clearSession();localStorage.clear();login(71);api.defaults.adapter=jest.fn();});
afterEach(()=>jest.restoreAllMocks());

test('real axios settles the captured owner receipt before cancelling a late account-switch response',async()=>{
 const old=purchaseOrder(71,5,null,1,{}),reply=deferred();api.defaults.adapter.mockReturnValue(reply.promise);
 const request=send(old).catch(error=>error);const config=api.defaults.adapter.mock.calls[0][0];expect(config.headers.Authorization).toBe('Bearer access-71');
 login(81);const fresh=purchaseOrder(81,5,null,1,{});
 reply.resolve(ok(config));expect(await request).toBeInstanceOf(Error);
 expect(readSession()).toMatchObject({id:81,accessToken:'access-81'});expect(pending()).toEqual({[fresh.fingerprint]:fresh.requestId});
 expect(purchaseOrder(71,5,null,1,{}).requestId).not.toBe(old.requestId);expect(api.defaults.adapter).toHaveBeenCalledTimes(1);
});

test('real axios late receipt cannot erase a newer UUID for the original owner or a different owner order',async()=>{
 const old=purchaseOrder(71,5,null,1,{}),reply=deferred();api.defaults.adapter.mockReturnValue(reply.promise);
 const request=send(old).catch(error=>error);const config=api.defaults.adapter.mock.calls[0][0];
 // A sibling retry has already acknowledged this receipt and started a new intentional order.
 completePurchaseOrder(old);const newer=purchaseOrder(71,5,null,1,{});login(81);const other=purchaseOrder(81,5,null,1,{});
 reply.resolve(ok(config));await request;
 expect(pending()).toEqual({[newer.fingerprint]:newer.requestId,[other.fingerprint]:other.requestId});expect(newer.requestId).not.toBe(old.requestId);
});

test('the observer captures its order rather than mutable options or the current identity',async()=>{
 const order=purchaseOrder(71,5,null,1,{}),reply=deferred();api.defaults.adapter.mockReturnValue(reply.promise);
 const request=send(order).catch(error=>error);const config=api.defaults.adapter.mock.calls[0][0];login(81);const other=purchaseOrder(81,5,null,1,{});
 Object.assign(order,other);reply.resolve(ok(config));await request;expect(pending()).toEqual({[other.fingerprint]:other.requestId});
});

test.each([{}, {status:400}, {status:500}, {status:'200'}])('HTTP200 without confirmed success retains the original pending key: %j',async body=>{
 const order=purchaseOrder(71,5,null,1,{});api.defaults.adapter.mockImplementation(config=>Promise.resolve(ok(config,body)));
 await send(order);expect(pending()).toEqual({[order.fingerprint]:order.requestId});
});

test.each([3,4,5,23])('only a confirmed receipt for supported product %s settles the captured order',async product=>{
 const order=purchaseOrder(71,product,null,1,{});api.defaults.adapter.mockImplementation(config=>Promise.resolve(ok(config)));
 await send(order,product);expect(pending()).toEqual({});
});

test.each([1,29])('a legacy purchase %s cannot install the receipt observer',async product=>{
 const order=purchaseOrder(71,product,null,1,{});api.defaults.adapter.mockImplementation(config=>Promise.resolve(ok(config)));
 await send(order,product);expect(pending()).toEqual({[order.fingerprint]:order.requestId});expect(api.defaults.adapter.mock.calls[0][0].onPurchaseReceipt).toBeUndefined();
});

test('an unknown network outcome after account switch keeps the captured owner key',async()=>{
 const old=purchaseOrder(71,5,null,1,{}),reply=deferred();api.defaults.adapter.mockReturnValue(reply.promise);
 const request=send(old).catch(error=>error);login(81);const other=purchaseOrder(81,5,null,1,{});reply.reject(new Error('connection lost'));await request;
 expect(pending()).toEqual({[old.fingerprint]:old.requestId,[other.fingerprint]:other.requestId});
});

test('failed receipt cleanup preserves the successful response and never starts another financial request',async()=>{
 const order=purchaseOrder(71,5,null,1,{});api.defaults.adapter.mockImplementation(config=>Promise.resolve(ok(config)));
 const setItem=Storage.prototype.setItem;jest.spyOn(Storage.prototype,'setItem').mockImplementation(function(key,value){if(key==='premium_pending_orders')throw new Error('storage unavailable');return setItem.call(this,key,value);});
 await expect(send(order)).resolves.toMatchObject({status:200});expect(pending()).toEqual({[order.fingerprint]:order.requestId});expect(api.defaults.adapter).toHaveBeenCalledTimes(1);
});

test('an observer exception does not replace the completed HTTP response',async()=>{
 api.defaults.adapter.mockImplementation(config=>Promise.resolve(ok(config)));
 await expect(api.post('/premium-purchase',{}, {onPurchaseReceipt:()=>{throw new Error('cleanup failed');}})).resolves.toMatchObject({status:200,data:{status:200}});
 expect(api.defaults.adapter).toHaveBeenCalledTimes(1);
});
