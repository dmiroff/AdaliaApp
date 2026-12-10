// One identity and lifecycle for login, refresh, stores and in-flight requests.
const fields = ['id', 'access_token', 'refresh_token', 'token', 'username', 'token_timestamp', 'token_expires'];
const listeners = new Set();
let generation = 0;
let loginAttempt = 0;

export const playerId = value => {
    if (!/^[1-9]\d*$/.test(String(value))) return null;
    const id = Number(value);
    return Number.isSafeInteger(id) ? id : null;
};
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export const readSession = () => ({
    id: playerId(localStorage.getItem('id')),
    accessToken: localStorage.getItem('access_token'),
    refreshToken: localStorage.getItem('refresh_token'),
    generation,
});

export const isSessionCurrent = session => {
    const current = readSession();
    return session.generation === generation && session.id === current.id &&
        Boolean(session.accessToken) === Boolean(current.accessToken);
};

export const subscribeSession = listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};
const notify = () => listeners.forEach(listener => listener(readSession()));

export const clearSession = (expected) => {
    if (expected && !isSessionCurrent(expected)) return false;
    fields.forEach(field => localStorage.removeItem(field));
    generation += 1;
    loginAttempt += 1;
    notify();
    return true;
};

export const beginLoginAttempt = () => ({attempt: ++loginAttempt, session: readSession()});
export const isLoginAttemptCurrent = attempt => attempt.attempt === loginAttempt && isSessionCurrent(attempt.session);

export const validateSessionResponse = (data, expectedId) => {
    const id = playerId(data?.player_id);
    if (data?.status !== 200 || !id || (expectedId != null && id !== playerId(expectedId)) ||
        !nonempty(data.access_token) || !nonempty(data.refresh_token) || data.token_type?.toLowerCase() !== 'bearer') {
        throw new Error('Сервер вернул неполные данные входа. Попробуйте войти ещё раз.');
    }
    return {id, accessToken: data.access_token, refreshToken: data.refresh_token};
};

export const saveLoginSession = (data, {expectedId, username, token, attempt} = {}) => {
    const session = validateSessionResponse(data, expectedId);
    if (attempt && !isLoginAttemptCurrent(attempt)) return null;
    // Validate before touching the previous session; never retain its refresh or link token.
    fields.forEach(field => localStorage.removeItem(field));
    localStorage.setItem('id', String(session.id));
    localStorage.setItem('access_token', session.accessToken);
    localStorage.setItem('refresh_token', session.refreshToken);
    if (username) localStorage.setItem('username', username);
    if (token) localStorage.setItem('token', token);
    generation += 1;
    notify();
    return readSession();
};

export const saveRefreshedSession = (data, expected) => {
    if (!isSessionCurrent(expected)) return null;
    const session = validateSessionResponse(data, expected.id);
    localStorage.setItem('access_token', session.accessToken);
    localStorage.setItem('refresh_token', session.refreshToken);
    return readSession();
};

// Other tabs can replace or end the session while this tab has requests pending.
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
    if (event.key === null || fields.includes(event.key)) {
        generation += 1;
        loginAttempt += 1;
        notify();
    }
});
