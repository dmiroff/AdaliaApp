import React from 'react';
import {render, screen, fireEvent, waitFor} from '@testing-library/react';
import CastleUpkeepPanel from './CastleUpkeepPanel';
import api from '../http/apiClient';

jest.mock('../http/apiClient', () => ({get:jest.fn(), post:jest.fn()}));
const castle = {id: 1,name:'Замок Льда',daily_price:100000,levels:{storage_lvl:2,alchemist_lvl:1,runestones_lvl:1,barracs_lvl:0},enabled:true,debt:25000,deadline:'2026-12-28'};
const data = (can_manage=true, row=castle) => ({guild_id:2,can_manage,exempt:false,gold:200000,castles:[row]});
beforeEach(() => { jest.clearAllMocks(); });

test('leader can choose upkeep by castle and pay debt from treasury', async () => {
  api.get.mockResolvedValue({data:data()});
  const onChanged=jest.fn();
  api.post.mockResolvedValueOnce({data:data(true,{...castle,enabled:false})}).mockResolvedValueOnce({data:data(true,{...castle,enabled:false,debt:0,deadline:null})});
  render(<CastleUpkeepPanel guildId={2} onChanged={onChanged}/>);
  await screen.findByText('Замок Льда');
  fireEvent.click(screen.getByRole('button',{name:'Отключить автооплату'}));
  await screen.findByRole('button',{name:'Включить автооплату'});
  expect(api.post).toHaveBeenCalledWith('/frontier-economy/castle-upkeep',{guild_id:2,castle_id:1,command:'disable'});
  fireEvent.click(screen.getByRole('button',{name:/Оплатить .*монет/}));
  await waitFor(()=>expect(screen.queryByRole('button',{name:/Оплатить .*монет/})).not.toBeInTheDocument());
  expect(api.post).toHaveBeenLastCalledWith('/frontier-economy/castle-upkeep',{guild_id:2,castle_id:1,command:'pay'});
  expect(onChanged).toHaveBeenCalledTimes(2);
});

test('a member can view but cannot change upkeep', async () => {
  api.get.mockResolvedValue({data:data(false)});
  render(<CastleUpkeepPanel guildId={2}/>);
  await screen.findByText('Замок Льда');
  expect(screen.queryByRole('button',{name:'Отключить автооплату'})).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/Оплатить .*монет/})).not.toBeInTheDocument();
});
