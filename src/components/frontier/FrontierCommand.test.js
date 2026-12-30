import React from 'react';
import {createRoot} from 'react-dom/client';
import {act,Simulate} from 'react-dom/test-utils';
import FrontierCommand from './FrontierCommand';
import api from '../../http/apiClient';
jest.mock('../../http/apiClient',()=>({__esModule:true,default:{get:jest.fn(),post:jest.fn()}}));
jest.mock('./FrontierMap',()=>({onSector,renderSector})=> <div>
  Публичная сетка
  {onSector&&<>
    <button onClick={()=>onSector('Л050')}>Выбрать Л050</button>
    <button onClick={()=>onSector('Л051')}>Выбрать Л051</button>
    {renderSector(['Л050','Л051'])}
  </>}
</div>);
jest.mock('./FrontierEconomy',()=>()=> <div>Казна</div>);
const fixture={available:true,guild_id:0,guild_name:'Тестовая гильдия',can_manage:true,leader:true,clock:1794000000,syncing:false,sectors:[],armies:[],caravans:[],trades:[],orders:[],wounded:[],treaties:[],wars:[],peace_offers:[],events:[],guilds:[{id:1,name:'Соседи'}],players:[{id:7,name:'Командир'}],home_units:{39:20},unit_names:{39:'Боец'},commanders:[{id:'player',name:'Командир',capacity:94}],prices:{food:100,essence:300}};
let root,container;
const button=name=>[...document.querySelectorAll('button')].find(x=>x.textContent===name);
const armyButton=name=>[...container.querySelectorAll('.frontier-army-option')].find(x=>x.querySelector('strong').textContent===name);
const field=label=>[...container.querySelectorAll('label')].find(x=>x.firstChild.textContent===label)?.querySelector('input,select');
const click=async name=>act(async()=>button(name).click());
const waitForDialogExit=async()=>{for(let i=0;i<50&&document.querySelector('[role="dialog"]');i++)await act(async()=>new Promise(resolve=>setTimeout(resolve,20)));};
beforeEach(()=>{jest.clearAllMocks();localStorage.clear();global.IS_REACT_ACT_ENVIRONMENT=true;Object.defineProperty(global,'crypto',{value:{randomUUID:()=> '11111111-1111-4111-8111-111111111111'},configurable:true});api.get.mockResolvedValue({data:fixture});api.post.mockResolvedValue({data:{message:'Приказ отправлен.'}});container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();});
const render=async()=>act(async()=>root.render(<FrontierCommand/>));
test('viewing the map sends no orders and does not invent hidden sites',async()=>{await render();expect(container.textContent).toContain('Публичная сетка');expect(container.textContent).not.toContain('Тайный вход');expect(api.post).not.toHaveBeenCalled();});
test('army formation requires confirmation and submits actual chosen troop counts',async()=>{await render();await click('Армии');await act(async()=>Simulate.change(field('Боец · доступно 20'),{target:{value:'10'}}));await click('Выделить бойцов и припасы');expect(api.post).not.toHaveBeenCalled();await click('Подтвердить приказ');expect(api.post).toHaveBeenCalledWith('/frontier-strategy/order',expect.objectContaining({guild_id:0,kind:'form_army',args:expect.objectContaining({units:{39:10},days:2,commander:'player'})}));});
test('uncertain reply persists the request and reuses its UUID after reload',async()=>{api.post.mockRejectedValueOnce(new Error('connection lost'));await render();await click('Выбрать Л050');await click('Разведать');await click('Подтвердить приказ');const first=api.post.mock.calls[0][1];expect(button('Отмена').disabled).toBe(true);await act(async()=>root.unmount());root=createRoot(container);await render();expect(button('Отмена').disabled).toBe(true);await click('Подтвердить приказ');expect(api.post.mock.calls[1][1]).toEqual(first);});

test('selecting a sector offers scouting and retains the tile when the route appears',async()=>{
 await render();
 await click('Выбрать Л050');
 expect(button('Отправить отряд').disabled).toBe(true);
 expect(container.textContent).toContain('Сначала разведайте сектор.');
 await click('Разведать');
 expect(api.post).not.toHaveBeenCalled();
 expect(document.querySelector('[role="dialog"]').textContent).toContain('Разведать Л050');
 api.get.mockResolvedValue({data:{...fixture,orders:[{id:'o1',kind:'scout',target:'Л050',next:fixture.clock+60}]}});
 await click('Подтвердить приказ');
 expect(api.post).toHaveBeenCalledWith('/frontier-strategy/order',expect.objectContaining({kind:'scout',args:{sector:'Л050'}}));
 const panel=container.querySelector('[aria-label="Действия с сектором"]');
 expect(panel.querySelector('h3').textContent).toBe('Л050');
 expect(panel.textContent).toContain('Разведка → Л050');
});

test('a free castle requires a personal claim and its sector yield is visible without expanding details',async()=>{
 api.get.mockResolvedValue({data:{...fixture,
  sectors:[{id:'Л050',owner:null,daily:{food:30},features:[{kind:'castle',name:'Твердыня',owner:null}]}],
  armies:[{id:'a1',name:'Дозор',at:'Л049',status:'idle',units:{39:10}}]
 }});
 await render();
 await click('Выбрать Л050');
 const panel=container.querySelector('[aria-label="Действия с сектором"]');
 expect(panel.querySelector('.frontier-sector-yield').textContent).toContain('Добыча за сутки Провиант: 30');
 expect(panel.querySelector('.frontier-sector-feature').textContent).toContain('Твердыня');
 await click('Отправить отряд');
 expect(panel.querySelector('option[value="siege"]')).toBeNull();
 expect(panel.textContent).toContain('Заявить права');
});

