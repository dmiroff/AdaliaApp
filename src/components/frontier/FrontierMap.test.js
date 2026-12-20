import React from 'react';
import {createRoot} from 'react-dom/client';
import {act,Simulate} from 'react-dom/test-utils';
import FrontierMap from './FrontierMap';
import {nearestBoundary} from './geometry';
import api from '../../http/apiClient';
import grid from '../../../public/maps/westlands-grid.json';
jest.mock('../../http/apiClient',()=>({__esModule:true,default:{get:jest.fn(),post:jest.fn()}}));
let container,root;
const boundary=grid.boundaries.find(b=>b.biome==='Wild_lands_forest');
const [[ax,ay],[bx,by]]=boundary.segments[0];
const point={x:(ax+bx)/2,y:(ay+by)/2};
const button=name=>[...document.querySelectorAll('button')].find(b=>b.textContent===name);
const click=async name=>act(async()=>Simulate.click(button(name)));
const choose=async()=>{
 const svg=container.querySelector('svg');
 await act(async()=>{Simulate.pointerDown(svg,{pointerId:1,button:0,clientX:point.x,clientY:point.y});Simulate.pointerUp(svg,{pointerId:1,clientX:point.x,clientY:point.y});});
};
beforeEach(()=>{
 jest.clearAllMocks();global.IS_REACT_ACT_ENVIRONMENT=true;
 global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>grid});
 api.get.mockResolvedValue({data:{can_place:true,intent:'found',biome:'Wild_lands_forest',guild_name:'Гильдия',position:null}});
 container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
 SVGElement.prototype.setPointerCapture=()=>{};
 SVGElement.prototype.getScreenCTM=()=>({a:1,inverse:()=>({})});
 SVGElement.prototype.createSVGPoint=()=>({x:0,y:0,matrixTransform(){return {x:this.x,y:this.y};}});
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();});
const render=async()=>act(async()=>root.render(<FrontierMap/>));

test.each([false,true])('full map framing and zoom stay within the artwork (tactical %s)',async tactical=>{
 await act(async()=>root.render(<FrontierMap tactical={tactical} polygon/>));
 const svg=container.querySelector('.frontier-map-canvas');
 const viewBox=()=>svg.getAttribute('viewBox').split(' ').map(Number);
 const fullBounds=[0,0,grid.width,grid.height];
 expect(viewBox()).toEqual(fullBounds);

 await act(async()=>Simulate.click(container.querySelector('[aria-label="Приблизить карту"]')));
 const [, , width, height]=viewBox();
 expect(width).toBeLessThan(grid.width);
 expect(width/height).toBeCloseTo(grid.width/grid.height);

 const start={pointerId:1,button:0,clientX:100,clientY:100};
 const end={...start,clientX:-grid.width,clientY:grid.height};
 await act(async()=>{
  Simulate.pointerDown(svg,start);
  Simulate.pointerMove(svg,end);
  Simulate.pointerUp(svg,end);
 });
 expect(viewBox()).toEqual([grid.width-width,0,width,height]);

 await click('Вся область');
 expect(viewBox()).toEqual(fullBounds);
});

test('snapping stays within the allowed biome',()=>{
 expect(nearestBoundary(grid,'Wild_lands_forest',point).boundary_id).toBe(boundary.id);
 expect(nearestBoundary(grid,'Wild_lands_mountains',point).boundary_id).not.toBe(boundary.id);
});

test.each(['found','place'])('leader confirms a %s position before the request is sent',async intent=>{
 api.get.mockResolvedValue({data:{can_place:true,intent,biome:'Wild_lands_forest',guild_name:'Гильдия',position:null}});
 const saved={boundary_id:boundary.id,biome:'Wild_lands_forest',...point};
 api.post.mockResolvedValue({data:{position:saved,message:'Место сохранено'}});
 await render();await choose();
 expect(api.post).not.toHaveBeenCalled();
 await click(intent==='found'?'Основать поселение здесь':'Закрепить место поселения');
 expect(api.post).not.toHaveBeenCalled();
 await click('Подтвердить место');
 expect(api.post).toHaveBeenCalledWith('/frontier-map/settlement',expect.objectContaining({intent,boundary_id:boundary.id,version:grid.version}));
 expect(container.textContent).toContain('Место сохранено');
 expect(container.querySelector('[aria-label="Поселение вашей гильдии"]')).toBeTruthy();
 expect(button('Основать поселение здесь')).toBeUndefined();
});

test('read-only members cannot select a place',async()=>{
 api.get.mockResolvedValue({data:{can_place:false,reason:'Место выбирает глава гильдии.',position:null}});
 await render();await choose();
 expect(container.textContent).toContain('Место выбирает глава гильдии.');
 expect(container.querySelector('[aria-label="Выбранное место"]')).toBeNull();
 expect(api.post).not.toHaveBeenCalled();
});

