import React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {MemoryRouter} from 'react-router-dom';
import GameLive from './GameLive';
import api from '../http/apiClient';

jest.mock('../http/apiClient',()=>({get:jest.fn(),post:jest.fn()}));
let root,container;
global.IS_REACT_ACT_ENVIRONMENT=true;
beforeEach(()=>{
    jest.clearAllMocks();localStorage.setItem('access_token','fixture');
    container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();localStorage.clear();});

test.each([true, false])('one refresh action and a quest link when the bot keyboard includes refresh: %s', async nativeRefresh => {
    const label = nativeRefresh ? 'Где я' : 'Отдыхать';
    const keyboard = {buttons: [[{action: {type: 'text', label}}]]};
    api.get.mockResolvedValue({data:{messages:[], keyboard, pending_command:null}});
    await act(async () => root.render(<MemoryRouter><GameLive showCharacterLinks /></MemoryRouter>));
    expect(container.querySelector('a[href="/character#quests"]').textContent).toBe('Квесты');
    const refresh = [...container.querySelectorAll('button')]
        .filter(button => ['Где я', 'Обновить ситуацию', 'Обновить игровую клавиатуру'].includes(button.textContent));
    expect(refresh.map(button => button.textContent)).toEqual([nativeRefresh ? 'Где я' : 'Обновить ситуацию']);
});
async function mount(combat,inFight=true) {
    api.get.mockResolvedValue({data:{messages:[{id:'1',role:'bot',text:'Текущий ход: 2\n🏃 28',time:Date.now()}],
        player:{name:'Тестер',in_fight:inFight,current_health:9000,max_health:9000,combat},pending_command:null}});
    await act(async()=>root.render(<GameLive/>));
}
test('class actions update HP, AP and slots even when the last text report is old',async()=>{
    await mount({current_health:1234,max_health:3000,current_action_points:24,active_magic_slots:7});
    const vitals=container.querySelector('.game-current-vitals').textContent;
    expect(vitals).toContain('1234/3000');expect(vitals).toContain('24 ОД');expect(vitals).toContain('7 ОЗ');
    expect(vitals).not.toContain('28 ОД');expect(vitals).not.toContain('9000/9000');
});
test('zero health, AP and slots remain zero',async()=>{
    await mount({current_health:0,max_health:3000,current_action_points:0,active_magic_slots:0});
    const vitals=container.querySelector('.game-current-vitals').textContent;
    expect(vitals).toContain('0/3000');expect(vitals).toContain('0 ОД');expect(vitals).toContain('0 ОЗ');
});
test('older APIs retain text fallback',async()=>{
    await mount(undefined);
    const vitals=container.querySelector('.game-current-vitals').textContent;
    expect(vitals).toContain('9000/9000');expect(vitals).toContain('28 ОД');expect(vitals).not.toContain('ОЗ');
});
test('leaving a fight discards stale combat stats',async()=>{
    await mount({current_health:0,max_health:3000,current_action_points:0,active_magic_slots:0},false);
    const vitals=container.querySelector('.game-current-vitals').textContent;
    expect(vitals).toContain('9000/9000');expect(vitals).not.toContain('ОД');expect(vitals).not.toContain('ОЗ');
});

test('a late command acknowledgement cannot replace another account history', async () => {
    const snapshot = (text, pending = null) => ({data: {
        messages: [{id:'1', role:'bot', text, time:Date.now()}],
        player: {name:text, current_health:100, max_health:100},
        pending_command: pending,
    }});
    let acknowledge;
    api.get.mockResolvedValue(snapshot('Первый персонаж', {request_id:'first', status:'unknown'}));
    api.post.mockImplementation(path => path === '/game/commands/first/acknowledge'
        ? new Promise(resolve => {acknowledge = resolve;})
        : Promise.resolve({}));
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    try {
        await act(async () => root.render(<GameLive/>));
        await act(async () => container.querySelector('.game-live-error button').click());

        localStorage.setItem('access_token', 'second-account');
        api.get.mockResolvedValue(snapshot('Второй персонаж'));
        await act(async () => root.render(<GameLive/>));
        await act(async () => acknowledge(snapshot('Ответ первого персонажа')));

        expect(container.querySelector('.game-current-text').textContent).toBe('Второй персонаж');
    } finally {
        confirm.mockRestore();
    }
});

test('dish names are bold and author names are italic in the current reply and history',async()=>{
    const title = 'Ромашковый морс';
    const author = 'Лис_Ян';
    const heading = '🍲 ';
    const byline = heading + title + ' · ';
    const text = byline + author + ' (Повар 27)\n<em>Эффект</em>';
    api.get.mockResolvedValue({data:{messages:[{
        id:'1',role:'bot',text,time:Date.now(),emphasis:[
            {offset:heading.length,length:title.length},
            {type:'italic',offset:byline.length,length:author.length},
        ],
    }],player:{name:'Тестер',current_health:100,max_health:100},pending_command:null}});
    await act(async()=>root.render(<GameLive/>));
    for (const selector of ['.game-current-text', '.game-draft-message p']) {
        const reply = container.querySelector(selector);
        expect(reply.querySelector('strong').textContent).toBe(title);
        expect([...reply.querySelectorAll('em')].map(node=>node.textContent)).toEqual([author]);
        expect(reply.textContent).toBe(text);
    }
});

test('the combat roster retains the nickname style after the turn log is split off',async()=>{
    const log = '🎯 Стрела прошла мимо.';
    const board = '\nТекущий ход: 3\nКоманда 2:\nГоблин\nКоманда 1:\n➡️';
    const nickname = 'Рунный_Лис';
    const text = log + board + nickname + '\n🏃 9';
    api.get.mockResolvedValue({data:{messages:[{
        id:'1',role:'bot',text,time:Date.now(),
        emphasis:[{type:'italic',offset:(log + board).length,length:nickname.length}],
    }],player:{name:nickname,in_fight:true,current_health:100,max_health:100},pending_command:null}});
    await act(async()=>root.render(<GameLive/>));
    const current = container.querySelector('.game-current-text');
    expect(current.querySelector('em').textContent).toBe(nickname);
    expect(current.textContent).toBe(board.trimStart() + nickname + '\n🏃 9');
    expect(container.querySelector('.game-turn-log p').textContent).toBe(log);
});
