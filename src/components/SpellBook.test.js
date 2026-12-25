import React from 'react';
import {render,screen,fireEvent,waitFor,within} from '@testing-library/react';
import SpellBook from './SpellBook';
import GameDraftKeyboard from './GameDraftKeyboard';
import {normalizeKeyboard} from '../utils/gameDraftProtocol';
import {spellKeyboardGroups} from '../utils/spellBook';
import api from '../http/apiClient';
jest.mock('../http/apiClient',()=>({get:jest.fn(),post:jest.fn(),put:jest.fn()}));
const spells={'Луч':{damage_type:'light'},'Огонь':{damage_type:'fire'},'1':{damage_type:'ice'}};
beforeEach(()=>{jest.clearAllMocks();localStorage.clear();api.get.mockResolvedValue({data:{prepared_magic:spells,order:['Луч','Огонь','1']}});});

test('group by element and save exact order without casting a spell',async()=>{
 api.post.mockResolvedValue({data:{prepared_magic:spells,order:['Огонь','1','Луч']}});
 render(<SpellBook spells={spells}/>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'По стихиям'})).toBeEnabled());
 fireEvent.click(screen.getByRole('button',{name:'По стихиям'}));
 expect(api.post).not.toHaveBeenCalled();
 expect(screen.getByLabelText('Позиция: Огонь')).toHaveValue('0');
 fireEvent.click(screen.getByRole('button',{name:'Сохранить порядок'}));
 await screen.findByText(/Порядок сохранён/);
 expect(api.post).toHaveBeenCalledWith('/player/spells/order',{order:['Огонь','1','Луч']});
});

test('mobile position selection persists numeric spell names and stale-save message',async()=>{
 api.post.mockRejectedValue({response:{status:409,data:{detail:'Список заклинаний изменился.'}}});
 render(<SpellBook spells={spells}/>);
 await waitFor(()=>expect(screen.getByLabelText('Позиция: 1')).toBeEnabled());
 fireEvent.change(screen.getByLabelText('Позиция: 1'),{target:{value:'0'}});
 fireEvent.click(screen.getByRole('button',{name:'Сохранить порядок'}));
 await screen.findByRole('alert');
 expect(api.post.mock.calls[0][1].order).toEqual(['1','Луч','Огонь']);
 expect(screen.getByRole('alert')).toHaveTextContent('Список заклинаний изменился.');
});

test('more than twenty spell buttons stay visible and keep payload/revision',()=>{
 const book=Array.from({length:25},(_,i)=>({key:'Заклинание '+i,element:i%2?'fire':'ice'}));
 const keyboard=normalizeKeyboard({inline:true,buttons:book.map(s=>[{action:{type:'text',label:s.key,payload:{action_selected:'Spells'}}}])});
 const onCommand=jest.fn();render(<GameDraftKeyboard keyboard={keyboard} spellbook={book} onCommand={onCommand} revision="91" sourceId="91"/>);
 expect(screen.getAllByRole('button')).toHaveLength(25);
 fireEvent.click(screen.getByRole('button',{name:'Заклинание 24'}));
 expect(onCommand).toHaveBeenCalledWith('Заклинание 24','91','Заклинание 24',{action_selected:'Spells'},'91');
 fireEvent.click(screen.getByLabelText('Группировать заклинания по стихиям'));
 expect(screen.getByRole('heading',{name:'Мой порядок'})).toBeInTheDocument();
});

test('ordinary keyboards are not regrouped',()=>{
 expect(spellKeyboardGroups({rows:[[{command:'Где я',payload:{}}]]},[{key:'X',element:'fire'}],true)).toBeNull();
});

test('a saved set takes the visible order, can be dragged, and reports skipped spells on restore', async () => {
  const endpoint = '/player/spells/loadouts';
  const empty = { purchased: true, unavailable: null, loadouts: [] };
  const savedSet = {
    id: 'my-set',
    name: 'На рейд',
    spells: [{ key: 'Огонь', element: 'fire' }, { key: '1', element: 'ice' }, { key: 'Луч', element: 'light' }],
  };
  api.get.mockImplementation(path => Promise.resolve({ data: path === endpoint ? empty : {
    prepared_magic: spells, order: ['Луч', 'Огонь', '1'],
  } }));
  api.post.mockResolvedValueOnce({ data: { ...empty, id: savedSet.id, loadouts: [savedSet] } });
  api.put.mockResolvedValue({ data: { ...empty, loadouts: [{
    ...savedSet, spells: [savedSet.spells[1], savedSet.spells[0], savedSet.spells[2]],
  }] } });
  const restored = { '1': spells['1'], 'Огонь': spells['Огонь'] };
  api.post.mockResolvedValueOnce({ data: {
    name: savedSet.name, restored: 2, order: ['1', 'Огонь'], prepared_magic: restored,
    skipped: [{ name: 'Луч', reason: 'Нет доступа к знаку Света.' }],
  } });

  const onSaved = jest.fn();
  render(<SpellBook spells={spells} onSaved={onSaved} />);
  const group = screen.getByRole('button', { name: 'По стихиям' });
  await waitFor(() => expect(group).toBeEnabled());
  fireEvent.click(group);
  fireEvent.click(screen.getByRole('button', { name: 'Сохранённые наборы' }));
  const panel = within(screen.getByRole('region', { name: 'Сохранённые наборы заклинаний' }));
  fireEvent.change(await panel.findByLabelText('Название нового набора'), { target: { value: savedSet.name } });
  fireEvent.click(panel.getByRole('button', { name: 'Записать текущие заклинания' }));
  await panel.findByText('Набор записан.');
  expect(api.post).toHaveBeenNthCalledWith(1, endpoint, { name: savedSet.name, order: ['Огонь', '1', 'Луч'] });

  const first = panel.getByLabelText('Позиция: Огонь').closest('.spell-book-card');
  const second = panel.getByLabelText('Позиция: 1').closest('.spell-book-card');
  const dataTransfer = { setData: jest.fn() };
  fireEvent.dragStart(first, { dataTransfer });
  fireEvent.dragOver(second, { dataTransfer });
  expect(first.style.order).toBe('1');
  expect(second.style.order).toBe('0');
  expect(panel.getByRole('button', { name: 'Сохранить изменения' })).toBeDisabled();
  fireEvent.drop(second, { dataTransfer });
  expect(panel.getByLabelText('Позиция: Огонь')).toHaveValue('1');
  fireEvent.click(panel.getByRole('button', { name: 'Сохранить изменения' }));
  await panel.findByText('Изменения набора сохранены.');
  expect(api.put).toHaveBeenCalledWith(`${endpoint}/my-set`, {
    name: savedSet.name, order: ['1', 'Огонь', 'Луч'],
  });
  fireEvent.click(panel.getByRole('button', { name: 'Восстановить набор' }));
  await panel.findByText(/Нет доступа к знаку Света/);
  expect(api.post).toHaveBeenNthCalledWith(2, `${endpoint}/my-set/restore`);
  expect(onSaved).toHaveBeenCalledWith(restored);
});
