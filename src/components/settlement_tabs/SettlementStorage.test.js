import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { fireEvent, within } from '@testing-library/react';
import { Context } from '../../index';
import { settlementService } from '../../services/SettlementService';
import SettlementStorage from './SettlementStorage';

jest.mock('../../index', () => ({ Context: require('react').createContext(null) }));
jest.mock('../../services/SettlementService', () => ({
  settlementService: { getPlayerResources: jest.fn(), getStorageData: jest.fn(), storeAllResources: jest.fn(), storeResource: jest.fn(), takeResource: jest.fn() }
}));

let root;
let container;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.resetAllMocks();
  settlementService.getStorageData.mockResolvedValue({status: 200, data: {resources: {114: 4699}, capacity: {used: 4699, max: 6000, percentage: 78.3}}});
  jest.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

const renderStorage = async (role = 'member') => {
  const stores = {
    settlement: { settlementData: { storage: { 114: 4699 }, buildings: { storage: { max_capacity: 6000 } } }, setSettlementData: jest.fn() },
    guild: { guildData: { id: 8, has_guild: true, player_role: role } },
    user: { user: { id: 42 } }
  };
  await act(async () => root.render(<Context.Provider value={stores}><SettlementStorage /></Context.Provider>));
  return stores;
};

const depositButton = () => [...container.querySelectorAll('button')]
  .find(button => button.textContent.includes('Сложить все ресурсы'));

test('an envoy sees ore and both plates and can deposit the construction materials', async () => {
  settlementService.getPlayerResources
    .mockResolvedValueOnce({ status: 200, data: { has_messenger: true, resources: {
      112: { count: 8 }, 413: { count: 1 }, 414: { count: 6 }
    } } })
    .mockResolvedValueOnce({ status: 200, data: { has_messenger: true, resources: {} } });
  settlementService.storeAllResources.mockResolvedValue({ status: 200 });

  await renderStorage();

  expect(settlementService.getPlayerResources).toHaveBeenCalledWith(42, 'settlement');
  expect(container.textContent).toContain('У вас: 3 видов');
  expect(container.textContent).toContain('Всего: 15 шт');
  expect(depositButton().disabled).toBe(false);

  await act(async () => depositButton().click());

  expect(settlementService.storeAllResources).toHaveBeenCalledWith(8, 42, 'construction');
  expect(depositButton().disabled).toBe(true);
});

test('a failed resource request shows a load error', async () => {
  settlementService.getPlayerResources.mockResolvedValue({ status: 503 });
  await renderStorage();

  expect(container.textContent).toContain('Не удалось загрузить ресурсы');
  expect(container.textContent).not.toContain('У вас: 0 видов');
  expect(depositButton().disabled).toBe(true);
  const refresh = [...container.querySelectorAll('button')].find(button => button.textContent.includes('Обновить'));
  expect(refresh.disabled).toBe(false);
  settlementService.getPlayerResources.mockResolvedValue({ status: 200, data: { resources: { 112: { count: 8 } } } });
  await act(async () => refresh.click());
  expect(depositButton().disabled).toBe(false);
});

const material = (id, name, count, maxQuantity = count) => ({
  item_id: String(id), name, count, max_quantity: maxQuantity,
  resource_type: 'construction', target_id: String(id), weight: 1
});
const hide = { item_id: '407', name: 'Шкура волка', count: 4, max_quantity: 4,
  resource_type: 'hides', target_id: 'leather_t2', weight: 1 };
const storageReply = ({used = 4699, max = 6000, items = [material(112, 'Железная руда', 8), material(114, 'Бревно', 15), hide],
                        canDeposit = true, reason = null, resources = {114: used}} = {}) => ({
  status: 200,
  data: {resources, capacity: {used, max, percentage: used / max * 100},
    can_deposit: canDeposit, deposit_block_reason: reason, deposit_items: items,
    player_weight: {current: 20, max: 100}}
});
const button = name => within(container).getByRole('button', {name});
const dialog = () => within(document.body).getByRole('dialog');
const choose = async name => {
  await act(async () => fireEvent.click(button(name)));
  return within(dialog());
};
const change = async (control, value) => act(async () => fireEvent.change(control, {target: {value}}));
const click = async control => act(async () => fireEvent.click(control));

