import axios from 'axios';
import api, {authTransport} from './apiClient';
import './guildService'; // Importing a service must not install another global interceptor.
import {clearSession, readSession, saveLoginSession} from './session';
import UserStore from '../store/UserStore';

const body = (id = 41, access = 'access-new') => ({status:200, message:'ok', player_id:id, access_token:access, refresh_token:`refresh-${id}`, token_type:'bearer'});
const deferred = () => {let resolve, reject; const promise = new Promise((a,b) => {resolve=a; reject=b;}); return {promise,resolve,reject};};
const ok = (config, data = {player_id:41}) => ({status:200,statusText:'OK',headers:{},config,data});
const failed = (config, status = 401) => new axios.AxiosError('fixture failure', 'ERR_BAD_RESPONSE', config, {}, {status,config,data:{detail:'fixture'}});
const flush = async () => {for (let i=0;i<15;i++) await Promise.resolve();};
const login = (id = 41) => saveLoginSession(body(id, `access-${id}`));
beforeEach(() => {
  clearSession(); localStorage.clear();
  api.defaults.adapter = jest.fn(config => Promise.resolve(ok(config)));
  authTransport.defaults.adapter = jest.fn(config => Promise.resolve(ok(config, body())));
});

test.each([4*3600000,5*3600000+1])('a valid access token of age %s stays authorized without refresh', async age => {
  localStorage.setItem('id','41');localStorage.setItem('access_token','still-valid');localStorage.setItem('token_timestamp',String(Date.now()-age));
  await api.get('/verify');await api.get('/guild');
  expect(api.defaults.adapter).toHaveBeenCalledTimes(2);
  expect(api.defaults.adapter.mock.calls.map(([c]) => c.headers.Authorization)).toEqual(['Bearer still-valid','Bearer still-valid']);
  expect(authTransport.defaults.adapter).not.toHaveBeenCalled();
  expect(localStorage.getItem('access_token')).toBe('still-valid');
});

test('concurrent 401s share one refresh with the refresh JWT and retry each request once', async () => {
  login();const refresh=deferred();authTransport.defaults.adapter.mockImplementation(() => refresh.promise);
  api.defaults.adapter.mockImplementation(config => config.headers.Authorization === 'Bearer access-new' ? Promise.resolve(ok(config)) : Promise.reject(failed(config)));
  const first=api.get('/one'), second=api.get('/two');await flush();
  expect(authTransport.defaults.adapter).toHaveBeenCalledTimes(1);
  const config=authTransport.defaults.adapter.mock.calls[0][0];
  expect(config.url).toBe('/refresh');expect(config.headers.Authorization).toBe('Bearer refresh-41');
  refresh.resolve(ok(config,body()));await expect(Promise.all([first,second])).resolves.toHaveLength(2);
  expect(api.defaults.adapter).toHaveBeenCalledTimes(4);
  expect(localStorage.getItem('refresh_token')).toBe('refresh-41');
});

test('a delayed 401 for the old access reuses an already refreshed token', async () => {
  login();const late=deferred();
  api.defaults.adapter.mockImplementation(config => {
    if(config.headers.Authorization === 'Bearer access-new')return Promise.resolve(ok(config));
    return config.url === '/late' ? late.promise : Promise.reject(failed(config));
  });
  const old=api.get('/late');await flush();const oldConfig=api.defaults.adapter.mock.calls[0][0];
  await api.get('/first');late.reject(failed(oldConfig));await old;
  expect(authTransport.defaults.adapter).toHaveBeenCalledTimes(1);
});

test.each([401,403])('confirmed refresh refusal %s clears identity, tokens and stores once', async status => {
  login();const user=new UserStore();user.setIsAuth(true);user.setUser(41);user.setPlayer({name:'Old'});user.setPlayerInventory({a:{}});
  api.defaults.adapter.mockImplementation(config => Promise.reject(failed(config)));
  const refresh=deferred();authTransport.defaults.adapter.mockImplementation(() => refresh.promise);
  const requests=Promise.allSettled([api.get('/one'),api.get('/two')]);await flush();
  const config=authTransport.defaults.adapter.mock.calls[0][0];refresh.reject(failed(config,status));await requests;
  expect(authTransport.defaults.adapter).toHaveBeenCalledTimes(1);expect(api.defaults.adapter).toHaveBeenCalledTimes(2);
  expect(readSession()).toMatchObject({id:null,accessToken:null,refreshToken:null});
  expect(user.IsAuth).toBe(false);expect(user.user.id).toBe(0);expect(user.player_data).toEqual({});expect(user.inventory_new).toEqual({});
});