test('an enemy castle reports why siege is unavailable even when the sector can be attacked',async()=>{
 api.get.mockResolvedValue({data:{...fixture,
  sectors:[{id:'Л050',owner:null,features:[{kind:'castle',name:'Твердыня',owner:1}]}],
  armies:[{id:'a1',name:'Дозор',at:'Л049',status:'idle',units:{39:10}}]
 }});
 await render();
 await click('Выбрать Л050');
 const panel=container.querySelector('[aria-label="Действия с сектором"]');
 expect(panel.textContent).toContain('Для осады нужна война с владельцем замка.');
 await click('Отправить отряд');
 expect(panel.querySelector('option[value="siege"]')).toBeNull();
 expect(panel.querySelector('option[value="capture"]')).toBeTruthy();
});

test('the dispatched army stays selected and shows its march in the army list',async()=>{
 const ready={...fixture,sectors:[{id:'Л051',owner:0,outpost:0,daily:{},stock:{}}],
  armies:[
   {id:'a1',name:'Дозор',at:'Л049',status:'idle',units:{39:10}},
   {id:'a2',name:'Резерв',at:'Л047',status:'march',units:{39:10}}
  ]
 };
 api.get.mockResolvedValue({data:ready});
 await render();
 await click('Выбрать Л051');
 await click('Отправить отряд');
 const panel=container.querySelector('[aria-label="Действия с сектором"]');
 const [army,action]=panel.querySelectorAll('select');
 expect(army.value).toBe('a1');
 expect(army.textContent).toContain('Дозор · Л049');
 expect(army.textContent).not.toContain('Резерв · Л047');
 expect(action.value).toBe('reinforce');
 expect([...action.options].map(option=>option.value)).toEqual(['reinforce']);
 await click('Подготовить приказ');
 const dialog=document.querySelector('[role="dialog"]');
 expect(dialog.textContent).toContain('Усилить гарнизон Л051');
 expect(dialog.textContent).toContain('Дозор');
 expect(api.post).not.toHaveBeenCalled();
 api.get.mockResolvedValue({data:{...ready,
  armies:[{...ready.armies[0],status:'march',order:'o7'},ready.armies[1]],
  orders:[{id:'o7',kind:'army',army:'a1',target:'Л051',path:['Л049','Л050','Л051'],step:0,next:fixture.clock+60}]
 }});
 await click('Подтвердить приказ');
 expect(api.post).toHaveBeenCalledWith('/frontier-strategy/order',expect.objectContaining({
  kind:'move',args:{army:'a1',sector:'Л051',action:'reinforce'}
 }));
 await waitForDialogExit();
 expect(container.querySelector('[aria-label="Действия с сектором"] h3').textContent).toBe('Л051');
 expect(panel.textContent).toContain('Дозор → Л051');
 await click('Армии');
 expect(armyButton('Дозор').getAttribute('aria-pressed')).toBe('true');
 expect(armyButton('Дозор').textContent).toContain('В походе · Л049 → Л051');
 expect(armyButton('Дозор').textContent).toContain('Следующий переход Л050');
 expect(button('Отправить армию')).toBeUndefined();
 expect(container.querySelector('[aria-label="Сведения об отряде"]').textContent).toContain('Л049 → Л050 → Л051');
 await act(async()=>armyButton('Резерв').click());
 expect(armyButton('Резерв').getAttribute('aria-pressed')).toBe('true');
 await click('Карта и разведка');
 await click('Открыть отряд');
 expect(armyButton('Дозор').getAttribute('aria-pressed')).toBe('true');
});

test('the army list links to the battle report after a marched army is removed',async()=>{
 api.get.mockImplementation(path=>Promise.resolve({data:path.includes('/battles/')?
  {status:'finished',sector:'Л050',result:{winner:2,rounds:2,log:[]}}:
  {...fixture,events:[
   {id:'e1',title:'Армия получила приказ',at:fixture.clock,army:'a1',target:'Л050'},
   {id:'e2',title:'Автобой завершён',at:fixture.clock+60,battle:'b2',losses:{a1:36}}
  ]}
 }));
 await render();
 await click('Армии');
 expect(container.textContent).toContain('Действующих отрядов нет.');
 expect(container.querySelector('.frontier-army-history').textContent).toContain('Отряд a1 → Л050');
 await click('Отчёт о бое');
 expect(api.get).toHaveBeenCalledWith('/frontier-strategy/battles/b2');
 expect(document.querySelector('[role="dialog"]').textContent).toContain('Л050');
});

