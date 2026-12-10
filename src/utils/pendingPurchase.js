// An uncertain HTTP outcome is the same order, even after closing the dialog or reloading.
const storageKey = 'premium_pending_orders';
const read = () => {
    try { return JSON.parse(localStorage.getItem(storageKey)) || {}; }
    catch { return {}; }
};
const uuid = () => {
    if (!window.crypto?.getRandomValues) throw new Error('Безопасный повтор покупки недоступен. Откройте приложение в современном браузере.');
    if (window.crypto.randomUUID) return window.crypto.randomUUID();
    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
};
export const purchaseOrder = (ownerId, productId, duration, quantity, extra) => {
    if (!ownerId) throw new Error('Войдите заново перед покупкой');
    const fingerprint = JSON.stringify([String(ownerId), productId, duration || null, quantity || 1, extra]);
    const orders = read();
    if (!orders[fingerprint]) {
        orders[fingerprint] = uuid();
        // Persist before sending. If storage is unavailable, no paid request is sent.
        localStorage.setItem(storageKey, JSON.stringify(orders));
    }
    return {fingerprint, requestId: orders[fingerprint]};
};
export const completePurchaseOrder = order => {
    // The server already completed the operation. Failed cleanup keeps its UUID for replay.
    try {
        const orders = read();
        if (orders[order.fingerprint] === order.requestId) {
            delete orders[order.fingerprint];
            localStorage.setItem(storageKey, JSON.stringify(orders));
            return true;
        }
    } catch {return false;}
    return false;
};
