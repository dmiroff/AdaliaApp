import {authTransport} from './apiClient';
import PlayerLoginWithCredentials from './PlayerLoginWithCredentials';
import PlayerAuthCheck from './PlayerAuthCheck';
import {clearSession, readSession, saveLoginSession} from './session';
import UserStore from '../store/UserStore';
import GuildStore from '../store/GuildStore';
import SettlementStore from '../store/SettlementStore';
import {GetGuildData} from './guildService';

jest.mock('./apiClient', () => ({__esModule:true,default:{get:jest.fn()},authTransport:{post:jest.fn()}}));
jest.mock('./guildService', () => ({GetGuildData:jest.fn()}));
const body = (id = 71) => ({status:200,message:'ok',player_id:id,access_token:`access-${id}`,refresh_token:`refresh-${id}`,token_type:'bearer'});
const deferred = () => {let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
beforeEach(() => {clearSession();localStorage.clear();jest.clearAllMocks();});

test('credentials and link logins save the same canonical session and replace previous player data', async () => {
  const user=new UserStore(),guild=new GuildStore(),settlement=new SettlementStore();
  saveLoginSession(body(61),{token:'old-link'});user.setPlayer({name:'Old'});user.setPlayerInventory({12:{name:'Old item'}});user.setFilters(['old']);guild.setGuildData({id:9});settlement.setSettlementData({id:9});
  authTransport.post.mockResolvedValue({status:200,data:body()});
  await expect(PlayerLoginWithCredentials('fixture','password')).resolves.toMatchObject({success:true,playerId:71});
  expect(readSession()).toMatchObject({id:71,accessToken:'access-71',refreshToken:'refresh-71'});
  expect(localStorage.getItem('id')).toBe('71');expect(localStorage.getItem('token')).toBeNull();
  expect(user.IsAuth).toBe(true);expect(user.user.id).toBe(71);expect(user.player_data).toEqual({});expect(user.inventory_new).toEqual({});expect(user.filters).toEqual([]);
  expect(guild.guildData).toBeNull();expect(settlement.settlementData).toBeNull();
  authTransport.post.mockResolvedValue({status:200,data:body(81)});
  await expect(PlayerAuthCheck('81','fixture-link')).resolves.toMatchObject({success:true,playerId:81});
  expect(readSession()).toMatchObject({id:81,accessToken:'access-81',refreshToken:'refresh-81'});expect(localStorage.getItem('token')).toBe('fixture-link');expect(localStorage.getItem('username')).toBeNull();expect(user.user.id).toBe(81);
});

test.each([
  {access_token:'access',status:200,token_type:'bearer'},
  {...body(),player_id:undefined}, {...body(),player_id:'undefined'}, {...body(),player_id:0},
  {...body(),player_id:'71x'}, {...body(),refresh_token:undefined}, {...body(),token_type:'refresh'}, {...body(),status:'success'}
])('incomplete or invalid HTTP success never authenticates: %j', async data => {
  const user=new UserStore();authTransport.post.mockResolvedValue({status:200,data});
  expect((await PlayerLoginWithCredentials('fixture','password')).success).toBe(false);
  expect(readSession()).toMatchObject({id:null,accessToken:null,refreshToken:null});expect(user.IsAuth).toBe(false);expect(user.user.id).toBe(0);
});

test('a link response for another identity cannot replace an existing session', async () => {
  saveLoginSession(body(61));authTransport.post.mockResolvedValue({status:200,data:body(81)});
  expect((await PlayerAuthCheck(71,'fixture-link')).success).toBe(false);expect(readSession().id).toBe(61);
});

test.each(['new-login','logout','aborted'])('a pending credentials response after %s cannot install old credentials', async scenario => {
  const old=deferred();authTransport.post.mockReturnValueOnce(old.promise);const controller=new AbortController();
  const request=PlayerLoginWithCredentials('old','password',{signal:controller.signal});
  if(scenario==='new-login') {authTransport.post.mockResolvedValue({status:200,data:body(81)});await PlayerLoginWithCredentials('new','password');}
  else if(scenario==='logout') clearSession(); else controller.abort();
  old.resolve({status:200,data:body(71)});expect(await request).toMatchObject({success:false,cancelled:true});
  expect(readSession().id).toBe(scenario==='new-login'?81:null);
});

test('an earlier login attempt cannot override a newer attempt before either completes', async () => {
  const old=deferred(),latest=deferred();authTransport.post.mockReturnValueOnce(old.promise).mockReturnValueOnce(latest.promise);
  const first=PlayerLoginWithCredentials('one','password');const second=PlayerLoginWithCredentials('two','password');
  old.resolve({status:200,data:body(71)});expect(await first).toMatchObject({cancelled:true});expect(readSession().id).toBeNull();
  latest.resolve({status:200,data:body(81)});expect(await second).toMatchObject({success:true,playerId:81});
});

test('late guild data cannot refill the store after logout or another account login', async () => {
  saveLoginSession(body());const guild=new GuildStore();const old=deferred();GetGuildData.mockReturnValue(old.promise);
  const request=guild.fetchGuildData();saveLoginSession(body(81));old.resolve({status:200,data:{id:5,has_guild:true,members:[{id:1}]}});
  await request;expect(guild.guildData).toBeNull();expect(guild.members).toEqual([]);expect(guild.loading).toBe(false);
});
