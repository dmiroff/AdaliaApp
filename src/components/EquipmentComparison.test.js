import { render, screen, fireEvent } from '@testing-library/react';
import EquipmentComparison from './EquipmentComparison';
import api from '../http/apiClient';

jest.mock('../http/apiClient', () => ({ get: jest.fn() }));

test('preview is fetched when opened and follows the selected ring slot', async () => {
  api.get.mockResolvedValue({data: {before: {max_health: 100, defence: 12, main_weapon_damage: 25},
    after: {max_health: 120, defence: 13, main_weapon_damage: 25}}});
  const {container} = render(<EquipmentComparison item={{id: 42, is_equippable: true, type: 'ring'}}
    player={{inventory_new: {'42': {count: 1}}}}/>);
  expect(api.get).not.toHaveBeenCalled();
  container.querySelector('details').open = true;
  fireEvent(container.querySelector('details'), new Event('toggle'));
  expect((await screen.findByText('(+20)')).parentElement).toHaveTextContent('120 (+20)');
  fireEvent.change(screen.getByRole('combobox'), {target: {value:'ring_2'}});
  expect(api.get).toHaveBeenLastCalledWith('/character/equipment-preview/42',
    expect.objectContaining({params:{slot:'ring_2'}}));
});
