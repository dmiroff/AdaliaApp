import React from 'react';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {MemoryRouter,useLocation} from 'react-router-dom';
import {Context} from '../index';
import AppRouter from './AppRouter';
import UserStore from '../store/UserStore';
import api,{authTransport} from '../http/apiClient';
import PlayerLoginWithCredentials from '../http/PlayerLoginWithCredentials';
import {clearSession,readSession,saveLoginSession} from '../http/session';

jest.mock('../index',()=>({Context:require('react').createContext(null)}));
jest.mock('../http/apiClient',()=>({__esModule:true,default:{get:jest.fn(),post:jest.fn()},authTransport:{post:jest.fn()}}));
jest.mock('../routes',()=>({authRoutes:[{path:'/inventory',name:'Inventory'},{path:'/shops',name:'PlayerShops'}],publicRoutes:[{path:'/notauth',name:'NotAuth'},{path:'/auth/:id/:token',name:'Auth'},{path:'/help',name:'Help'}]}));
jest.mock('../pages/Inventory',()=>()=> <p>Инвентарь проверен</p>);
jest.mock('../pages/Help',()=>()=> <p>Публичная помощь</p>);
jest.mock('../components/ShopCatalog',()=>()=>null);
jest.mock('../components/PlayerShopSearch',()=>({__esModule:true,default:({onOpen})=><button onClick={()=>onOpen(900)}>Открыть витрину</button>}));
const body=(id=71)=>({status:200,message:'ok',player_id:id,access_token:`access-${id}`,refresh_token:`refresh-${id}`,token_type:'bearer'});
const Location=()=> <p data-testid="location">{useLocation().pathname}</p>;
const mount=(user,path='/inventory')=>render(<Context.Provider value={{user}}><MemoryRouter initialEntries={[path]}><AppRouter/><Location/></MemoryRouter></Context.Provider>);
beforeEach(()=>{clearSession();localStorage.clear();jest.clearAllMocks();api.get.mockImplementation(path=>Promise.resolve({data:path==='/verify'?{status:200,player_id:71}:{}}));});
afterEach(cleanup);

test('credentials login and reload verify restore the canonical id used by owner URLs',async()=>{
  authTransport.post.mockResolvedValue({status:200,data:body()});expect((await PlayerLoginWithCredentials('fixture','password')).success).toBe(true);
  const user=new UserStore();mount(user,'/shops');await screen.findByText('Магазины игроков');
  expect(user.IsAuth).toBe(true);expect(user.user.id).toBe(71);expect(localStorage.getItem('id')).toBe('71');
  api.get.mockImplementation(path=>Promise.resolve({data:path.endsWith('/manage')?{name:'Лавка',currency_name:'Баллы',enabled:true,rules:[],offers:[],revision:1}:path.endsWith('/inventory')?{items:[]}:path.endsWith('/wallets/71')?{balance:0}:path==='/v1/shops/900'?{shop_id:900,name:'Лавка',currency_name:'Баллы'}:{}}));
  fireEvent.click(screen.getByText('Открыть витрину'));await waitFor(()=>expect(api.get).toHaveBeenCalledWith('/v1/shops/900/wallets/71'));
  fireEvent.click(screen.getByText('Мой магазин'));fireEvent.click(screen.getByText('Загрузить мои настройки и склад'));
  await waitFor(()=>expect(api.get).toHaveBeenCalledWith('/v1/shops/71/manage'));
  expect(api.get.mock.calls.every(([path])=>!/(NaN|undefined|wallets\/0)/.test(path))).toBe(true);
});

test('a temporary verify error preserves storage and offers a working retry',async()=>{
  saveLoginSession(body());api.get.mockRejectedValueOnce({response:{status:503}});const user=new UserStore();mount(user);
  expect(await screen.findByRole('alert')).toHaveTextContent('Вход сохранён');expect(readSession().id).toBe(71);
  fireEvent.click(screen.getByRole('button',{name:'Повторить'}));await screen.findByText('Инвентарь проверен');expect(user.IsAuth).toBe(true);
});

test.each([401,403])('confirmed verify auth refusal %s clears tokens and sends protected route to login',async status=>{
  saveLoginSession(body());const user=new UserStore();user.setIsAuth(true);user.setUser(71);user.setPlayer({name:'Old'});api.get.mockRejectedValue({response:{status}});mount(user);
  await waitFor(()=>expect(screen.getByTestId('location')).toHaveTextContent('/notauth'));expect(await screen.findByText('Вход в Адалию')).toBeInTheDocument();
  expect(readSession()).toMatchObject({id:null,accessToken:null,refreshToken:null});expect(user.IsAuth).toBe(false);expect(user.player_data).toEqual({});
});

test('verify identity disagreement cannot authenticate an invalid saved owner',async()=>{
  saveLoginSession(body());api.get.mockResolvedValue({data:{status:200,player_id:81}});const user=new UserStore();mount(user);
  await screen.findByText('Вход в Адалию');expect(user.IsAuth).toBe(false);expect(readSession().id).toBeNull();
});

test('public help remains available during a temporary verify failure',async()=>{
  saveLoginSession(body());api.get.mockRejectedValue(new Error('offline'));mount(new UserStore(),'/help');
  expect(await screen.findByText('Публичная помощь')).toBeInTheDocument();expect(screen.queryByRole('alert')).toBeNull();expect(readSession().id).toBe(71);
});
