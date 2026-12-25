import React from 'react';
import {createRoot} from 'react-dom/client';
import {act} from 'react-dom/test-utils';
import {MemoryRouter} from 'react-router-dom';
import GameLive from './GameLive';
import api from '../http/apiClient';

jest.mock('../http/apiClient',()=>({get:jest.fn(),post:jest.fn()}));
let root,container,cryptoDescriptor;
global.IS_REACT_ACT_ENVIRONMENT=true;
beforeEach(()=>{
    jest.clearAllMocks();localStorage.setItem('access_token','fixture');
    cryptoDescriptor = Object.getOwnPropertyDescriptor(window, 'crypto');
    Object.defineProperty(window, 'crypto', {configurable: true, value: {
        randomUUID: () => '11111111-2222-4333-8444-555555555555',
    }});
    container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
});
afterEach(async()=>{
    await act(async()=>root.unmount());container.remove();localStorage.clear();
    if (cryptoDescriptor) Object.defineProperty(window, 'crypto', cryptoDescriptor);
    else delete window.crypto;
});

test('polls slowly at rest, checks promptly after a command, and slows down after the reply', async () => {
    jest.useFakeTimers();
    const snapshot = (revision, pending = null) => ({data: {
        revision,
        messages: [{id:revision, role:'bot', text:`Сводка ${revision}`, time:Date.now()}],
        player: {name:'Тестер', current_health:100, max_health:100},
        pending_command: pending,
    }});
    api.get.mockResolvedValue(snapshot('1'));
    api.post.mockResolvedValue({status:202});
    const advance = async milliseconds => act(async () => jest.advanceTimersByTime(milliseconds));
    try {
        await act(async () => root.render(<MemoryRouter><GameLive /></MemoryRouter>));
        await advance(4999);
        expect(api.get).toHaveBeenCalledTimes(1);
        await advance(1);
        expect(api.get).toHaveBeenCalledTimes(2);

        api.get.mockResolvedValue(snapshot('1', {request_id:'command', status:'running'}));
        const command = [...container.querySelectorAll('button')].find(button =>
            button.textContent === 'Где я');
        await act(async () => command.click());
        expect(api.get).toHaveBeenCalledTimes(3);

        api.get.mockResolvedValue(snapshot('2'));
        await advance(999);
        expect(api.get).toHaveBeenCalledTimes(3);
        await advance(1);
        expect(api.get).toHaveBeenCalledTimes(4);
        expect(container.querySelector('.game-current-text').textContent).toBe('Сводка 2');
        await advance(4999);
        expect(api.get).toHaveBeenCalledTimes(4);
        await advance(1);
        expect(api.get).toHaveBeenCalledTimes(5);
    } finally {
        jest.useRealTimers();
    }
});

