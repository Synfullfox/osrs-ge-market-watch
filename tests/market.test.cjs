'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const marker = "document.querySelectorAll('table thead th')";
const cut = source.indexOf(marker);
assert.notEqual(cut, -1, 'app.js test seam must remain before browser startup');

const storage = new Map();
const elements = {
  scanMode: { value: 'all' },
  scanSearch: { value: '' },
  scanRows: { innerHTML: '' },
  cashStack: { value: '360m' },
  flipCashStack: { value: '360m' },
  cashReserve: { value: '20' },
  cashMaxPerItem: { value: '25' },
  alertCount: { textContent: '' },
  alertTabCount: { textContent: '' },
  alertRows: { innerHTML: '' }
};
const document = {
  getElementById(id) { return elements[id] || (elements[id] = { value: '', innerHTML: '', textContent: '' }); },
  body: { addEventListener() {} },
  addEventListener() {}
};
const sandbox = {
  document,
  localStorage: { getItem(key) { return storage.get(key) || null; }, setItem(key, value) { storage.set(key, value); } },
  console,
  Date,
  Math,
  Number,
  String,
  Set,
  Map,
  Array,
  Object,
  JSON,
  Intl,
  fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  setInterval() {},
  clearInterval() {}
};
vm.createContext(sandbox);
const exposed = source.slice(0, cut) + `
globalThis.__marketTest = {
  tax, stats, parseGp, market, renderScanner, updateAlertSignals, renderAlerts,
  executionConfidence, investScore, investmentTrends, favorites, toggleFavorite,
  resetAlerts() { alertSignals = {}; }
};
})();
`;
vm.runInContext(exposed, sandbox, { filename: 'app.js' });
const api = sandbox.__marketTest;

assert.equal(api.tax(1000, 'Mind rune'), 0, 'tax-exempt item should pay no tax');
assert.equal(api.tax(1000, 'Nature rune'), 20, 'standard item should pay 2% tax');
assert.equal(api.tax(1e9, 'Blood rune'), 5000000, 'tax should respect the 5m cap');
assert.equal(api.parseGp('360m'), 360000000, 'cash shorthand should parse correctly');

const now = Math.floor(Date.now() / 1000);
const item = { id: 1, name: 'Nature rune', limit: 2000, members: false };
api.market.mapping = [item];
api.market.latest['1'] = { low: 100, high: 120, lowTime: now, highTime: now };
api.market.h1['1'] = { highPriceVolume: 1000, lowPriceVolume: 800, avgHighPrice: 100, avgLowPrice: 100 };
api.market.m5['1'] = { highPriceVolume: 60, lowPriceVolume: 40, avgHighPrice: 110, avgLowPrice: 110 };
api.market.statsCache = {};

const stat = api.stats(item);
assert.equal(stat.net, 18, 'net profit should deduct rounded-down GE tax');
assert.equal(stat.limitNet, 36000, 'full-limit profit should use net per item');
assert.equal(api.stats(item), stat, 'market stats should be memoized between renders');
assert.equal(api.executionConfidence(stat), 60, 'confidence score should reflect freshness, volume, balance and spread');
const baselineInvestmentScore = api.investScore(stat);
api.investmentTrends['1'] = { '24h': -2, '7d': 4, '30d': 5, savedAt: Date.now() };
assert.ok(api.investScore(stat) > baselineInvestmentScore, 'investment score should use longer-term trend data');
api.toggleFavorite('flip', 1);
assert.deepEqual(Array.from(api.favorites.flip), ['1'], 'flip favorite should be added');
assert.ok(storage.has('osrsGeMarketWatchFavoritesV1'), 'favorites should persist in browser storage');
api.toggleFavorite('flip', 1);
assert.equal(api.favorites.flip.length, 0, 'flip favorite should be removable');

api.renderScanner();
assert.equal((elements.scanRows.innerHTML.match(/<td\b/g) || []).length, 12, 'scanner rows should align with all 12 headings');

api.resetAlerts();
api.updateAlertSignals();
api.renderAlerts();
assert.match(elements.alertRows.innerHTML, /No confirmed market alerts/, 'a first observation should not trigger an alert');
api.updateAlertSignals();
api.renderAlerts();
assert.match(elements.alertRows.innerHTML, /Confirmed across 2 refreshes/, 'persistent anomaly should confirm after two refreshes');

console.log('Market Watch tests passed: tax, GP parsing, net profit, full-limit profit, stats cache, scanner columns, execution confidence, investment trends, favorites and alert confirmation.');