const sand = (max_quantity, amount = 170) => ({
  status: 200, data: {resources: {117: {count: amount}}, withdrawal_limits: {117: {max_quantity, weight: 5}}}
});

test('a sand withdrawal shows the weight and limits the maximum to what fits', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {}}});
  settlementService.getStorageData.mockResolvedValue(sand(9));
  await renderStorage('officer');
  const modal = await choose('Забрать');
  expect(modal.getByText('Можно забрать до 9 шт.')).toBeInTheDocument();
  await click(modal.getByRole('button', {name:'Макс'}));
  expect(modal.getByRole('spinbutton')).toHaveValue(9);
  expect(modal.getByText('45')).toBeInTheDocument();
  expect(modal.getByRole('button', {name:'10'})).toBeDisabled();
  expect(settlementService.takeResource).not.toHaveBeenCalled();
});

test('a generic withdrawal error tells the player what to check', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {}}});
  settlementService.getStorageData.mockResolvedValue(sand(10));
  settlementService.takeResource.mockResolvedValue({status: 400, message: 'Некорректный запрос'});
  await renderStorage('officer');
  const modal = await choose('Забрать');
  await click(modal.getByRole('button', {name:'10'}));
  await click(modal.getByRole('button', {name:/Забрать 10/}));
  expect(modal.getByText('Не удалось забрать ресурсы. Проверьте остаток на складе и свободное место в инвентаре.')).toBeInTheDocument();
  expect(settlementService.takeResource).toHaveBeenCalledTimes(1);
});

test('the server can reject 10 bags after the warehouse changes, without another withdrawal', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {}}});
  settlementService.getStorageData.mockResolvedValueOnce(sand(10)).mockResolvedValue(sand(9));
  const message = 'Недостаточно свободного места в инвентаре. Можно забрать до 9 шт.';
  settlementService.takeResource.mockResolvedValue({status:400, message});
  await renderStorage('leader');
  const modal = await choose('Забрать');
  await click(modal.getByRole('button', {name:'10'}));
  expect(modal.getByText('Вес выбранных ресурсов').parentElement).toHaveTextContent('50');
  await click(modal.getByRole('button', {name:/Забрать 10/}));
  expect(settlementService.takeResource).toHaveBeenCalledTimes(1);
  expect(settlementService.takeResource).toHaveBeenCalledWith(8,42,117,10);
  expect(modal.getByText(message)).toBeInTheDocument();
  expect(modal.getByRole('spinbutton')).toHaveValue(9);
  expect(modal.getByRole('button', {name:/Забрать 9/})).toBeEnabled();
});

test('the warehouse is refreshed after a completed withdrawal', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {}}});
  settlementService.getStorageData.mockResolvedValueOnce(sand(10)).mockResolvedValue(sand(0,160));
  settlementService.takeResource.mockResolvedValue({status:200, message:'Забрано 10 мешков песка'});
  await renderStorage('leader');
  const modal = await choose('Забрать');
  await click(modal.getByRole('button', {name:'10'}));
  await click(modal.getByRole('button', {name:/Забрать 10/}));
  expect(settlementService.takeResource).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain('160');
  expect(container.textContent).toContain('Забрано 10 мешков песка');
});

test('a stale response empties the selection when another player took the last bags', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {}}});
  settlementService.getStorageData.mockResolvedValueOnce(sand(10)).mockResolvedValue({status: 200, data: {resources: {}}});
  settlementService.takeResource.mockResolvedValue({status:400, message:'На складе нет этого ресурса'});
  await renderStorage('officer');
  const modal = await choose('Забрать');
  await click(modal.getByRole('button', {name:/Забрать 1/}));
  expect(modal.getByText('На складе нет этого ресурса')).toBeInTheDocument();
  expect(modal.getByRole('button', {name:/Забрать 0/})).toBeDisabled();
  expect(settlementService.takeResource).toHaveBeenCalledTimes(1);
});

