import {authTransport} from './apiClient';
import {beginLoginAttempt, isLoginAttemptCurrent, playerId, saveLoginSession} from './session';

const PlayerAuthCheck = async (id, token, options = {}) => {
  const attempt = options.attempt || beginLoginAttempt();
  if (!playerId(id) || !token) return {success: false, error: 'INVALID_LINK'};
  try {
    const response = await authTransport.post('/login', {player_id: playerId(id), token}, {signal: options.signal});
    if (!isLoginAttemptCurrent(attempt) || options.signal?.aborted) return {success: false, cancelled: true};
    const session = saveLoginSession(response.data, {expectedId: id, token, attempt});
    return session ? {success: true, playerId: session.id, data: response.data} : {success: false, cancelled: true};
  } catch (error) {
    if (!isLoginAttemptCurrent(attempt) || options.signal?.aborted) return {success: false, cancelled: true};
    return {success: false, error: [400, 401, 403, 404, 422].includes(error.response?.status) ? 'INVALID_LINK' : 'NETWORK_ERROR', message: error.message};
  }
};
export default PlayerAuthCheck;