test.each(['network',500])('temporary refresh failure %s preserves the session and a later request can retry', async failure => {
  login();api.defaults.adapter.mockImplementation(config => config.headers.Authorization === 'Bearer access-new' ? Promise.resolve(ok(config)) : Promise.reject(failed(config)));
  authTransport.defaults.adapter.mockImplementationOnce(config => Promise.reject(failure === 'network' ? new Error('offline') : failed(config,500)));
  await expect(api.get('/one')).rejects.toBeTruthy();
  expect(readSession()).toMatchObject({id:41,accessToken:'access-41',refreshToken:'refresh-41'});
  await expect(api.get('/one')).resolves.toMatchObject({status:200});expect(authTransport.defaults.adapter).toHaveBeenCalledTimes(2);
});

test.each(['logout','switch'])('a refresh finishing after %s cannot restore or retry the old identity', async action => {
  login();const refresh=deferred();authTransport.defaults.adapter.mockImplementation(() => refresh.promise);
  api.defaults.adapter.mockImplementation(config => Promise.reject(failed(config)));
  const request=api.get('/old').catch(error => error);await flush();
  const config=authTransport.defaults.adapter.mock.calls[0][0];
  if(action==='logout')clearSession();else login(52);
  refresh.resolve(ok(config,body()));expect(axios.isCancel(await request)).toBe(true);
  expect(api.defaults.adapter).toHaveBeenCalledTimes(1);expect(readSession().id).toBe(action==='logout'?null:52);
});

test('a successful response from an old account is cancelled before reaching its caller', async () => {
  login();const response=deferred();api.defaults.adapter.mockImplementation(() => response.promise);
  const request=api.get('/player').catch(error => error);await flush();const config=api.defaults.adapter.mock.calls[0][0];
  login(52);response.resolve(ok(config,{name:'Old'}));expect(axios.isCancel(await request)).toBe(true);
});

test('login and refresh 401s do not enter refresh recursively', async () => {
  login();api.defaults.adapter.mockImplementation(config => Promise.reject(failed(config)));
  await expect(api.post('/login-credentials',{})).rejects.toBeTruthy();
  await expect(api.post('/refresh',{}, {headers:{Authorization:'Bearer explicit-refresh'}})).rejects.toBeTruthy();
  expect(authTransport.defaults.adapter).not.toHaveBeenCalled();
  expect(api.defaults.adapter.mock.calls[1][0].headers.Authorization).toBe('Bearer explicit-refresh');
});

test('a retried request rejected with 401 ends the session without a loop', async () => {
  login();api.defaults.adapter.mockImplementation(config => Promise.reject(failed(config)));
  await expect(api.get('/one')).rejects.toBeTruthy();
  expect(api.defaults.adapter).toHaveBeenCalledTimes(2);expect(authTransport.defaults.adapter).toHaveBeenCalledTimes(1);expect(readSession().accessToken).toBeNull();
});

test('refresh identity mismatch never writes tokens for another player', async () => {
  login();api.defaults.adapter.mockImplementation(config => Promise.reject(failed(config)));
  authTransport.defaults.adapter.mockImplementation(config => Promise.resolve(ok(config,body(52))));
  await expect(api.get('/one')).rejects.toThrow('неполные');expect(readSession()).toMatchObject({id:41,accessToken:'access-41'});
});

test('a request dispatched immediately before switching accounts retains its original identity', async () => {
  login();const response=deferred();api.defaults.adapter.mockImplementation(() => response.promise);
  const request=api.post('/old-action',{}).catch(error=>error);
  login(52);
  const config=api.defaults.adapter.mock.calls[0][0];expect(config.headers.Authorization).toBe('Bearer access-41');
  response.resolve(ok(config));expect(axios.isCancel(await request)).toBe(true);
});

test('a confirmed 401 with no canonical owner cannot refresh into an unidentified session',async()=>{
  localStorage.setItem('id','undefined');localStorage.setItem('access_token','expired');localStorage.setItem('refresh_token','old-refresh');
  api.defaults.adapter.mockImplementation(config=>Promise.reject(failed(config)));
  await expect(api.get('/verify')).rejects.toBeTruthy();expect(authTransport.defaults.adapter).not.toHaveBeenCalled();expect(readSession().accessToken).toBeNull();
});