test('a missing settlement API leaves the map available for viewing without a raw 404 error',async()=>{
 api.get.mockRejectedValue({response:{status:404,data:{detail:'Not Found'}}});
 await render();await choose();
 expect(container.textContent).not.toContain('Not Found');
 expect(container.textContent).toContain('Выбор места поселения пока недоступен. Карту можно просматривать.');
 expect(container.querySelector('[role="alert"]')).toBeNull();
 expect(container.querySelectorAll('svg polygon')).toHaveLength(512);
 expect(container.querySelectorAll('[aria-label="Западная дорога"] path')).toHaveLength(2);
 expect(container.querySelector('[aria-label="Выбранное место"]')).toBeNull();
 expect(api.post).not.toHaveBeenCalled();
 const svg=container.querySelector('svg'),before=svg.getAttribute('viewBox');
 await act(async()=>Simulate.click(container.querySelector('[aria-label="Приблизить карту"]')));
 expect(svg.getAttribute('viewBox')).not.toBe(before);
});

test('read-only fallback does not conceal a failure to load the map itself',async()=>{
 api.get.mockRejectedValue({response:{status:404,data:{detail:'Not Found'}}});
 global.fetch.mockResolvedValue({ok:false});
 await render();
 expect(container.textContent).toContain('Не удалось загрузить сетку карты.');
 expect(container.querySelector('svg')).toBeNull();
});

test('scouted sectors use guild ownership fills and neutral guards are grey',async()=>{
 api.get.mockResolvedValue({data:{can_place:false,position:null}});
 const [a,b,c]=grid.sectors;
 await act(async()=>root.render(<FrontierMap strategy={{guild_id:0,guild_name:'Свои',guild_colours:{0:'#d95b43'},sectors:[{id:a.id,element:'Death',owner:null},{id:b.id,element:'Light',owner:0}],bases:[],armies:[],enemy_armies:[],caravans:[]}}/>));
 const polygon=id=>container.querySelector(`polygon[data-sector-id="${id}"]`);
 expect(polygon(a.id).getAttribute('fill')).toBe('#808080');
 expect(polygon(b.id).getAttribute('fill')).toBe('#d95b43');
 expect(polygon(b.id).getAttribute('stroke')).toBe('#fff4c7');
 expect(polygon(c.id).getAttribute('fill')).toBe('none');
 expect(polygon(c.id).textContent).toContain('Не разведан');
 expect(container.querySelector('[aria-label="Владельцы секторов"]').textContent).toContain('Защитники Обителей');
});

test('a collision does not place the settlement optimistically',async()=>{
 api.post.mockRejectedValue({response:{data:{detail:'Рядом уже есть поселение.'}}});
 await render();await choose();await click('Основать поселение здесь');await click('Подтвердить место');
 expect(container.querySelector('[role="alert"]').textContent).toContain('Рядом уже есть поселение.');
 expect(container.querySelector('[aria-label="Поселение вашей гильдии"]')).toBeNull();
 expect(button('Основать поселение здесь')).toBeTruthy();
});


test('ordinary mirror map loads known ownership without revealing unexplored sectors',async()=>{
 const [a,b]=grid.sectors;
 api.get.mockImplementation(path=>Promise.resolve({data:path==='/frontier-strategy/state'?{available:true,guild_id:0,guild_name:'Свои',guild_colours:{0:'#dc008a',4:'#2ca9de'},guilds:[{id:4,name:'Соседи',colour:'#2ca9de'}],sectors:[{id:a.id,owner:4,element:'Fire'}],bases:[],armies:[],caravans:[]}: {can_place:false,position:null}}));
 await render();
 expect(container.querySelector(`polygon[data-sector-id="${a.id}"]`).getAttribute('fill')).toBe('#2ca9de');
 expect(container.querySelector(`polygon[data-sector-id="${b.id}"]`).getAttribute('fill')).toBe('none');
 expect(api.post).not.toHaveBeenCalled();
});

test('tapping selects a sector, dragging and pinching do not, and the same selection is available from the list',async()=>{
 api.get.mockResolvedValue({data:{can_place:false,position:null}});
 const onSector=jest.fn();
 const [first,second]=grid.sectors;
 await act(async()=>root.render(<FrontierMap strategy={null} onSector={onSector}/>));
 const svg=container.querySelector('svg');
 const at=(sector,pointerId=1)=>({pointerId,clientX:sector.label[0],clientY:sector.label[1],button:0});
 await act(async()=>{
  Simulate.pointerDown(svg,at(first));
  Simulate.pointerUp(svg,at(first));
 });
 expect(onSector).toHaveBeenLastCalledWith(first.id);
 await act(async()=>{
  Simulate.pointerDown(svg,at(first));
  Simulate.pointerMove(svg,{...at(first),clientX:first.label[0]+30});
  Simulate.pointerUp(svg,{...at(first),clientX:first.label[0]+30});
  Simulate.pointerDown(svg,at(first));
  Simulate.pointerDown(svg,at(second,2));
  Simulate.pointerMove(svg,{...at(second,2),clientX:second.label[0]+25});
  Simulate.pointerUp(svg,at(second,2));
  Simulate.pointerUp(svg,at(first));
 });
 expect(onSector).toHaveBeenCalledTimes(1);
 const select=container.querySelector('.frontier-sector-picker select');
 await act(async()=>Simulate.change(select,{target:{value:second.id}}));
 expect(onSector).toHaveBeenLastCalledWith(second.id);
 expect(api.post).not.toHaveBeenCalled();
});

