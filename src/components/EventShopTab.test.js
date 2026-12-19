import React from 'react';
import {createRoot} from 'react-dom/client';
import {act, Simulate} from 'react-dom/test-utils';
import EventShopTab from './EventShopTab';
import {eventShopPurchase,exchangeLegacySnowballs,getCurrentEventShop} from '../http/eventShopApi';
jest.mock('../http/eventShopApi',()=>({eventShopPurchase:jest.fn(),exchangeLegacySnowballs:jest.fn(),getCurrentEventShop:jest.fn()}));
jest.mock('./EventShopHistory',()=>({eventType,eventId})=> <div data-testid="event-history" data-event-type={eventType} data-event-id={eventId}>История покупок</div>);
const products=[
 {id:201,name:'Мешок с наградами Некрополя',price:300,type:'consumable',max_quantity:1000},
 {id:202,name:'Случайный арт',price:500,type:'cosmetic',max_quantity:1},
 {id:203,name:'Кастомный арт',price:1500,type:'cosmetic_selectable',max_quantity:1,description:'Без анимации.'},
 {id:204,name:'Малая бездонная сумка',price:10000,type:'consumable',max_quantity:100},
];
let root,container;
global.IS_REACT_ACT_ENVIRONMENT=true;
beforeEach(()=>{
 jest.clearAllMocks();container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
 getCurrentEventShop.mockResolvedValue({event_name:'Осенняя лавка Некрополя',balance:12000,products});
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();});
const render=async()=>act(async()=>root.render(<EventShopTab/>));
const button=label=>Array.from(document.body.querySelectorAll('button')).find(el=>el.textContent===label);
const choose=async name=>act(async()=>{
 const card=Array.from(container.querySelectorAll('.card')).find(el=>el.textContent.includes(name));
 Simulate.click(card.querySelector('button'));
});
const switchSeason=async name=>act(async()=>Simulate.click(button(name)));

const autumn={event_name:'Осенняя лавка Некрополя',event_type:'autumn',currency:{id:269,name:'Осколки Некрополя',emoji:'💀'},balance:12000,products};
// Deliberately use fixture prices different from the real catalogue to ensure
// the shop and confirmation dialog take prices from the API.
const winterProducts=[
 {id:301,name:'Новогодний мешок с подарками',price:73,type:'consumable',max_quantity:10,image_path:'Images/Items/winter_2026_gift.png'},
 {id:302,name:'Случайный зимний арт',price:117,type:'cosmetic',max_quantity:1,available:true},
];
const winter={event_name:'Зимняя лавка Фаргоса',event_type:'winter',event_id:8,currency:{id:null,name:'Снег',emoji:'❄'},
 balance:950,available:true,products:winterProducts,
 arts:[{id:1,name:'Хранительница морозного фонаря',path:'Images/Profiles/ng/newyear_frost_lantern.png',owned:false},
       {id:2,name:'Дозорный остролиста',path:'Images/Profiles/ng/newyear_holly_watch.png',owned:true}]};
const bothShops=w=>({...autumn,shops:[autumn,w]});
const exchangeQuote={event_id:8,revision:17,rate:5,item_id:262,snowballs:303,max_quantity:300,
  snow_balance:950,available:true,unavailable_reason:null};
const withExchange=(quote=exchangeQuote)=>({...winter,balance:quote.snow_balance,legacy_snowball_exchange:quote});

test('shows the four products for event currency and no animated product',async()=>{
 await render();
 products.forEach(p=>expect(container.textContent).toContain(p.name));
 expect(container.textContent).toContain('Осколки Некрополя: 12000');
 expect(container.textContent).not.toMatch(/Снежок|Алтарь Пепла|Анимированный арт/);
});

test('custom art requires description and is submitted once while awaiting payment',async()=>{
 await render();await choose('Кастомный арт');
 expect(button('Подтвердить покупку').disabled).toBe(true);
 const field=document.body.querySelector('textarea');
 await act(async()=>Simulate.change(field,{target:{value:'Дварф с фонарём'}}));
 let finish;eventShopPurchase.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 await act(async()=>Simulate.click(button('Подтвердить покупку')));
 expect(button('Покупка…').disabled).toBe(true);
 expect(eventShopPurchase).toHaveBeenCalledTimes(1);
 expect(eventShopPurchase).toHaveBeenCalledWith(203,'cosmetic_selectable',1,expect.objectContaining({custom_image_request:'Дварф с фонарём',request_id:expect.any(String)}));
 await act(async()=>finish({message:'Заказ принят',data:{remaining_currency:10500}}));
 expect(container.textContent).toContain('Осколки Некрополя: 10500');
});

