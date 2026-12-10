import axios from "axios";
import { SERVER_APP_API_URL } from "../utils/constants";
import {readSession, isSessionCurrent, clearSession, saveRefreshedSession} from './session';

const defaults = {baseURL: SERVER_APP_API_URL, timeout: 15000,
  headers: {skip_zrok_interstitial: 'true'}};
const apiClient = axios.create(defaults);
// Login/refresh never pass through the access-token or refresh interceptors.
export const authTransport = axios.create(defaults);
const authEndpoint = config => config.skipAuth || /\/(login|login-credentials|refresh)\/?(?:\?|$)/.test(config.url || '');
const cancelled = () => new axios.CanceledError('Сессия изменилась');
let refreshFlight = null;

apiClient.interceptors.request.use(config => {
  if (authEndpoint(config)) return config;
  if (config._session && !isSessionCurrent(config._session)) throw cancelled();
  config._session = config._session || readSession();
  const token = readSession().accessToken;
  config.headers = config.headers || {};
  if (token) config.headers.Authorization = `Bearer ${token}`;
  else delete config.headers.Authorization;
  config._accessToken = token;
  return config;
}, error => {throw error;}, {synchronous: true});

const refreshSession = session => {
  if (refreshFlight && isSessionCurrent(refreshFlight.session)) return refreshFlight.promise;
  const flight = {session};
  flight.promise = (async () => {
    try {
      const response = await authTransport.post('/refresh', {}, {
        headers: {Authorization: `Bearer ${session.refreshToken}`}
      });
      if (!isSessionCurrent(session)) throw cancelled();
      const updated = saveRefreshedSession(response.data, session);
      if (!updated) throw cancelled();
      return updated;
    } catch (error) {
      if (!isSessionCurrent(session)) throw cancelled();
      if ([401, 403].includes(error.response?.status)) clearSession(session);
      throw error;
    } finally {
      if (refreshFlight === flight) refreshFlight = null;
    }
  })();
  refreshFlight = flight;
  return flight.promise;
};

apiClient.interceptors.response.use(response => {
  if (response.status === 200 && response.data?.status === 200 && response.config?.onPurchaseReceipt) {
    // A confirmed purchase can settle its captured order even after account switch/unmount.
    // Receipt bookkeeping must not turn a completed payment into a failed financial request.
    try {response.config.onPurchaseReceipt();} catch { /* The same UUID remains safe to replay. */ }
  }
  if (response.config?._session && !isSessionCurrent(response.config._session)) throw cancelled();
  return response;
}, async error => {
  const request = error.config;
  if (!request || authEndpoint(request)) throw error;
  const session = request._session;
  if (session && !isSessionCurrent(session)) throw cancelled();
  if (error.response?.status !== 401 || !session?.accessToken) throw error;
  if (request._retry) {
    clearSession(session);
    throw error;
  }
  request._retry = true;
  const current = readSession();
  // A concurrent request may have already refreshed the token used by this request.
  if (request._accessToken === current.accessToken) {
    if (!current.refreshToken || !current.id) {
      clearSession(session); // A real 401, never a fixed token age or missing refresh alone.
      throw error;
    }
    await refreshSession(current);
  }
  if (!isSessionCurrent(session)) throw cancelled();
  return apiClient(request);
});

apiClient.interceptors.response.use(response => response, error => {
  if (error.response?.data?.detail) error.response.data.message = error.response.data.detail;
  return Promise.reject(error);
});

export default apiClient;

/**
 * Применить улучшения персонажа (атрибуты, навыки, таланты)
 * @param {Object} upgrades - Объект с улучшениями
 * @param {Array} upgrades.attributes - Список улучшений атрибутов: [{ attribute: "strength", amount: 2 }]
 * @param {Array} upgrades.skills - Список улучшений навыков: [{ skill: "swords", amount: 1, currency: "points" }]
 * @param {Array} upgrades.talents - Список изученных талантов: [{ talent: "MasterOfBlades" }]
 * @returns {Promise<Object>} Результат операции
 */
 export const CommitUpgrades = async (upgrades) => {
  try {
    const response = await apiClient.post(`/character/upgrade/commit`, upgrades);
    
    return {
      status: response.data.status || response.status,
      data: response.data.data,
      message: response.data.message || "Улучшения успешно применены"
    };
  } catch (error) {
    console.error("Error committing upgrades:", error);
    return {
      status: error.response?.status || 500,
      message: error.response?.data?.message || "Ошибка применения улучшений",
      data: error.response?.data?.data || {}
    };
  }
};

/**
 * Выполнить тестовую атаку с временными характеристиками
 * @param {Object} tempStats - Объект с изменёнными характеристиками персонажа (полная копия playerData)
 * @returns {Promise<Object>} Результат атаки (диапазон урона, попадание и т.д.)
 */
export const TestAttack = async (tempStats) => {
  try {
    const response = await apiClient.post(`/character/test/attack`, {
      character_data: tempStats
    });
    
    return {
      status: response.data.status || response.status,
      data: response.data.data,
      message: response.data.message || "Тестовая атака выполнена"
    };
  } catch (error) {
    console.error("Error testing attack:", error);
    return {
      status: error.response?.status || 500,
      message: error.response?.data?.message || "Ошибка тестирования атаки",
      data: error.response?.data?.data || {}
    };
  }
};

/**
 * Выполнить тестовое заклинание с временными характеристиками
 * @param {string|number} spellId - Идентификатор заклинания (название или id)
 * @param {Object} tempStats - Объект с изменёнными характеристиками персонажа (полная копия playerData)
 * @returns {Promise<Object>} Результат заклинания (диапазон урона, эффекты)
 */
export const TestSpell = async (spellId, tempStats) => {
  try {
    const response = await apiClient.post(`/character/test/spell`, {
      spell_id: spellId,
      character_data: tempStats
    });
    
    return {
      status: response.data.status || response.status,
      data: response.data.data,
      message: response.data.message || "Тестовое заклинание выполнено"
    };
  } catch (error) {
    console.error("Error testing spell:", error);
    return {
      status: error.response?.status || 500,
      message: error.response?.data?.message || "Ошибка тестирования заклинания",
      data: error.response?.data?.data || {}
    };
  }
};

/**
 * Получить предварительный расчёт стоимости улучшений (без применения)
 * @param {Object} upgrades - Те же улучшения, что и в CommitUpgrades
 * @returns {Promise<Object>} Информация о стоимости и возможностях
 */
export const PreviewUpgrades = async (upgrades) => {
  try {
    const response = await apiClient.post(`/character/upgrade/preview`, upgrades);
    
    return {
      status: response.data.status || response.status,
      data: response.data.data,
      message: response.data.message || "Расчёт выполнен"
    };
  } catch (error) {
    console.error("Error previewing upgrades:", error);
    return {
      status: error.response?.status || 500,
      message: error.response?.data?.message || "Ошибка расчёта улучшений",
      data: error.response?.data?.data || {}
    };
  }
};
