import * as fs from 'fs';
import * as path from 'path';
import { logger } from './utils/logger';

const LOGS_DIR   = path.join(process.cwd(), 'logs');
const TRADES_FILE = path.join(LOGS_DIR, 'trades.json');

export interface TradeEntry {
  id: string;
  timestamp: string;
  date: string;
  route: string;
  type: 'circular' | 'triangular';
  inputAmountUsd: number;
  outputAmountUsd: number;
  grossProfitUsd: number;
  gasUsd: number;
  netProfitUsd: number;
  profitPct: number;
  txHash: string;
  isDryRun: boolean;
}

function ensureDir() {
  if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });
}

function load(): TradeEntry[] {
  ensureDir();
  if (!fs.existsSync(TRADES_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(TRADES_FILE, 'utf-8')); }
  catch { return []; }
}

function save(trades: TradeEntry[]) {
  ensureDir();
  fs.writeFileSync(TRADES_FILE, JSON.stringify(trades, null, 2), 'utf-8');
}

export function recordTrade(entry: Omit<TradeEntry, 'id' | 'date'>): TradeEntry {
  const trades = load();
  const full: TradeEntry = {
    ...entry,
    id:   `arb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: entry.timestamp.slice(0, 10),
  };
  trades.push(full);
  save(trades);
  return full;
}

export function getDailyStats() {
  const today  = new Date().toISOString().slice(0, 10);
  const trades = load().filter(t => t.date === today && !t.isDryRun);
  const profit = trades.reduce((s, t) => s + t.netProfitUsd, 0);
  const gas    = trades.reduce((s, t) => s + t.gasUsd, 0);
  return { totalTrades: trades.length, totalProfitUsd: profit, totalGasUsd: gas, netProfitUsd: profit - gas };
}

export function getAllTimeStats() {
  const trades = load().filter(t => !t.isDryRun);
  return {
    totalTrades:    trades.length,
    netProfitUsd:   trades.reduce((s, t) => s + t.netProfitUsd, 0),
    bestDayUsd:     0,
  };
}

export function printSummary() {
  const s = getDailyStats();
  const a = getAllTimeStats();
  console.log('\n' + '='.repeat(50));
  console.log('  DAILY P&L SUMMARY');
  console.log('='.repeat(50));
  console.log(`  Trades today: ${s.totalTrades}`);
  console.log(`  Profit today: $${s.totalProfitUsd.toFixed(4)}`);
  console.log(`  Net today:    $${s.netProfitUsd.toFixed(4)}`);
  console.log(`  All-time:     $${a.netProfitUsd.toFixed(4)}`);
  console.log('='.repeat(50) + '\n');
}
