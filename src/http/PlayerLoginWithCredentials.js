import {authTransport} from './apiClient';
import {beginLoginAttempt, isLoginAttemptCurrent, saveLoginSession} from './session';

const PlayerLoginWithCredentials = async (username, password, options = {}) => {
  const attempt = options.attempt || beginLoginAttempt();
  try {
    const response = await authTransport.post('/login-credentials', {username, password}, {signal: options.signal});
    if (!isLoginAttemptCurrent(attempt) || options.signal?.aborted) return {success: false, cancelled: true};
    if (response.status !== 200) return {success: false, message: response.data?.message || 'Не удалось войти'};
    const session = saveLoginSession(response.data, {username, attempt});
    if (!session) return {success: false, cancelled: true};
    return {success: true, playerId: session.id, username};
  } catch (error) {
    if (!isLoginAttemptCurrent(attempt) || options.signal?.aborted) return {success: false, cancelled: true};
    return {success: false, message: error.response?.data?.detail || error.message || 'Не удалось войти. Проверьте соединение и попробуйте ещё раз.'};
  }
};
export default PlayerLoginWithCredentials;
