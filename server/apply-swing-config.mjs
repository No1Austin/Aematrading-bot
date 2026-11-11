import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const candidates = [
  'src/crypto/bot/stock/orchestration/botStockDualMarketSearch.js',
  'server/src/crypto/bot/stock/orchestration/botStockDualMarketSearch.js'
];
const file = candidates.map(p => resolve(process.cwd(), p)).find(existsSync);
if (!file) {
  console.error('Could not find botStockDualMarketSearch.js. Run this from trading-bot/server or trading-bot.');
  process.exit(1);
}
const source = readFileSync(file, 'utf8');
const pattern = /(SWING\s*:\s*Object\.freeze\(\{[^}]*?)lookbackDays\s*:\s*\d+([^}]*?)\}\)/;
const match = source.match(pattern);
if (!match) {
  console.error('SWING_CONFIG_NOT_FOUND. No changes made. Inspect the SWING configuration manually.');
  process.exit(1);
}
const rest = match[2].replace(/,?\s*minDiscoveryBars\s*:\s*\d+/g, '');
const replacement = `${match[1]}lookbackDays: 210${rest.replace(/,?\s*$/, '')}, minDiscoveryBars: 120})`;
const updated = source.replace(pattern, replacement);
writeFileSync(file, updated);
console.log('Updated:', file);
console.log('SWING: lookbackDays=210, minDiscoveryBars=120');
