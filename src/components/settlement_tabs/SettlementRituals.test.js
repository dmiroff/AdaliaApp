import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Context } from '../../index';
import { settlementService } from '../../services/SettlementService';
import SettlementRituals from './SettlementRituals';

jest.mock('../../index', () => ({ Context: require('react').createContext(null) }));
jest.mock('../../services/SettlementService', () => ({
    settlementService: { makeRecipeOffering: jest.fn() }
}));

test('the Necromancer uses one set from the backpack, independent of the guild store', async () => {
    const settlement = {
        fetchSettlementData: jest.fn(),
        settlementData: {
            type: 'Death',
            buildings: { totem: { level: 1, divine: 0, max_divine: 500 } },
            heroes: { active_heroes: { Некромант: { skills: { abbot: 6 } } } },
            storage: { 1201: 100, 1160: 100 },
            offering_recipes: [{
                level: 6, energy: 4, ingredients: [
                    { id: 1201, name: 'Воплощение смерти', amount: 8, available: 8 },
                    { id: 1160, name: 'Белена чёрная', amount: 2, available: 1 }
                ]
            }]
        }
    };
    const stores = { settlement, user: { user: { id: 42 } }, guild: { guildData: { id: 10 } } };
    const view = () => <Context.Provider value={{ ...stores }}><SettlementRituals /></Context.Provider>;
    const { rerender } = render(view());
    const button = screen.getByRole('button', { name: 'Поднести' });
    expect(button.disabled).toBe(true);
    expect(screen.getByText('Настоятель 6 · 4 энергии')).toBeTruthy();
    expect(screen.getByText('Воплощение смерти × 8 (в рюкзаке 8)')).toBeTruthy();
    settlement.settlementData.offering_recipes[0].ingredients[1].available = 2;
    rerender(view());
    expect(button.disabled).toBe(false);
    settlementService.makeRecipeOffering.mockResolvedValue({ success: true, message: 'Получено 4 энергии' });
    fireEvent.click(button);
    await waitFor(() => expect(settlement.fetchSettlementData).toHaveBeenCalledWith(10));
    expect(settlementService.makeRecipeOffering).toHaveBeenCalledWith(10, 42, 6, 1);
});