test('a rejected march explains the closed route inside the confirmation and preserves the selected sector',async()=>{
 api.get.mockResolvedValue({data:{...fixture,sectors:[{id:'Л051',owner:null,daily:{},stock:{}}],
  armies:[{id:'a1',name:'Дозор',at:'Л049',status:'idle',units:{39:10}}]}});
 api.post.mockRejectedValueOnce({response:{status:400,data:{detail:'Нет разрешённого пути.'}}});
 await render();await click('Выбрать Л051');
 await click('Отправить отряд');
 await click('Подготовить приказ');await click('Подтвердить приказ');
 const dialog=document.querySelector('[role="dialog"]');
 expect(dialog.querySelector('[role="alert"]').textContent).toContain('Нет разрешённого пути.');
 await click('Отмена');await waitForDialogExit();
 expect(container.querySelector('[aria-label="Действия с сектором"] h3').textContent).toBe('Л051');
});
test('the deputy can propose a treaty and declare war',async()=>{
 api.get.mockResolvedValue({data:{...fixture,can_manage:true,leader:false,can_lead_map:true}});
 await render();await click('Войны и договоры');
 expect(button('Объявить войну')).toBeDefined();expect(button('Предложить договор')).toBeDefined();
});
test('ordinary member cannot form troops, spend treasury or offer wars',async()=>{api.get.mockResolvedValue({data:{...fixture,can_manage:false,leader:false}});await render();await click('Армии');expect(button('Выделить бойцов и припасы')).toBeUndefined();await click('Войны и договоры');expect(button('Объявить войну')).toBeUndefined();expect(button('Предложить договор')).toBeUndefined();});

test('incoming attacks show Moscow time, known troops and an actionable unscouted settlement entrance',async()=>{
 const attackAt=Date.parse('2026-12-20T08:30:00Z')/1000;
 const ready={...fixture,clock:attackAt-1800,bases:[{guild_id:0,entries:['Л050']}],
  armies:[{id:'a1',name:'Резерв',at:'base:0',status:'idle',units:{39:10}}],
  incoming_attacks:[
   {id:'siege',action:'siege',label:'Твердыня',sector:'Л051',defender_guild_id:0,attacker_guild_id:null,attack_at:attackAt+3600,troops:null},
   {id:'raid',action:'raid_base',label:'Поселение',sector:'Л050',defender_guild_id:0,attacker_guild_id:null,attack_at:attackAt,troops:37}
  ]};
 api.get.mockResolvedValue({data:ready});
 await render();
 const incoming=container.querySelector('[aria-label="Входящие нападения"]');
 const [raid,siege]=incoming.querySelectorAll('li');
 expect(raid.textContent).toContain('Набег на поселение');
 expect(raid.textContent).toContain('Поселение (Л050)');
 expect(raid.textContent).toContain('Нападающие: Местные войска');
 expect(raid.textContent).toContain('Бойцов: 37');
 expect(raid.textContent).not.toContain('Записались на защиту');
 expect(raid.textContent).toContain('Осталось 30 мин');
 expect(raid.querySelector('time').textContent).toContain('11:30:00 МСК');
 expect(raid.querySelector('time').dateTime).toBe('2026-12-20T08:30:00.000Z');
 expect(siege.textContent).toContain('Осада замка');
 expect(siege.textContent).toContain('Местные войска');
 expect(siege.textContent).toContain('Численность неизвестна');
 expect(siege.textContent).toContain('войдите в Обитель замка');
 expect([...siege.querySelectorAll('button')].map(b=>b.textContent)).toEqual(['К сектору']);
 await click('Усилить гарнизон');
 const panel=container.querySelector('[aria-label="Действия с сектором"]');
 expect(panel.querySelector('h3').textContent).toBe('Л050');
 expect(panel.textContent).toContain('Разведданных нет');
 expect(panel.textContent).not.toContain('Местный склад');
 expect(panel.textContent).not.toContain('Сведения о секторе');
 const [army,action]=panel.querySelectorAll('select');
 expect(army.value).toBe('a1');
 expect([...action.options].map(option=>option.value)).toEqual(['reinforce']);
 await click('Подготовить приказ');
 expect(api.post).not.toHaveBeenCalled();
 await click('Подтвердить приказ');
 expect(api.post).toHaveBeenCalledWith('/frontier-strategy/order',expect.objectContaining({
  kind:'move',args:{army:'a1',sector:'Л050',action:'reinforce'}
 }));
});

test('an active alliance permits reinforcement at an unscouted allied entrance, while expired alliances and ordinary members do not',async()=>{
 const ready={...fixture,bases:[{guild_id:0,entries:['Л049']},{guild_id:1,entries:['Л050']}],
  armies:[{id:'a1',name:'Дозор',at:'Л049',status:'idle',units:{39:10}}],
  treaties:[{kind:'alliance',guilds:[0,1],status:'active',expires:fixture.clock+600}]};
 api.get.mockResolvedValue({data:ready});
 await render();await click('Выбрать Л050');await click('Отправить отряд');
 let panel=container.querySelector('[aria-label="Действия с сектором"]');
 expect([...panel.querySelectorAll('select')[1].options].map(option=>option.value)).toEqual(['reinforce']);

 api.get.mockResolvedValue({data:{...ready,treaties:[{...ready.treaties[0],expires:fixture.clock}]}});
 await click('Обновить');
 expect(button('Отправить отряд').disabled).toBe(true);
 expect(panel.textContent).toContain('Сначала разведайте сектор');

 const attack={id:'raid',action:'raid_base',sector:'Л049',defender_guild_id:0,attacker_guild_id:null,attack_at:fixture.clock+600,troops:null};
 api.get.mockResolvedValue({data:{...ready,can_manage:false,leader:false,incoming_attacks:[attack]}});
 await click('Обновить');
 expect(button('Усилить гарнизон')).toBeUndefined();
 expect(button('К сектору')).toBeTruthy();
 await click('К сектору');
 panel=container.querySelector('[aria-label="Действия с сектором"]');
 expect(panel.querySelector('h3').textContent).toBe('Л049');
 expect(button('Отправить отряд')).toBeUndefined();
 expect(api.post).not.toHaveBeenCalled();
});

