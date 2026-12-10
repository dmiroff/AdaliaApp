import apiClient from './apiClient';
import { premiumPurchase } from './premiumApi';

jest.mock('./apiClient', () => ({ post: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

test('rename sends the exact entered name to the authenticated purchase endpoint', async () => {
  apiClient.post.mockResolvedValue({ data: { status: 200 } });
  await premiumPurchase(29, null, 1, { new_name: 'Снежный Кот' });
  expect(apiClient.post).toHaveBeenCalledWith('/premium-purchase', { product_id: 29, new_name: 'Снежный Кот' });
});

test('rename validation errors are preserved for the form', async () => {
  apiClient.post.mockRejectedValue({ response: { status: 400, data: { detail: 'Данное имя уже занято' } } });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(premiumPurchase(29, null, 1, { new_name: 'Кот' })).rejects.toThrow('Данное имя уже занято');
  log.mockRestore();
});

test('the logical purchase request id is sent in JSON for idempotent retry', async () => {
  apiClient.post.mockResolvedValue({data:{status:200}});
  await premiumPurchase(5,null,2,{}, {requestId:'00000000-0000-4000-8000-000000000001'});
  expect(apiClient.post).toHaveBeenCalledWith('/premium-purchase',{product_id:5,quantity:2,request_id:'00000000-0000-4000-8000-000000000001'});
});

test.each([400,500,undefined])('purchase errors preserve whether retry can represent an uncertain outcome (%s)', async status => {
  apiClient.post.mockRejectedValue(status ? {response:{status,data:{detail:'fixture'}}} : {request:{}});
  await expect(premiumPurchase(5)).rejects.toMatchObject({status,definitive:status===400});
});

test('an inert receipt service replays a lost purchase response without charging or granting twice', async () => {
  const receipts=new Map();let charges=0,grants=0,loseResponse=true;
  apiClient.post.mockImplementation(async (path,order)=>{
    if(!receipts.has(order.request_id)){charges+=50;grants+=1;receipts.set(order.request_id,{status:200,data:{balance:450,count:1}});}
    if(loseResponse){loseResponse=false;throw {request:{}};}
    return {data:receipts.get(order.request_id)};
  });
  const options={requestId:'00000000-0000-4000-8000-000000000001'};
  await expect(premiumPurchase(5,null,1,{},options)).rejects.toMatchObject({definitive:false});
  await expect(premiumPurchase(5,null,1,{},options)).resolves.toMatchObject({status:200,data:{count:1}});
  expect(charges).toBe(50);expect(grants).toBe(1);
});

test('safe retry is promised only for receipt-backed orders carrying their stable key',async()=>{
  apiClient.post.mockRejectedValue({request:{}});
  await expect(premiumPurchase(5,null,1,{}, {requestId:'00000000-0000-4000-8000-000000000001'})).rejects.toThrow('не спишет средства дважды');
  await expect(premiumPurchase(29,null,1,{new_name:'Fixture'}, {requestId:'00000000-0000-4000-8000-000000000002'})).rejects.toThrow('Обновите данные персонажа');
});