test('quantity total is correct and a network retry keeps the same receipt key',async()=>{
 await render();await choose('Мешок с наградами Некрополя');
 await act(async()=>Simulate.change(document.body.querySelector('input[type="number"]'),{target:{value:'2'}}));
 expect(document.body.textContent).toContain('Итого: 600 осколков Некрополя');
 eventShopPurchase.mockRejectedValue(new Error('Ошибка сети'));
 await act(async()=>Simulate.click(button('Подтвердить покупку')));
 await act(async()=>Simulate.click(button('Подтвердить покупку')));
 expect(eventShopPurchase.mock.calls[0]).toEqual(eventShopPurchase.mock.calls[1]);
 expect(eventShopPurchase.mock.calls[0][2]).toBe(2);
});

test('legacy API keeps the autumn shop and displays an unavailable winter shop without fictitious prices',async()=>{
 await render();
 await switchSeason('❄️ Зимняя лавка');
 expect(container.textContent).toContain('Зимняя лавка Фаргоса');
 expect(container.textContent).toContain('Зимняя лавка сейчас недоступна');
 expect(container.textContent).not.toContain('Снег: 0');
 expect(container.textContent).not.toContain('Новогодний мешок с подарками');
 expect(button('Купить')).toBeUndefined();
 await act(async()=>Simulate.click(button('История покупок')));
 expect(container.textContent).toContain('История зимней лавки пока недоступна');
 expect(container.querySelector('[data-testid="event-history"]')).toBeNull();
 await switchSeason('🍂 Осенняя лавка');
 expect(container.textContent).toContain('Осколки Некрополя: 12000');
 expect(container.textContent).toContain('Мешок с наградами Некрополя');
});

test('active winter is the first shop, uses the real snow stock and displays gift and portrait artwork',async()=>{
 getCurrentEventShop.mockResolvedValue(bothShops(winter));
 await render();
 expect(button('❄️ Зимняя лавка').getAttribute('aria-pressed')).toBe('true');
 expect(container.textContent).toContain('Снег: 950');
 expect(container.textContent).toContain('73 снега');
 expect(container.textContent).not.toContain('Осколки Некрополя:');
 expect(container.textContent).not.toContain('Малая бездонная сумка');
 expect(container.textContent).toContain('Хранительница морозного фонаря');
 expect(container.textContent).toContain('Дозорный остролиста');
 expect(container.textContent).toContain('В коллекции');
 const imagePaths=Array.from(container.querySelectorAll('img')).map(el=>el.getAttribute('src'));
 expect(imagePaths).toContain('/assets/Images/Items/winter_2026_gift.webp');
 expect(imagePaths).toContain('/assets/Images/Profiles/ng/newyear_frost_lantern.webp');
 await act(async()=>Simulate.click(button('История покупок')));
 const history=container.querySelector('[data-testid="event-history"]');
 expect(history.dataset.eventType).toBe('winter');
 expect(history.dataset.eventId).toBe('8');
 await switchSeason('🍂 Осенняя лавка');
 expect(container.textContent).toContain('Осколки Некрополя: 12000');
 expect(container.textContent).not.toContain('Новогодний мешок с подарками');
 await act(async()=>Simulate.click(button('История покупок')));
 expect(container.querySelector('[data-testid="event-history"]').dataset.eventType).toBe('autumn');
});