test('a garrison reserve can be formed directly from a warning when all field armies are busy',async()=>{
 api.get.mockResolvedValue({data:{...fixture,bases:[{guild_id:0,entries:['Л050']}],
  armies:[{id:'a1',name:'Дозор',at:'Л049',status:'march',units:{39:10}}],
  incoming_attacks:[{id:'raid',action:'raid_base',sector:'Л050',defender_guild_id:0,attacker_guild_id:null,attack_at:fixture.clock+600,troops:20}]}});
 await render();await click('Усилить гарнизон');
 expect(container.textContent).toContain('Свободных отрядов нет.');
 await click('Сформировать отряд');
 expect(button('Выделить бойцов и припасы')).toBeTruthy();
 expect(api.post).not.toHaveBeenCalled();
});

test('a warning also offers a new reserve when a stationary army is already available',async()=>{
 api.get.mockResolvedValue({data:{...fixture,bases:[{guild_id:0,entries:['Л050']}],
  armies:[{id:'a1',name:'Дозор',at:'Л049',status:'idle',units:{39:10}}],
  incoming_attacks:[{id:'raid',action:'raid_base',sector:'Л050',defender_guild_id:0,attacker_guild_id:null,attack_at:fixture.clock+600,troops:20}]}});
 await render();await click('Усилить гарнизон');
 expect(button('Подготовить приказ')).toBeTruthy();
 expect(button('Сформировать отряд')).toBeTruthy();
 await click('Сформировать отряд');
 expect(container.querySelector('.frontier-formation').open).toBe(true);
 expect(document.activeElement).toBe(container.querySelector('.frontier-formation summary'));
 expect(api.post).not.toHaveBeenCalled();
});

test('a guild siege brings defenders and companions to the abode',async()=>{
 api.get.mockResolvedValue({data:{...fixture,incoming_attacks:[{id:'siege',action:'siege',label:'Твердыня',
  sector:'Л050',defender_guild_id:0,attacker_guild_id:1,attack_at:fixture.clock+600}]}});
 await render();
 const incoming=container.querySelector('[aria-label="Входящие нападения"]');
 expect(incoming.textContent).toContain('войдите в Обитель замка');
 expect(incoming.textContent).toContain('боевые спутники');
 expect(incoming.textContent).not.toContain('Усилить гарнизон');
});

test('the map schedules a player siege without an army',async()=>{
 api.get.mockResolvedValue({data:{...fixture,
  sectors:[{id:'Л050',owner:null,features:[{kind:'castle',name:'Твердыня',owner:1}]}],
  wars:[{status:'active',sides:[[0],[1]],objective:{kind:'castle',sector:'Л050'}}]}});
 await render();
 await click('Выбрать Л050');
 await click('Осадить замок');
 expect(document.querySelector('[role="dialog"]').textContent).toContain('20:00 МСК');
 await click('Подтвердить приказ');
 expect(api.post).toHaveBeenCalledWith('/frontier-strategy/order',expect.objectContaining({
  kind:'siege',args:{sector:'Л050',owner:1}
 }));
});

test('a deputy can accept an allied castle transfer',async()=>{
 api.get.mockResolvedValue({data:{...fixture,leader:false,can_lead_map:true,
  treaties:[{kind:'alliance',guilds:[0,1],status:'active'}],
  castle_offers:[{id:'c1',name:'Твердыня',sector:'Л050',from:1,to:0,expires:fixture.clock+60}]}});
 await render();
 await click('Передача замков · 1');
 await click('Принять замок');
 await click('Подтвердить приказ');
 expect(api.post).toHaveBeenCalledWith('/frontier-strategy/order',expect.objectContaining({
  kind:'accept_castle',args:{offer:'c1'}
 }));
});
test('negotiated peace displays every concession and requires an explicit acceptance',async()=>{api.get.mockResolvedValue({data:{...fixture,peace_offers:[{id:'p1',status:'proposed',terms:[{name:'Л050',mandatory:true,owner:0},{name:'П020',owner:1}],accepted:[1],required:[0,1],expires:1794100000,participants:[0,1]}]}});await render();await click('Войны и договоры');expect(container.textContent).toContain('Цель войны: Л050');expect(container.textContent).toContain('П020');await click('Принять условия');expect(api.post).not.toHaveBeenCalled();await click('Подтвердить приказ');expect(api.post).toHaveBeenCalledWith('/frontier-strategy/order',expect.objectContaining({kind:'accept_peace',args:{offer:'p1'}}));});

test('mirror admin acceptance requires confirmation and shows confirmed rollback',async()=>{api.get.mockImplementation(path=>Promise.resolve({data:path==='/player'?{is_admin:true}:fixture}));api.post.mockResolvedValue({data:{status:'passed',rolled_back:true,actor_unchanged:true,steps:['PASS: откат подтверждён']}});await render();await click('Проверить систему с откатом');expect(api.post).not.toHaveBeenCalled();await click('Запустить проверку');expect(api.post).toHaveBeenCalledWith('/frontier-strategy/self-test',{}, {timeout:120000});expect(container.textContent).toContain('Проверка пройдена. Откат подтверждён.');});

