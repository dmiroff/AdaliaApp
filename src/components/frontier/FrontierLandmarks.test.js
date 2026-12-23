import React from 'react';
import {render,screen,fireEvent} from '@testing-library/react';
import FrontierLandmarks from './FrontierLandmarks';
const site={type:'gold',name:'Золотой тракт',description:'+3% золота',category:'личный',sector_id:'П052',available:true,supplied:true,ready_at:1};
const info={owned:[site],catalogue:[site],selected:[],active:[],next_change_at:0};
test('captured landmark shows art and command uses the selected type',()=>{
  const order=jest.fn();render(<FrontierLandmarks data={{clock:10,leader:true,landmarks:info}} order={order}/>);
  expect(screen.getByAltText('Золотой тракт').getAttribute('src')).toContain('/maps/landmarks/gold.webp');
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Сохранить набор'));
  expect(order.mock.calls[0].slice(0,2)).toEqual(['select_landmarks',{types:['gold']}]);
});
test('officer can view art but cannot select effects',()=>{
  render(<FrontierLandmarks data={{clock:10,leader:false,landmarks:info}} order={jest.fn()}/>);
  expect(screen.getByRole('checkbox').disabled).toBe(true);
  expect(screen.queryByText('Сохранить набор')).toBeNull();
});