test('winter purchase uses the captured event and snow price, refreshes the catalogue and leaves autumn intact',async()=>{
 const after={...winter,balance:804};
 getCurrentEventShop.mockResolvedValueOnce(bothShops(winter)).mockResolvedValueOnce(bothShops(after));
 eventShopPurchase.mockRejectedValueOnce(new Error('Ошибка сети'))
   .mockResolvedValueOnce({status:200,message:'Покупка завершена',data:{remaining_currency:804,event_type:'winter',event_id:8,shop:after}});
 await render();await choose('Новогодний мешок с подарками');
 await act(async()=>Simulate.change(document.body.querySelector('input[type="number"]'),{target:{value:'2'}}));
 expect(document.body.textContent).toContain('Итого: 146 снега');
 await act(async()=>Simulate.click(button('Подтвердить покупку')));
 await act(async()=>Simulate.click(button('Подтвердить покупку')));
 expect(eventShopPurchase).toHaveBeenCalledTimes(2);
 expect(eventShopPurchase).toHaveBeenCalledWith(301,'consumable',2,{event_type:'winter',event_id:8,request_id:expect.any(String)});
 expect(eventShopPurchase.mock.calls[0]).toEqual(eventShopPurchase.mock.calls[1]);
 expect(getCurrentEventShop).toHaveBeenCalledTimes(2);
 expect(container.textContent).toContain('Снег: 804');
 await switchSeason('🍂 Осенняя лавка');
 expect(container.textContent).toContain('Осколки Некрополя: 12000');
 await switchSeason('❄️ Зимняя лавка');
 expect(container.textContent).toContain('Снег: 804');
});

test('an ended winter season retains the balance, items and history but disables purchases',async()=>{
 getCurrentEventShop.mockResolvedValue(bothShops({...winter,available:false,unavailable_reason:'Зимняя лавка закрыта.'}));
 await render();await switchSeason('❄️ Зимняя лавка');
 expect(container.textContent).toContain('Зимняя лавка закрыта.');
 expect(container.textContent).toContain('Снег: 950');
 expect(container.textContent).toContain('Новогодний мешок с подарками');
 expect(Array.from(container.querySelectorAll('button')).filter(el=>el.textContent==='Лавка закрыта').every(el=>el.disabled)).toBe(true);
 expect(eventShopPurchase).not.toHaveBeenCalled();
 await act(async()=>Simulate.click(button('История покупок')));
 expect(container.querySelector('[data-testid="event-history"]').dataset.eventId).toBe('8');
});

test('the last purchased winter portrait is unavailable after the verified catalogue refresh',async()=>{
 const after={...winter,balance:833,arts:winter.arts.map(art=>({...art,owned:true})),
   products:[winterProducts[0],{...winterProducts[1],available:false,purchased:true}]};
 getCurrentEventShop.mockResolvedValueOnce(bothShops(winter)).mockResolvedValueOnce(bothShops(after));
 eventShopPurchase.mockResolvedValue({status:200,message:'Открыт новый образ',data:{remaining_currency:833,shop:after}});
 await render();await choose('Случайный зимний арт');
 await act(async()=>Simulate.click(button('Подтвердить покупку')));
 expect(button('Приобретено').disabled).toBe(true);
 expect(container.textContent).toContain('Снег: 833');
 expect(container.querySelectorAll('[aria-label="Образы лавки"] .badge')).toHaveLength(2);
});

test('exchange validates exact multiples, offers the maximum and updates the real winter balance', async()=>{
  getCurrentEventShop.mockResolvedValue(bothShops(withExchange()));
  await render();
  expect(container.textContent).toContain('5 снежков за 1 снег');
  expect(container.textContent).toContain('в сумке — 303');
  await act(async()=>Simulate.click(button('Обменять снежки')));
  const field=document.body.querySelector('#legacy-snowball-quantity');
  expect(field.value).toBe('5');
  for (const invalid of ['','1','4','7','305','5.5']) {
    await act(async()=>Simulate.change(field,{target:{value:invalid}}));
    expect(button('Подтвердить обмен').disabled).toBe(true);
  }
  await act(async()=>Simulate.change(field,{target:{value:'25'}}));
  expect(document.body.textContent).toContain('5 снега');
  expect(document.body.textContent).toContain('В сумке останется 278');
  await act(async()=>Simulate.click(button('Всё доступное')));
  expect(field.value).toBe('300');
  expect(document.body.textContent).toContain('60 снега');
  expect(document.body.textContent).toContain('В сумке останется 3');
  let finish;
  exchangeLegacySnowballs.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  await act(async()=>Simulate.click(button('Подтвердить обмен')));
  expect(button('Обмен…').disabled).toBe(true);
  await act(async()=>Simulate.click(button('Обмен…')));
  expect(exchangeLegacySnowballs).toHaveBeenCalledTimes(1);
  expect(exchangeLegacySnowballs).toHaveBeenCalledWith({event_id:8,revision:17,rate:5,quantity:300});
  const updated=withExchange({...exchangeQuote,revision:18,snowballs:3,max_quantity:0,
    snow_balance:1010,available:false,unavailable_reason:'Для обмена нужно хотя бы 5 снежков.'});
  await act(async()=>finish({status:200,message:'Снег +60',data:bothShops(updated)}));
  expect(container.textContent).toContain('Снег: 1010');
  expect(container.textContent).toContain('в сумке — 3');
  expect(container.textContent).toContain('Снег +60');
  expect(button('Обменять снежки').disabled).toBe(true);
  await switchSeason('🍂 Осенняя лавка');
  expect(container.textContent).not.toContain('Обмен старых снежков');
  expect(container.textContent).toContain('Осколки Некрополя: 12000');
});

