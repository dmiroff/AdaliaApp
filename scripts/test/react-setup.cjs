globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// jsdom used by the isolated Jest runner predates Web Crypto support.
if (!globalThis.crypto?.getRandomValues) {
    Object.defineProperty(globalThis, 'crypto', {value: require('crypto').webcrypto, configurable: true});
}