test('the tactical map explains its sites and can refocus the selected sector after reset',async()=>{
 const id='С060';
 const strategy={sectors:[{id,owner:null,features:[{kind:'dungeon',name:'Пещера'}]}]};
 const onSector=jest.fn();
 function SelectableMap(){
  const [sector,setSector]=React.useState('');
  return <FrontierMap tactical polygon strategy={strategy} activeSector={sector}
    onSector={value=>{onSector(value);setSector(value);}}/>;
 }
 await act(async()=>root.render(<SelectableMap/>));
 const svg=container.querySelector('svg');
 const legend=container.querySelector('[aria-label="Обозначения на карте"]');
 expect(legend.closest('details')).toBeNull();
 expect(legend.textContent).toContain('⛏Подземелье');
 expect([...svg.querySelectorAll('text')].find(text=>text.querySelector('title')?.textContent==='Пещера').textContent).toBe('Пещера⛏');
 const overview=svg.getAttribute('viewBox');
 const search=container.querySelector('input[type="search"]');
 await act(async()=>Simulate.change(search,{target:{value:'c060'}}));
 await act(async()=>Simulate.submit(search.form));
 expect(onSector).toHaveBeenCalledWith(id);
 const focus=svg.getAttribute('viewBox');
 expect(focus).not.toBe(overview);
 await click('Вся область');
 expect(svg.getAttribute('viewBox')).toBe(overview);
 await click(`К сектору ${id}`);
 expect(svg.getAttribute('viewBox')).toBe(focus);
 expect(onSector).toHaveBeenCalledTimes(1);
});

test('an incoming attack opens and focuses the requested sector without sending a map command',async()=>{
 const id=grid.sectors[5].id;
 const strategy={sectors:[]};
 const onSector=jest.fn(),focus={sector:id,action:'reinforce'};
 await act(async()=>root.render(<FrontierMap tactical polygon strategy={strategy}
  activeSector={id} onSector={onSector} focusSector={focus}/>));
 const svg=container.querySelector('svg');
 const focused=svg.getAttribute('viewBox');
 expect(focused).not.toBe(`0 0 ${grid.width} ${grid.height}`);
 await click('Вся область');
 expect(svg.getAttribute('viewBox')).toBe(`0 0 ${grid.width} ${grid.height}`);
 await act(async()=>root.render(<FrontierMap tactical polygon strategy={strategy}
  activeSector={id} onSector={onSector} focusSector={{...focus}}/>));
 expect(svg.getAttribute('viewBox')).toBe(focused);
 expect(onSector).not.toHaveBeenCalled();
 expect(api.post).not.toHaveBeenCalled();
});

test('opening a march on the tactical map keeps the map open and zooms to a chosen step',async()=>{
 const [from,next,target]=grid.sectors.map(sector=>sector.id);
 const strategy={guild_id:1,clock:1794000000,
   armies:[{id:'a1',name:'Дозор',status:'march',at:from,units:{1:2}}],
   orders:[{id:'o1',owner:1,kind:'army',army:'a1',target,step:0,path:[from,next,target],next:1794000060}]};
 const onArmy=jest.fn(),onSector=jest.fn();
 await act(async()=>root.render(<FrontierMap tactical polygon onSector={onSector} onArmy={onArmy} strategy={strategy}/>));
 const svg=container.querySelector('svg');
 const route=svg.querySelector('[data-frontier-route="o1"] path');
 const tap={pointerId:1,clientX:108,clientY:100,button:0};
 await act(async()=>{Simulate.pointerDown(route,tap);Simulate.pointerUp(svg,tap);});
 const preview=container.querySelector('[aria-label="Сведения об операции"]');
 expect(preview.textContent).toContain('Дозор');
 expect(preview.textContent).toContain('1 мин 0 с');
 expect(preview.querySelector('[aria-current=step]').textContent).toContain(from);
 expect(onArmy).not.toHaveBeenCalled();
 expect(onSector).not.toHaveBeenCalled();
 const before=svg.getAttribute('viewBox');
 await act(async()=>Simulate.click(preview.querySelectorAll('.frontier-route-steps button')[1]));
 expect(svg.getAttribute('viewBox')).not.toBe(before);
 await click('Открыть в «Армиях»');
 expect(onArmy).toHaveBeenCalledWith('a1');
});
