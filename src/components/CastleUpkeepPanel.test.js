import React from 'react';
import {render, screen, fireEvent, waitFor} from '@testing-library/react';
import CastleUpkeepPanel from './CastleUpkeepPanel';
import api from '../http/apiClient';

jest.mock('../http/apiClient', () => ({get:jest.fn(), post:jest.fn()}));
const castle = {id: 1,name:'Замок Льда',weekly_price:100000,levels:{storage_lvl:2,alchemist_lvl:1,runestones_lvl:1,barracs_lvl:0},enabled:true,next_charge:'2026-12-28'};
const data = (can_manage=true, row=castle) => ({guild_id:2,can_manage,exempt:false,gold:200000,castles:[row]});
beforeEach(() => { jest.clearAllMocks(); });

test('leader can choose weekly upkeep by castle', async () => {
  api.get.mockResolvedValue({data:data()});
  const onChanged=jest.fn();
  api.post.mockResolvedValueOnce({data:data(true,{...castle,enabled:false})});
  render(<CastleUpkeepPanel guildId={2} onChanged={onChanged}/>);
  await screen.findByText('Замок Льда');
  fireEvent.click(screen.getByRole('button',{name:'Отключить автооплату'}));
  await screen.findByRole('button',{name:'Включить автооплату'});
  expect(api.post).toHaveBeenCalledWith('/frontier-economy/castle-upkeep',{guild_id:2,castle_id:1,command:'disable'});
  expect(screen.queryByRole('button',{name:/Оплатить .*монет/})).not.toBeInTheDocument();
  expect(onChanged).toHaveBeenCalledTimes(1);
});

test('a member can view but cannot change upkeep', async () => {
  api.get.mockResolvedValue({data:data(false)});
  render(<CastleUpkeepPanel guildId={2}/>);
  await screen.findByText('Замок Льда');
  expect(screen.queryByRole('button',{name:'Отключить автооплату'})).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/Оплатить .*монет/})).not.toBeInTheDocument();
});