test('chooses a specific server-authorized construction stack, validates quantity and updates the warehouse after confirmation', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {112: {count: 8}, 114: {count: 15}, 413: {count: 12}}}});
  settlementService.getStorageData.mockResolvedValue(storageReply());
  const after = storageReply({used: 4702, items: [material(112, 'Железная руда', 8), material(114, 'Бревно', 12), hide]});
  settlementService.storeResource.mockResolvedValue({status: 200, data: {...after.data, deposited: {item_id: '114', name: 'Бревно', count: 3}}});
  const stores = await renderStorage();
  expect(settlementService.getStorageData).toHaveBeenCalledWith(8);
  const modal = await choose('Выбрать материалы');
  const selection = modal.getByLabelText('Ресурс из инвентаря');
  expect(modal.getByRole('option', {name: 'Бревно — 15 шт.'})).toBeInTheDocument();
  expect(modal.queryByRole('option', {name: /Глиняная пластина/})).not.toBeInTheDocument();
  await change(selection, '114');
  const input = modal.getByLabelText('Количество');
  await change(input, '3.5');
  expect(modal.getByRole('button', {name: 'Сложить'})).toBeDisabled();
  await change(input, '16');
  expect(modal.getByRole('button', {name: 'Сложить'})).toBeDisabled();
  await change(input, '3');
  expect(modal.getByRole('button', {name: 'Сложить 3 шт.'})).toBeEnabled();
  expect(settlementService.storeResource).not.toHaveBeenCalled();
  await click(modal.getByRole('button', {name: 'Сложить 3 шт.'}));
  expect(settlementService.storeResource).toHaveBeenCalledTimes(1);
  expect(settlementService.storeResource).toHaveBeenCalledWith(8, '114', 3);
  expect(stores.settlement.setSettlementData).toHaveBeenCalledWith(expect.objectContaining({storage: {114: 4702}}));
  expect(container.textContent).toContain('Сложено на склад: Бревно × 3');
  expect(container.textContent).toContain('Всего: 20 шт');
  expect(container.textContent).toContain('1,298');
});

test('construction is limited by the actual remaining capacity and leather remains depositable at a full warehouse', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {112: {count: 8}, 407: {count: 4}}}});
  settlementService.getStorageData.mockResolvedValue(storageReply({used: 6000, items: [material(112, 'Железная руда', 8, 0), hide]}));
  const after = storageReply({used: 6000, items: [material(112, 'Железная руда', 8, 0)], resources: {114: 6000, leather_t2: 4}});
  settlementService.storeResource.mockResolvedValue({status: 200, data: {...after.data, deposited: {item_id: '407', name: 'Шкура волка', count: 4}}});
  await renderStorage();
  expect(depositButton()).toBeDisabled();
  let modal = await choose('Выбрать материалы');
  expect(modal.getByText('На складе нет свободного места для этого ресурса.')).toBeInTheDocument();
  expect(modal.getByRole('button', {name: 'Сложить'})).toBeDisabled();
  await click(modal.getByRole('button', {name: 'Отмена'}));
  await act(async () => jest.runOnlyPendingTimers());
  modal = await choose('Выбрать шкуры и кожу');
  expect(modal.getByText(/В запас кожи поступит Кожа T2/)).toBeInTheDocument();
  await click(modal.getByRole('button', {name: 'Всё выбранное'}));
  expect(modal.getByLabelText('Количество')).toHaveValue(4);
  await click(modal.getByRole('button', {name: 'Сложить 4 шт.'}));
  expect(settlementService.storeResource).toHaveBeenCalledWith(8, '407', 4);
  expect(button('Выбрать шкуры и кожу')).toBeDisabled();
  expect(container.textContent).toContain('Кожа T2');
});

