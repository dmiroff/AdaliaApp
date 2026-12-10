import apiClient from "./apiClient";
import {completePurchaseOrder} from '../utils/pendingPurchase';

export const premiumPurchase = async (productId, durationDays = null, quantity = 1, extraData = {}, options = {}) => {
  const requestData = {product_id: productId,
    ...(durationDays && {duration_days: durationDays}),
    ...(quantity && quantity > 1 && {quantity}),
    ...(extraData.custom_request && {custom_request: extraData.custom_request}),
    ...(typeof extraData.new_name === 'string' && {new_name: extraData.new_name}),
    ...(options.requestId && {request_id: options.requestId})};
  try {
    // Capture the original owner-scoped order, never the identity current when the reply arrives.
    const receiptOrder = [3, 4, 5, 23].includes(productId) && options.requestId &&
      typeof options.order?.fingerprint === 'string' && options.order.requestId === options.requestId
      ? {fingerprint: options.order.fingerprint, requestId: options.requestId} : null;
    const config = receiptOrder ? {onPurchaseReceipt: () => completePurchaseOrder(receiptOrder)} : null;
    const response = config
      ? await apiClient.post('/premium-purchase', requestData, config)
      : await apiClient.post('/premium-purchase', requestData);
    return response.data;
  } catch (error) {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;
    const retryHint = [3, 4, 5, 23].includes(productId) && options.requestId
      ? 'Повторите покупку: повтор не спишет средства дважды.'
      : 'Обновите данные персонажа перед повторной покупкой.';
    const message = typeof detail === 'string' ? detail : status === 401
      ? 'Ошибка авторизации. Пожалуйста, войдите заново'
      : status === 404 ? 'Товар не найден'
      : status >= 500 ? `Ошибка сервера. ${retryHint}`
      : `Не удалось получить ответ. ${retryHint}`;
    const failure = new Error(message);
    failure.status = status;
    failure.definitive = status >= 400 && status < 500 && ![408, 429].includes(status);
    throw failure;
  }
};

// Остальные функции (fetchPlayerData, checkPremiumStatus, getPremiumProducts, createPaymentOrder, checkPaymentStatus) остаются без изменений
export const fetchPlayerData = async () => {
  try {
    const response = await apiClient.get(`/player/data`);
    return response.data;
  } catch (error) {
    console.error("Error fetching player data:", error);
    throw error;
  }
};

export const checkPremiumStatus = async () => {
  try {
    const response = await apiClient.get(`/premium/status`);
    return response.data;
  } catch (error) {
    console.error("Error checking premium status:", error);
    throw error;
  }
};

export const getPremiumProducts = async () => {
  try {
    const response = await apiClient.get(`/premium/products`);
    return response.data;
  } catch (error) {
    console.error("Error fetching premium products:", error);
    throw error;
  }
};

export const createPaymentOrder = async (amount, returnUrl, email, phone = '') => {
  const { data } = await apiClient.post('/payment/create', {
    amount,
    return_url: returnUrl,
    email,
    phone
  });
  return data;
};

export const checkPaymentStatus = async (paymentId) => {
  try {
    const response = await apiClient.get(`/payment/status/${paymentId}`);
    return response.data;
  } catch (error) {
    console.error("Error checking payment status:", error);
    throw error;
  }
};

export const getAbodeTransferOptions = async () => {
  try {
    const response = await apiClient.get('/abode-transfer/options');
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(typeof detail === 'string' ? detail : 'Не удалось загрузить данные ритуала');
  }
};

export const performAbodeTransfer = async (targetDungeon) => {
  try {
    const response = await apiClient.post('/abode-transfer/perform', {
      target_dungeon: targetDungeon
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.detail;
    throw new Error(typeof detail === 'string' ? detail : 'Не удалось провести ритуал');
  }
};