test('a lost exchange reply keeps the exact previously submitted confirmation for retry',async()=>{
  getCurrentEventShop.mockResolvedValue(bothShops(withExchange()));
  const updated=withExchange({...exchangeQuote,revision:18,snowballs:293,max_quantity:290,snow_balance:952});
  exchangeLegacySnowballs.mockRejectedValueOnce(new Error('Ошибка сети'))
    .mockResolvedValueOnce({status:200,message:'Снег +2',data:bothShops(updated)});
  await render();
  await act(async()=>Simulate.click(button('Обменять снежки')));
  const field=document.body.querySelector('#legacy-snowball-quantity');
  await act(async()=>Simulate.change(field,{target:{value:'10'}}));
  await act(async()=>Simulate.click(button('Подтвердить обмен')));
  expect(field.disabled).toBe(true);
  expect(button('Всё доступное').disabled).toBe(true);
  expect(field.value).toBe('10');
  await act(async()=>Simulate.click(button('Повторить подтверждение')));
  expect(exchangeLegacySnowballs.mock.calls[0]).toEqual(exchangeLegacySnowballs.mock.calls[1]);
  expect(exchangeLegacySnowballs.mock.calls[1][0]).toEqual({event_id:8,revision:17,rate:5,quantity:10});
  expect(container.textContent).toContain('Снег: 952');
});

test('a stale rate or revision requires explicit confirmation of the newly fetched terms',async()=>{
  const changed={...exchangeQuote,revision:18,rate:6,snowballs:299,max_quantity:294,snow_balance:951};
  getCurrentEventShop.mockResolvedValueOnce(bothShops(withExchange()))
    .mockResolvedValueOnce(bothShops(withExchange(changed)));
  exchangeLegacySnowballs.mockRejectedValueOnce({response:{status:409,data:{detail:'Курс обмена изменился.'}}})
    .mockResolvedValueOnce({status:200,message:'Снег +1',data:bothShops(withExchange({...changed,
      revision:19,snowballs:293,max_quantity:288,snow_balance:952}))});
  await render();await act(async()=>Simulate.click(button('Обменять снежки')));
  const field=document.body.querySelector('#legacy-snowball-quantity');
  await act(async()=>Simulate.change(field,{target:{value:'10'}}));
  await act(async()=>Simulate.click(button('Подтвердить обмен')));
  expect(exchangeLegacySnowballs).toHaveBeenCalledTimes(1);
  expect(field.value).toBe('6');
  expect(document.body.textContent).toContain('6 снежков за 1 снег');
  expect(document.body.textContent).toContain('Курс обмена изменился');
  expect(field.disabled).toBe(false);
  await act(async()=>Simulate.click(button('Подтвердить обмен')));
  expect(exchangeLegacySnowballs).toHaveBeenLastCalledWith({event_id:8,revision:18,rate:6,quantity:6});
});

test.each([
  [3,'Для обмена нужно хотя бы 5 снежков.'],
  [303,'Предмет в избранном.'],
  [303,'Обмен снежков доступен в Фаргосе.'],
  [303,'Обмен в этом сезоне завершён.'],
])('the server can disable exchange and show the reason (%s items)',async(count,reason)=>{
  getCurrentEventShop.mockResolvedValue(bothShops(withExchange({...exchangeQuote,snowballs:count,
    max_quantity:count-count%5,available:false,unavailable_reason:reason})));
  await render();
  expect(container.textContent).toContain(reason);
  expect(button('Обменять снежки').disabled).toBe(true);
  expect(exchangeLegacySnowballs).not.toHaveBeenCalled();
});