test('a stale contribution refreshes authoritative limits, requires a new confirmation and can use all that now fits', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {112: {count: 8}}}});
  settlementService.getStorageData
    .mockResolvedValueOnce(storageReply({used: 5992, items: [material(112, 'Железная руда', 8)]}))
    .mockResolvedValueOnce(storageReply({used: 5998, items: [material(112, 'Железная руда', 8, 2)]}));
  settlementService.storeResource
    .mockResolvedValueOnce({status: 409, message: 'Вместимость склада изменилась'})
    .mockResolvedValueOnce(storageReply({used: 6000, items: [material(112, 'Железная руда', 6, 0)]}));
  await renderStorage();
  let modal = await choose('Выбрать материалы');
  await click(modal.getByRole('button', {name: 'Всё выбранное'}));
  await click(modal.getByRole('button', {name: 'Сложить 8 шт.'}));
  modal = within(dialog());
  expect(modal.getByRole('alert')).toHaveTextContent('Вместимость склада изменилась');
  expect(modal.getByLabelText('Количество')).toHaveValue(8);
  expect(modal.getByRole('button', {name: 'Сложить'})).toBeDisabled();
  expect(settlementService.getStorageData).toHaveBeenCalledTimes(2);
  expect(settlementService.storeResource).toHaveBeenCalledTimes(1);
  await click(modal.getByRole('button', {name: 'Сколько поместится'}));
  expect(modal.getByLabelText('Количество')).toHaveValue(2);
  await click(modal.getByRole('button', {name: 'Сложить 2 шт.'}));
  expect(settlementService.storeResource.mock.calls).toEqual([[8, '112', 8], [8, '112', 2]]);
});

test('server permissions control selected and bulk deposits even for the guild leader', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {112: {count: 8}, 407: {count: 4}}}});
  settlementService.getStorageData.mockResolvedValue(storageReply({canDeposit: false, reason: 'Поселение недоступно во время боя'}));
  await renderStorage('leader');
  expect(container.textContent).toContain('Поселение недоступно во время боя');
  expect(button('Выбрать материалы')).toBeDisabled();
  expect(button('Выбрать шкуры и кожу')).toBeDisabled();
  expect(depositButton()).toBeDisabled();
  expect(button('Сложить все шкуры')).toBeDisabled();
});

test('bulk deposits use the current server list and refresh both warehouse and remaining stacks', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {112: {count: 99}}}});
  settlementService.getStorageData
    .mockResolvedValueOnce(storageReply({items: [material(112, 'Железная руда', 3)]}))
    .mockResolvedValueOnce(storageReply({used: 4702, items: []}));
  settlementService.storeAllResources.mockResolvedValue({status: 200, message: 'Материалы сложены'});
  await renderStorage();
  expect(container.textContent).toContain('Всего: 3 шт');
  await click(depositButton());
  expect(settlementService.storeAllResources).toHaveBeenCalledWith(8, 42, 'construction');
  expect(settlementService.getStorageData).toHaveBeenCalledTimes(2);
  expect(depositButton()).toBeDisabled();
  expect(button('Выбрать материалы')).toBeDisabled();
  expect(container.textContent).toContain('Материалы сложены');
});

test('double confirmation never sends the same contribution twice while the server is processing it', async () => {
  settlementService.getPlayerResources.mockResolvedValue({status: 200, data: {resources: {112: {count: 8}}}});
  settlementService.getStorageData.mockResolvedValue(storageReply({items: [material(112, 'Железная руда', 8)]}));
  let finish;
  settlementService.storeResource.mockImplementation(() => new Promise(resolve => {finish = resolve;}));
  await renderStorage();
  const modal = await choose('Выбрать материалы');
  const confirm = modal.getByRole('button', {name: 'Сложить 1 шт.'});
  await act(async () => {
    fireEvent.click(confirm);
    fireEvent.click(confirm);
  });
  expect(settlementService.storeResource).toHaveBeenCalledTimes(1);
  expect(modal.getByRole('button', {name: 'Перенос…'})).toBeDisabled();
  expect(modal.getByRole('button', {name: 'Отмена'})).toBeDisabled();
  await act(async () => finish(storageReply({used: 4700, items: [material(112, 'Железная руда', 7)]})));
  expect(settlementService.storeResource).toHaveBeenCalledTimes(1);
});