test('guildless admin can complete acceptance without a red membership error or extra refresh',async()=>{
 api.get.mockImplementation(path=>path==='/player'?Promise.resolve({data:{is_admin:true}}):Promise.reject({response:{status:403,data:{detail:'Для приказов нужно состоять в гильдии.'}}}));
 api.post.mockResolvedValue({data:{status:'passed',rolled_back:true,actor_unchanged:true,steps:[]}});
 await render();expect(container.querySelector('[role="alert"]')).toBeNull();
 await click('Проверить систему с откатом');await click('Запустить проверку');
 expect(container.textContent).toContain('Проверка пройдена. Откат подтверждён.');
 expect(button('Проверить систему с откатом').disabled).toBe(false);
 await waitForDialogExit();
 expect(document.querySelector('[role="dialog"]')).toBeNull();
 expect(container.querySelector('[role="alert"]')).toBeNull();
 expect(api.get.mock.calls.filter(([path])=>path==='/frontier-strategy/state')).toHaveLength(1);
});

test('a late initial membership response cannot turn a passed admin test into an error',async()=>{
 let rejectState;
 api.get.mockImplementation(path=>path==='/player'?Promise.resolve({data:{is_admin:true}}):new Promise((resolve,reject)=>{rejectState=reject;}));
 api.post.mockResolvedValue({data:{status:'passed',rolled_back:true,actor_unchanged:true,steps:[]}});
 await render();await click('Проверить систему с откатом');await click('Запустить проверку');
 await act(async()=>rejectState({response:{status:403,data:{detail:'Для приказов нужно состоять в гильдии.'}}}));
 expect(container.textContent).toContain('Проверка пройдена. Откат подтверждён.');
 await waitForDialogExit();expect(container.querySelector('[role="alert"]')).toBeNull();expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test('acceptance does not claim success without unchanged actor confirmation',async()=>{
 api.get.mockImplementation(path=>Promise.resolve({data:path==='/player'?{is_admin:true}:fixture}));
 api.post.mockResolvedValue({data:{status:'passed',rolled_back:true,actor_unchanged:false,steps:[]}});
 await render();await click('Проверить систему с откатом');await click('Запустить проверку');
 expect(container.textContent).toContain('Проверка требует внимания.');expect(container.textContent).not.toContain('Проверка пройдена.');
});

test('all material names match the item catalogue and influence cannot be traded',async()=>{
 api.get.mockResolvedValue({data:{...fixture,armies:[{id:'a1',name:'Дозор',at:'Л050',status:'escort',units:{39:1},players:[],supply:{},cargo:{112:1,114:1,115:1,116:1,117:1,118:1,119:1,120:1,121:1,influence:1},daily:{},connected:true}]}});
 await render();await click('Армии');
 await act(async()=>armyButton('Дозор').click());
 for(const name of ['Железная руда','Брёвна','Мешок угля','Песчаник','Мешок песка','Стекло','Доски','Сталь','Каменный блок','Влияние'])expect(container.textContent).toContain(name+': 1');
 expect(container.textContent).toContain('Охраняет караван');expect(container.textContent).not.toContain('Ресурс 119');
 await click('Поставки и торговля');expect([...container.querySelectorAll('option')].some(option=>option.value==='influence')).toBe(false);
});

test('plant and fish names from the server reach cargo, trade and commodity choices',async()=>{
 api.get.mockResolvedValue({data:{...fixture,resource_names:{1133:'Ромашка',148:'Судак'},tradable_resources:['1133','148','food'],caravans:[{id:'c1',owner:0,at:'Л050',target:'base:0',status:'moving',cargo:{1133:7,148:5}}],trades:[{id:'x1',seller:0,buyer:1,resource:'1133',amount:5,price:100,status:'offered'}]}});
 await render();await click('Поставки и торговля');
 expect(container.textContent).toContain('Ромашка: 7');expect(container.textContent).toContain('Судак: 5');expect(container.textContent).toContain('Ромашка ×5');
 const select=[...container.querySelectorAll('label')].find(l=>l.textContent==='Товар');
 const options=[...document.getElementById(select.htmlFor).options].map(o=>o.value);
 expect(options.sort()).toEqual(['1133','148','food'].sort());
});

test('ordering a purchase uses its own quantities and resources after editing trade and resupply', async () => {
 api.get.mockResolvedValue({data:{...fixture, resource_names:{116:'Песчаник'}, tradable_resources:['116','food','essence']}});
 await render();await click('Поставки и торговля');
 const control = label=>[...container.querySelectorAll('label')].find(l=>l.firstChild.textContent===label).control;
 for(const [label,value] of [['Покупка','essence'],['Купить единиц','10'],['Единиц обеспечения','2'],['Товар','116'],['Товар, единиц','3']]){
  await act(async()=>Simulate.change(control(label),{target:{value}}));
 }
 expect(['Покупка','Купить единиц','Отправить','Единиц обеспечения','Товар','Товар, единиц'].map(label=>control(label).value))
  .toEqual(['essence','10','food','2','116','3']);
 await click('Заказать поставку');
 await click('Подтвердить приказ');
 expect(api.post).toHaveBeenLastCalledWith('/frontier-strategy/order', expect.objectContaining({
  kind:'buy',args:{resource:'essence',amount:10,escort:''},
 }));
});

test('a capture order warns about raids on the eleventh sector',async()=>{
 const lands=Array.from({length:10},(_,i)=>({id:'Г0'+i,owner:0,daily:{},stock:{}}));
 api.get.mockResolvedValue({data:{...fixture,
  sectors:[...lands,{id:'Л050',owner:null,daily:{},stock:{}}],
  armies:[{id:'a1',name:'Дозор',at:'Г00',status:'idle',units:{39:10}}],
  march_routes:{Г00:{Л050:['Г00','Л050']}}
 }});
 await render();
 await click('Выбрать Л050');
 await click('Отправить отряд');
 await click('Подготовить приказ');
 const dialog=document.querySelector('[role="dialog"]');
 expect(dialog.textContent).toContain('11-й сектор');
 expect(dialog.textContent).toContain('тем чаще на неё нападают нейтралы');
 expect(dialog.textContent).toContain('даже если у вас нет замка');
 expect(api.post).not.toHaveBeenCalled();
});

test('an escort blocked at Fargos can be removed before ordering',async()=>{
 api.get.mockResolvedValue({data:{...fixture,purchase_routes:{direct:true,escort:false},
  armies:[{id:'a1',name:'Дозор',at:'base:0',status:'idle',units:{39:10}}]}});
 await render();
 await click('Поставки и торговля');
 await act(async()=>Simulate.change(field('Купить единиц'),{target:{value:'10'}}));
 const escort=[...container.querySelectorAll('label')].find(l=>l.textContent==='Охрана закупки').control;
 await act(async()=>Simulate.change(escort,{target:{value:'a1'}}));
 expect(container.textContent).toContain('Охрана не может войти в Фаргос.');
 expect(button('Заказать поставку').disabled).toBe(true);
 await act(async()=>Simulate.change(escort,{target:{value:''}}));
 expect(button('Заказать поставку').disabled).toBe(false);
 expect(api.post).not.toHaveBeenCalled();
});

test('a blocked Fargos route is shown before a supply order', async()=>{
 api.get.mockResolvedValue({data:{...fixture, purchase_routes:{direct:false,escort:true}}});
 await render();await click('Поставки и торговля');
 await act(async()=>Simulate.change(field('Купить единиц'),{target:{value:'10'}}));
 expect(container.textContent).toContain('Нет пути для доставки из Фаргоса.');
 expect(button('Заказать поставку').disabled).toBe(true);
 expect(api.post).not.toHaveBeenCalled();
});

test('a cancelled battle is displayed as cancelled rather than a draw',async()=>{
 api.get.mockImplementation(path=>Promise.resolve({data:path.includes('/battles/')?{status:'cancelled',sector:'Л050',result:{winner:null,rounds:0,log:['Резерв возвращён']}}:{...fixture,events:[{id:'e1',title:'Бой отменён',battle:'b1'}]}}));
 await render();await click('Донесения');await click('Отчёт о бое');
 const dialog=document.querySelector('[role="dialog"]');expect(dialog.textContent).toContain('Бой отменён.');expect(dialog.textContent).not.toContain('ничья');expect(dialog.textContent).not.toContain('Победитель:');
});

test('a base raid report names the participating troops and explains an early decision on health',async()=>{
 api.get.mockImplementation(path=>Promise.resolve({data:path.includes('/battles/')?
  {status:'finished',kind:'raid_base',sector:'П001',result:{winner:2,rounds:12,
   decision:{reason:'no_damage',health_percent:[64.5,92]},
   participants:[
    {side:1,source:'n9',name:'Местный отряд n9',units:[{id:'118',name:'Эхо-ворон',count:3}]},
    {side:2,source:'home:0',name:'Гарнизон поселения',guild_name:'Тестовая гильдия',units:[{id:'123',name:'Элементаль Звука',count:2}]}
   ],log:['⚔ Жук Грома наносит 7 урона','💚 Элементаль Звука поглощает атаку','☠ Жук Грома повержен']
  }}:{...fixture,events:[{id:'e1',title:'Автобой завершён',battle:'b1'}]}
 }));
 await render();await click('Донесения');await click('Отчёт о бое');
 const dialog=document.querySelector('[role="dialog"]');
 expect(dialog.textContent).toContain('Набег на поселение · П001');
 expect(dialog.textContent).toContain('Победили защитники.');
 expect(dialog.textContent).toContain('64,5% у атакующих и 92% у защитников');
 expect(dialog.querySelector('.frontier-battle-composition section').textContent).toContain('Эхо-ворон × 3');
 expect(dialog.textContent).toContain('Гарнизон поселения · Тестовая гильдия');
 expect(dialog.textContent).toContain('Элементаль Звука × 2');
 await click('Эффекты');
 const log=dialog.querySelector('[aria-label="События боя"]');
 expect(log.textContent).toContain('Элементаль Звука поглощает атаку');
 expect(log.textContent).not.toContain('наносит 7');
 await act(async()=>Simulate.change(dialog.querySelector('input[type=search]'),{target:{value:'дракон'}}));
 expect(dialog.textContent).toContain('Записей 0 из 3');
});

test('battle report counts losses across both armies and exposes killed and wounded by side', async () => {
 const attackers = [
  {side:1,source:'a1',name:'Дозор',units:[
   {id:'118',name:'Эхо-ворон',count:4,dead:2,wounded:1,ready:1,rescued:1,kills:2},
   {id:'117',name:'Жук Грома',count:7,dead:3,wounded:1,ready:3,rescued:0,kills:0},
   {id:'7',name:'Наблюдатель',count:1,dead:0,wounded:0,ready:1,rescued:0,kills:0}]},
  {side:1,source:'a2',name:'Резерв',units:[
   {id:'118',name:'Эхо-ворон',count:2,dead:1,wounded:1,ready:0,rescued:0,kills:0}]},
 ];
 const defenders = {side:2,source:'sector:Л050',name:'Охрана сектора',units:[
  {id:'123',name:'Элементаль Звука',count:2,dead:2,wounded:0,ready:0,rescued:0,kills:6}]};
 api.get.mockImplementation(path=>Promise.resolve({data:path.includes('/battles/')?
  {id:'b1',status:'finished',kind:'capture',sector:'Л050',result:{winner:1,rounds:9,
   casualty_stage:'settled',participants:[...attackers,defenders]}}:
  {...fixture,events:[{id:'e1',title:'Автобой завершён',battle:'b1'}]}}));

 await render();await click('Донесения');await click('Отчёт о бое');
 const dialog = document.querySelector('[role="dialog"]');
 const overview = dialog.querySelector('[aria-label="Сводка. Атакующие"]');
 expect(overview.querySelector('[data-stat="dead"] dd').textContent).toBe('6');
 expect(overview.querySelector('[data-stat="wounded"] dd').textContent).toBe('3');
 expect(overview.querySelector('.frontier-hardest-hit').textContent).toContain('Эхо-ворон · 5');
 expect(dialog.querySelector('table').textContent).toContain('Из раненых спасено лекарями · 1');
 await act(async () => dialog.querySelector('input[type="checkbox"]').click());
 expect(dialog.querySelector('table').textContent).not.toContain('Наблюдатель');
 await click('Защитники');
 const detail = dialog.querySelector('table');
 expect(detail.textContent).toContain('Элементаль ЗвукаВсе погибли');
 expect(detail.querySelector('td[data-stat="kills"]').textContent).toContain('6');
});

test('archive report labels zero-health troops as defeated before medical recovery', async () => {
 api.get.mockImplementation(path=>Promise.resolve({data:path.includes('/battles/')?
  {id:'old-battle',status:'finished',result:{winner:1,rounds:3,casualty_stage:'battle_end',participants:[
   {side:1,source:'a1',name:'Дозор',units:[{id:'118',name:'Эхо-ворон',count:1,dead:1,wounded:0,ready:0,rescued:0}]},
  ]}}:{...fixture,events:[{id:'e1',title:'Автобой завершён',battle:'old-battle'}]}}));
 await render();await click('Донесения');await click('Отчёт о бое');
 const dialog = document.querySelector('[role="dialog"]');
 expect(dialog.textContent).toContain('до помощи лекарей');
 expect(dialog.querySelector('thead [data-stat="dead"]').textContent).toBe('Выбиты');
 expect(dialog.querySelector('thead [data-stat="kills"]')).toBeNull();
});


test('battle recruitment essence is distinct from supplies, shows reserve and own coalition share',async()=>{
 api.get.mockImplementation(path=>Promise.resolve({data:path.includes('/battles/')?
   {status:'finished',sector:'Л050',result:{winner:1,rounds:2,log:[],recruitment_rewards:{0:4500000,1:9000000}}}:
   {...fixture,recruitment:{current:500,capacity:500,pending_rewards:3.5,battle_reward_percent:5},
   events:[{id:'e1',title:'Получена эссенция найма за победу',recruitment_essence:4.5,battle:'b1'}]}}));
 await render();await click('Донесения');
 expect(container.textContent).toContain('Эссенция найма: 500 / 500');
 expect(container.textContent).toContain('Награды в резерве: 3,5');
 expect(container.textContent).toContain('Эссенция найма за бой: +4,5');
 await click('Отчёт о бое');
 const dialog=document.querySelector('[role="dialog"]');
 expect(dialog.textContent).toContain('Эссенция найма вашей гильдии: +4,5');
 expect(dialog.textContent).not.toContain('+9');
});


test('production strategy requires authenticated server availability and keeps mirror tools hidden',async()=>{
 const previous=window.location;
 Object.defineProperty(window,'location',{configurable:true,value:{hostname:'adaliagame.ru'}});
 try{
  await act(async()=>root.render(<FrontierCommand enabled={false}/>));
  expect(container.textContent).toBe('');expect(api.get).not.toHaveBeenCalled();
  await act(async()=>root.render(<FrontierCommand enabled/>));
  expect(api.get).toHaveBeenCalledWith('/frontier-strategy/state');
  expect(api.get).not.toHaveBeenCalledWith('/player');
  expect(container.textContent).toContain('Публичная сетка');
  expect(container.textContent).not.toContain('Проверка администратора зеркала');
  expect(api.post).not.toHaveBeenCalled();
 }finally{Object.defineProperty(window,'location',{configurable:true,value:previous});}
});

test('polygon attendance uses the current warning and lets the player withdraw', async () => {
  const submit = jest.fn().mockResolvedValue({data:{message:'Готово'}});
  const attack = {id:'o1', action:'capture', sector:'Л050', side:'attacker', count:0,
    announced_at:fixture.clock, attack_at:fixture.clock+600, joined:false};
  const show = joined => act(async () => root.render(<FrontierCommand polygon={{
    id:'test', submit, data:{...fixture,field_attendance:[{...attack,joined}]}
  }}/>));
  await show(false);
  await click('Записаться на бой');
  await click('Подтвердить приказ');
  await waitForDialogExit();
  await show(true);
  await click('Отменить участие');
  await click('Подтвердить приказ');
  expect(submit.mock.calls.map(([request])=>request.args)).toEqual([true,false].map(join=>({
    attack_id:'o1',announced_at:fixture.clock,join
  })));
  expect(api.post).not.toHaveBeenCalled();
});

test('the formation displays weighted capacity and refuses excess before confirmation',async()=>{
 api.get.mockResolvedValue({data:{...fixture,unit_costs:{39:{weight:8,daily:{food:2,essence:1}}},balances:{food:90,essence:90}}});
 await render();await click('Армии');
 const quantity=container.querySelector('.frontier-command-roster input');
 await act(async()=>Simulate.change(quantity,{target:{value:'12'}}));
 expect(container.textContent).toContain('Нагрузка 96 / 94');
 expect(button('Выделить бойцов и припасы').disabled).toBe(true);
 await act(async()=>Simulate.change(quantity,{target:{value:'10'}}));
 expect(container.textContent).toContain('Провиант 40 · Эссенция 20');
 expect(button('Выделить бойцов и припасы').disabled).toBe(false);
});

test('selecting a Pragmatist changes both reserves and enables a previously unaffordable march',async()=>{
 api.get.mockResolvedValue({data:{...fixture,unit_costs:{39:{weight:1,daily:{food:2,essence:1}}},
  balances:{food:32,essence:16},commanders:[...fixture.commanders,
   {id:'hero:Квартирмейстер',name:'Квартирмейстер',capacity:80,upkeep_discount_percent:20}]}});
 await render();await click('Армии');
 const quantity=container.querySelector('.frontier-command-roster input');
 await act(async()=>Simulate.change(quantity,{target:{value:'10'}}));
 expect(button('Выделить бойцов и припасы').disabled).toBe(true);
 const commander=container.querySelector('.frontier-formation select');
 await act(async()=>Simulate.change(commander,{target:{value:'hero:Квартирмейстер'}}));
 expect(container.textContent).toContain('Провиант 32 · Эссенция 16');
 expect(button('Выделить бойцов и припасы').disabled).toBe(false);
});

test('stale castle intelligence does not authorize reinforcement',async()=>{
 api.get.mockResolvedValue({data:{...fixture,sectors:[{id:'Л050',owner:null,stale:true,features:[{kind:'castle',owner:0,name:'Замок'}]}],
  armies:[{id:'a1',name:'Дозор',status:'idle',at:'base:0',units:{39:1}}]}});
 await render();await click('Выбрать Л050');
 expect(button('Отправить отряд').disabled).toBe(true);
 expect(container.textContent).toContain('Сначала разведайте сектор');
});

test.each(['adaliagame.ru', 'test.adaliagame.ru'])('a live field battle report is not shown as calculating on %s', async hostname => {
 const previous = window.location;
 Object.defineProperty(window, 'location', {configurable: true, value: {hostname}});
 try {
  const battle = {id: 'b1', sector: 'Л050', kind: 'capture', status: 'live',
   attendance: {mode: 'manual', attacker: [7], defender: [9], army_level: 100}};
  api.get.mockImplementation(path => Promise.resolve({data: path.endsWith('/b1')
   ? {...battle, result: null}
   : {...fixture, field_battles: [{...battle, participating: true}]}}));
  await act(async () => root.render(<FrontierCommand enabled/>));
  await click('Отчёт о бое');
  const dialog = document.querySelector('[role="dialog"]');
  expect(dialog.textContent).toContain('Бой продолжается.');
  expect(dialog.textContent).not.toContain('Бой рассчитывается.');
 } finally {
  Object.defineProperty(window, 'location', {configurable: true, value: previous});
 }
});

const base = {id:'a1',name:'Дозор',at:'base:0',status:'idle',units:{39:10},players:[9],commander_player:9,readiness:1};
const war = {id:'w1',status:'active',score:0,objective:{kind:'sector',sector:'Л050'},sides:[[0],[1]]};
const scenario = {...fixture,player_id:7,bases:[{guild_id:0,entries:['Л050']},{guild_id:1,entries:['Л051','Л050']}],
 sectors:[{id:'Л050',owner:1,features:[],daily:{food:30}}],armies:[base],wars:[war],
 march_routes:{'base:0':{Л050:['base:0','Л050']}}};

test('war offers no settlement raid even with a known reachable entrance',async()=>{
 api.get.mockResolvedValue({data:scenario});
 await render();
 await click('Армии');
 await act(async()=>armyButton('Дозор').click());
 expect(button('Набег на базу')).toBeUndefined();
 expect(container.textContent).not.toContain('Поселение противника');
 expect(api.post).not.toHaveBeenCalled();
});

test('a commander cannot leave or join their own army',async()=>{
 api.get.mockResolvedValue({data:{...scenario,armies:[{...base,commander_player:7,players:[7]}]}});
 await render();
 await click('Армии');
 await act(async()=>armyButton('Дозор').click());
 expect(button('Покинуть отряд')).toBeUndefined();
 expect(button('Сопровождать')).toBeUndefined();
 expect(container.textContent).toContain('Вы командуете этим отрядом.');
});
