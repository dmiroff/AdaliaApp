import React from 'react';
import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {observable, runInAction} from 'mobx';
import {Context} from '../../index';
import GetDataById from '../../http/GetData';
import {settlementService} from '../../services/SettlementService';
import SettlementGarrison from './SettlementGarrison';

jest.mock('../../index', () => ({Context: require('react').createContext(null)}));
jest.mock('../../http/GetData', () => jest.fn());
jest.mock('../../services/SettlementService', () => ({
    settlementService: {storeToGarrison: jest.fn(), getHireCost: jest.fn(), hireUnit: jest.fn()}
}));

beforeEach(() => {
    jest.resetAllMocks();
    localStorage.clear();
});

async function showGarrison(pets, buildings = {}) {
    const player = {id: 71, max_party_size: 12, pets};
    const context = {
        user: {user: {id: player.id}, player_data: player, setPlayer: jest.fn(), setUser: jest.fn()},
        guild: {guildData: {id: 9, has_guild: true}},
        settlement: observable(
            {_settlementData: {buildings, garrison: {}}, fetchSettlementData: jest.fn()},
            {fetchSettlementData: false}
        )
    };
    GetDataById.mockResolvedValue({data: player});
    await act(async () => render(<Context.Provider value={context}><SettlementGarrison/></Context.Provider>));
    return context.settlement;
}

test.each([
    [1064, 'Гидра T1'], [2135, 'Кошмар T2'], [3204, 'Мамонт T3'],
    [1117, 'Жук Грома T1'], [124, 'Гигант Звука'], [6, 'Громовая лягушка'],
    [3006, 'Громовая лягушка T3'], [1039, 'Гоблин-воин T1'], [-64, 'Гидра']
])('shows and stores the companion with its original ID %i', async (id, name) => {
    await showGarrison({[id]: {amount: 2}});
    expect(screen.getByText(name + ': 2')).toBeInTheDocument();
    settlementService.storeToGarrison.mockResolvedValue({status: 200});
    fireEvent.click(screen.getByRole('button', {name: 'Сложить'}));
    await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Сложить 1 юнит(ов)'})));
    expect(settlementService.storeToGarrison).toHaveBeenCalledWith(9, 71, String(id), 1);
});

test('the last companion disappears when the refreshed party is empty', async () => {
    const settlement = await showGarrison({'39': {amount: 1}});
    settlement.fetchSettlementData.mockImplementation(async () => runInAction(() => {
        settlement._settlementData = {buildings: {}, garrison: {'39': {name: 'Гоблин-воин T0', amount: 1}}};
    }));
    settlementService.storeToGarrison.mockResolvedValue({status: 200});
    GetDataById.mockResolvedValueOnce({data: {id: 71, max_party_size: 12, pets: {}}});
    fireEvent.click(screen.getByRole('button', {name: 'Сложить'}));
    await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Сложить 1 юнит(ов)'})));
    expect(screen.queryByText('Гоблин-воин: 1')).not.toBeInTheDocument();
    expect(screen.getByText('0/12')).toBeInTheDocument();
    expect(settlement.fetchSettlementData).toHaveBeenCalledWith(9);
    expect(screen.getByText('Гоблин-воин')).toBeInTheDocument();
});

test('the hire dialog disables confirmation while recalculating the price', async () => {
    let finish;
    const next = new Promise(resolve => {finish = resolve;});
    const quote = essenceCost => ({status: 200, data: {buildingKey: 'unit_t1_1', essenceCost, canHire: true}});
    settlementService.getHireCost.mockResolvedValueOnce(quote(6)).mockReturnValueOnce(next);
    await showGarrison({}, {unit_t1_1: {hire: 'Гоблин-воин', name: 'Хижина', level: 1}});
    await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Нанять'})));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('button', {name: /Нанять 1/})).toBeEnabled();
    fireEvent.click(dialog.getByRole('button', {name: '+'}));
    expect(dialog.getByRole('button', {name: /Нанять 2/})).toBeDisabled();
    await act(async () => finish(quote(12)));
    expect(dialog.getByRole('button', {name: /Нанять 2/})).toBeEnabled();
});

test.each([
    ['Гоблин-стрелок', 53], ['Вепрь-гигант', 55], ['Гигантский краб', 20],
    ['Гоблин ритма', 116], ['Гигантский ходун', 43], ['Голиаф-воин', 203],
    ['Ямы глиномеса', 25], ['Громовая лягушка', 6], ['Гигант Звука', 124]
])('uses the correct quote ID when the building returns only the name %s', async (hire, id) => {
    settlementService.getHireCost.mockResolvedValue({status: 200, data: {essenceCost: 20, canHire: true}});
    await showGarrison({}, {unit_t1_1: {hire, name: 'Здание', level: 1}});
    await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Нанять'})));
    expect(settlementService.getHireCost).toHaveBeenCalledWith(9, id, 0, 1);
});

test('Necropolis shows both prices and reports the number actually hired', async () => {
    settlementService.getHireCost.mockResolvedValue({
        status: 200,
        data: {
            buildingKey: 'unit_t1_1', essenceCost: 5, canHire: true,
            bonusCost: {essenceCost: 10, resourceCosts: {leather_t1: 2}, canHire: false}
        }
    });
    settlementService.hireUnit.mockResolvedValue({status: 200, data: {quantity_hired: 2}});
    await showGarrison({}, {unit_t1_1: {hire: 'Гоблин-воин', name: 'Здание', level: 1}});
    await act(async () => fireEvent.click(screen.getByRole('button', {name: 'Нанять'})));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/за 2 бойцов потребуется 10 воплощений/)).toBeInTheDocument();
    expect(dialog.getByText(/запасов не хватит/)).toBeInTheDocument();
    await act(async () => fireEvent.click(dialog.getByRole('button', {name: /Нанять 1/})));
    expect(screen.getByText(/В очередь найма добавлено 2 ×/)).toBeInTheDocument();
});

test('the hire dialog ignores a late quote for the previous quantity', async () => {
    let finish;
    const first = new Promise(resolve => {finish = resolve;});
    const quote = essenceCost => ({status: 200, data: {buildingKey: 'unit_t1_1', essenceCost, canHire: true}});
    settlementService.getHireCost.mockReturnValueOnce(first).mockResolvedValue(quote(12));
    await showGarrison({}, {unit_t1_1: {hire: 'Гоблин-воин', name: 'Хижина', level: 1}});
    fireEvent.click(screen.getByRole('tab', {name: /Наем юнитов/}));
    fireEvent.click(screen.getByRole('button', {name: 'Нанять'}));
    const dialog = within(screen.getByRole('dialog'));
    await act(async () => fireEvent.click(dialog.getByRole('button', {name: '+'})));
    expect(dialog.getByText('12')).toBeInTheDocument();
    await act(async () => finish(quote(6)));
    expect(dialog.getByText('12')).toBeInTheDocument();
});
