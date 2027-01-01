import React, {useState} from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import ItemFilters from './ItemFilters';
import {emptyBrowse} from '../utils/itemBrowseFields';
import {browseLocalItems} from '../utils/localItemBrowse';

const items = [
    {name:'Факел', type:'right_hand', level:0},
    {name:'Болт+6', type:'left_hand', level:0},
    {name:'Меч Сокола+18 (р)', type:'right_hand', level:18},
    {name:'Метательные кинжалы Ворона+17 (р)', type:'right_hand'},
    {name:'Пылающий Составной лук Сокола+5 (р)', type:'right_hand', level:'5', prefix:'fire'},
    {name:'Шумоподавляющий Стёганый дублет Колибри+12 (р)', type:'breast_armor', level:12, prefix:'sound'},
    {name:'Шлем+4', type:'head', level:4},
    {name:'Шлем без уровня', type:'head', level:null},
];

function Inventory() {
    const [browse, setBrowse] = useState(emptyBrowse);
    const results = browseLocalItems(items, browse);
    return <>
        <ItemFilters initialValue={browse} onApply={setBrowse} categoryShortcuts />
        <ul>{results.map(item => <li key={item.name}>{item.name}</li>)}</ul>
    </>;
}

test('the upper level is inclusive and ignores unlevelled items in both equipment categories', () => {
    render(<Inventory />);
    fireEvent.click(screen.getByRole('button', {name:'Оружие'}));
    const upper = screen.getByLabelText('Уровень до');
    fireEvent.change(upper, {target:{value:'5'}});
    expect(screen.getByLabelText('Уровень от').value).toBe('');
    expect(screen.getByRole('list').textContent).toBe('Пылающий Составной лук Сокола+5 (р)');
    fireEvent.click(screen.getByRole('button', {name:'Броня'}));
    expect(screen.getByRole('list').textContent).toBe('Шлем+4');
    fireEvent.change(screen.getByLabelText('Уровень от'), {target:{value:'5'}});
    expect(screen.getByRole('list').textContent).toBe('');
    fireEvent.click(screen.getByRole('button', {name:'Сбросить фильтры'}));
    expect(screen.getAllByRole('listitem')).toHaveLength(items.length);
});