test('returning to a hidden tab refreshes immediately with a single history request in flight', async () => {
    jest.useFakeTimers();
    const visibility = jest.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const response = {data:{messages:[], pending_command:null}};
    let finishRefresh;
    api.post.mockResolvedValue({status:204});
    api.get.mockImplementationOnce(() => new Promise(resolve => {finishRefresh = resolve;}));
    api.get.mockResolvedValue(response);
    try {
        await act(async () => root.render(<MemoryRouter><GameLive /></MemoryRouter>));
        visibility.mockReturnValue(false);
        await act(async () => document.dispatchEvent(new Event('visibilitychange')));
        expect(api.get).toHaveBeenCalledTimes(1);
        await act(async () => finishRefresh(response));
        expect(api.get).toHaveBeenCalledTimes(2);

        visibility.mockReturnValue(true);
        await act(async () => document.dispatchEvent(new Event('visibilitychange')));
        await act(async () => jest.advanceTimersByTime(19999));
        expect(api.get).toHaveBeenCalledTimes(2);
        await act(async () => jest.advanceTimersByTime(1));
        expect(api.get).toHaveBeenCalledTimes(3);
    } finally {
        visibility.mockRestore();
        jest.useRealTimers();
    }
});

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
test('the trial panel follows the live fighter and disappears after combat', async()=>{
    const trial = ['Голоса по местам', 'Финальное испытание', 'Исполнено 2 из 3', 'Лекарь · Полезное лечение'];
    jest.useFakeTimers();
    try {
        await mount({trial});
        expect(container.querySelector('.game-trial').textContent).toContain('Лекарь · Полезное лечение');
        api.get.mockResolvedValue({data:{messages:[], player:{name:'Тестер',in_fight:false,combat:{trial}}}});
        await act(async()=>jest.advanceTimersByTime(5000));
        expect(container.querySelector('.game-trial')).toBeNull();
    } finally {
        jest.useRealTimers();
    }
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

test('shows uncropped image previews, expands them and discards old illustrations on the next scene',async()=>{
    jest.useFakeTimers();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(blob => `blob:${blob.name}`);
    URL.revokeObjectURL = jest.fn();
    let scene = '1';
    api.get.mockImplementation(path => {
        if (path.startsWith('/game/media/')) {
            return Promise.resolve({data:{name:path.split('/').pop()}});
        }
        const keyboard = {buttons:[[{action:{type:'text',label:'Где я'}}]]};
        return Promise.resolve({data:{messages:[{
            id:scene,role:'bot',text:`Сцена ${scene}`,time:Number(scene),
            image_url:`/api/game/media/${scene}`,keyboard,
        }],revision:scene,keyboard,player:{name:'Тестер',current_health:100,max_health:100},pending_command:null}});
    });
    try {
        await act(async()=>root.render(<MemoryRouter><GameLive/></MemoryRouter>));
        const current = container.querySelector('.game-current-state');
        const toggle = () => current.querySelector('.game-live-image-toggle');
        expect(toggle().querySelector('img').src).toBe('blob:1');
        expect(toggle().getAttribute('aria-expanded')).toBe('false');
        await act(async()=>toggle().click());
        expect(toggle().getAttribute('aria-expanded')).toBe('true');
        await act(async()=>toggle().click());
        expect(toggle().getAttribute('aria-expanded')).toBe('false');
        await act(async()=>toggle().click());
        expect(toggle().getAttribute('aria-expanded')).toBe('true');
        expect([...container.querySelectorAll('.game-draft-controls button')]
            .find(button=>button.textContent==='Где я').disabled).toBe(false);
        scene = '2';
        await act(async()=>jest.advanceTimersByTime(5000));
        expect(toggle().querySelector('img').src).toBe('blob:2');
        expect(toggle().getAttribute('aria-expanded')).toBe('false');
        expect(current.querySelector('.game-current-text').textContent).toBe('Сцена 2');
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
    } finally {
        await act(async()=>root.unmount());
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
        jest.useRealTimers();
    }
});

test('a failed illustration can be retried without sending another game command', async () => {
    jest.useFakeTimers();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => 'blob:recovered-image');
    URL.revokeObjectURL = jest.fn();
    let mediaRequests = 0;
    api.get.mockImplementation(path => {
        if (path === '/game/media/42') {
            mediaRequests += 1;
            return mediaRequests === 1
                ? Promise.reject(new Error('Network timeout'))
                : Promise.resolve({data:{name:'image'}});
        }
        return Promise.resolve({data:{
            messages:[{id:'42',role:'bot',text:'Зимняя площадь',time:Date.now(),
                image_url:'/api/game/media/42'}],
            revision:'42',player:{name:'Тестер',current_health:100,max_health:100},
            pending_command:null,
        }});
    });
    try {
        await act(async () => root.render(<MemoryRouter><GameLive /></MemoryRouter>));
        const image = container.querySelector('.game-current-state .game-live-image');
        expect(image.textContent).toContain('Картинка недоступна');
        const retry = image.querySelector('button');
        expect(retry.textContent).toBe('Повторить загрузку');
        const gameCommands = api.post.mock.calls.length;
        const previousRequests = mediaRequests;
        await act(async () => retry.click());
        expect(mediaRequests).toBe(previousRequests + 1);
        expect(image.querySelector('img').src).toBe('blob:recovered-image');
        expect(image.querySelector('button').getAttribute('aria-expanded')).toBe('false');
        await act(async () => image.querySelector('img').dispatchEvent(new Event('error')));
        expect(image.textContent).toContain('Картинка недоступна');
        await act(async () => image.querySelector('button').click());
        expect(mediaRequests).toBe(previousRequests + 2);
        expect(image.querySelector('img').src).toBe('blob:recovered-image');
        expect(api.post).toHaveBeenCalledTimes(gameCommands);
    } finally {
        await act(async () => root.unmount());
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
        jest.useRealTimers();
    }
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

test('shows numbered ability names and charges alongside the combat report', async () => {
    const abilityList = 'Выберите умение\n\n1. Второе дыхание · 3 зар.';
    const keyboard = {inline: true, buttons: [[{action: {
        type: 'text', label: '1', payload: {full_command: 'Второе дыхание'},
    }}]]};
    api.get.mockResolvedValue({data: {
        revision: '2',
        messages: [
            {id: '1', role: 'bot', text: 'Текущий ход: 1\n🏃 5', time: 1000},
            {id: '2', role: 'bot', text: abilityList, keyboard, time: 2000},
        ],
        player: {in_fight: true, name: 'Тестер', current_health: 100, max_health: 100},
        pending_command: null,
    }});
    await act(async () => root.render(<GameLive />));
    const situation = container.querySelector('.game-current-state');
    expect(situation.textContent).toContain('Текущий ход: 1');
    expect(situation.textContent).toContain('1. Второе дыхание · 3 зар.');
    expect(situation.querySelector('.game-draft-keyboard button').disabled).toBe(false);
});

test('a later reply without buttons falls back to the current reply keyboard', async () => {
    const reply = {buttons: [[{action: {type: 'text', label: 'Умения'}}]]};
    const inline = {inline: true, buttons: [[{action: {type: 'text', label: '1'}}]]};
    api.get.mockResolvedValue({data: {
        revision: '3',
        keyboard_source: '1',
        keyboard: reply,
        messages: [
            {id: '1', role: 'bot', text: 'Текущий ход: 1', keyboard: reply, time: 1000},
            {id: '2', role: 'bot', text: '1. Второе дыхание · 3 зар.', keyboard: inline, time: 2000},
            {id: '3', role: 'bot', text: 'Эффект закончился', keyboard: null, time: 3000},
        ],
        player: {in_fight: true, name: 'Тестер', current_health: 100, max_health: 100},
        pending_command: null,
    }});
    await act(async () => root.render(<GameLive />));

    expect(container.querySelector('.game-current-state .game-draft-keyboard')).toBeNull();
    const button = [...container.querySelectorAll('.game-draft-controls button')]
        .find(action => action.textContent === 'Умения');
    expect(button.disabled).toBe(false);
    await act(async () => button.click());
    expect(api.post).toHaveBeenCalledWith('/game/commands', expect.objectContaining({
        text: 'Умения', revision: '3', source_message_id: '1',
    }), expect.anything());
});

test('an incoming snowball is shown without disabling the active inline button', async () => {
    jest.useFakeTimers();
    const action = 'winter*8*1*quest*glass_marks';
    const keyboard = {inline:true, buttons:[[{action:{type:'text', label:'Осмотреть стекло',
        payload:{full_command:action}}}]]};
    const player = {name:'Тестер', current_health:100, max_health:100};
    const noticeText = '❄ Игрок «Друг» бросает в вас снежок.';
    api.get.mockResolvedValue({data:{revision:'12', cursor:'cursor-12', messages:[{
        id:'12', role:'bot', text:'Выберите действие у снеговика', keyboard, time:1000,
    }], player, pending_command:null}});
    api.post.mockResolvedValue({status:202});
    try {
        await act(async () => root.render(<MemoryRouter><GameLive /></MemoryRouter>));
        const situation = container.querySelector('.game-current-state');
        expect(situation.querySelector('.game-draft-keyboard button').disabled).toBe(false);
        api.get.mockResolvedValue({data:{delta:true, cursor:'cursor-13', messages:[{
            id:'13', role:'bot', text:noticeText, keyboard:null, passive_notice:true, time:2000,
        }], player, pending_command:null}});
        await act(async () => jest.advanceTimersByTime(5000));
        expect(situation.querySelector('.game-current-text').textContent).toBe('Выберите действие у снеговика');
        expect(situation.querySelector('.game-latest-reply').textContent).toBe(noticeText);
        expect(container.querySelector('.game-draft-log').textContent).toContain(noticeText);
        const button = situation.querySelector('.game-draft-keyboard button');
        expect(button.disabled).toBe(false);
        await act(async () => button.click());
        expect(api.post).toHaveBeenCalledWith('/game/commands', expect.objectContaining({
            text:action, revision:'12', source_message_id:'12',
        }), expect.anything());
    } finally {
        jest.useRealTimers();
    }
});

test('a passive snowball notice does not interrupt the displayed rest countdown', async () => {
    const now = Date.now();
    api.get.mockResolvedValue({data:{revision:'12', messages:[
        {id:'12', role:'bot', text:'Вы начинаете отдых (30 секунд)', time:now},
        {id:'13', role:'bot', text:'В вас бросили снежок.', passive_notice:true, time:now+1},
    ], player:{name:'Тестер', current_health:100, max_health:100}, pending_command:null}});
    await act(async () => root.render(<MemoryRouter><GameLive /></MemoryRouter>));
    expect(container.querySelector('.game-current-state [role="status"]').textContent).toContain('Отдых · осталось');
    expect(container.querySelector('.game-latest-reply').textContent).toBe('В вас бросили снежок.');
});
