import { loadConfig }             from './config';
import { scanAllOpportunities }   from './priceMonitor';
import { executeArb }             from './executor';
import { recordTrade, printSummary, getDailyStats } from './tracker';
import { initTelegram, notify }   from './notifications';
import { startHealthCheck, stopHealthCheck, tickRound, setMeta } from './healthcheck';
import { getConnection, testConnection, sleep } from './utils/rpc';
import { logger }                 from './utils/logger';

// ════════════════════════════════════════════════
// SESSION STATS
// ════════════════════════════════════════════════

const session = {
  startTime:     Date.now(),
  totalRounds:   0,
  totalExecuted: 0,
  totalProfit:   0,
  totalFailed:   0,
};

// ════════════════════════════════════════════════
// SINGLE ROUND
// ════════════════════════════════════════════════

async function runOneRound(config: ReturnType<typeof loadConfig>) {
  session.totalRounds++;
  tickRound();

  const connection = getConnection(config.rpcUrl);

  try {
    // ─── 1. Scan semua pasangan untuk peluang arb ───
    const opportunities = await scanAllOpportunities(config);

    if (opportunities.length === 0) return;

    // ─── 2. Ambil peluang terbaik ───
    const best = opportunities[0];
    logger.info(`Best opportunity: ${best.route} | $${best.netProfitUsd.toFixed(4)}`);

    // ─── 3. Eksekusi ───
    const result = await executeArb(connection, best, config);

    if (!result.success) {
      session.totalFailed++;
      logger.warn(`Execution failed: ${result.error}`);
      return;
    }

    session.totalExecuted++;
    session.totalProfit += result.actualProfitUsd ?? 0;

    // ─── 4. Record trade ───
    recordTrade({
      timestamp:      new Date().toISOString(),
      route:          best.route,
      type:           best.type,
      inputAmountUsd: best.inputAmountUsd,
      outputAmountUsd: best.outputAmountUsd,
      grossProfitUsd: best.grossProfitUsd,
      gasUsd:         best.estimatedGasUsd,
      netProfitUsd:   result.actualProfitUsd ?? 0,
      profitPct:      best.profitPct,
      txHash:         result.txHash ?? 'unknown',
      isDryRun:       config.isDryRun,
    });

    // ─── 5. Telegram notif ───
    await notify.trade(best.route, result.actualProfitUsd ?? 0, result.txHash ?? '', config.isDryRun);

  } catch (err) {
    session.totalFailed++;
    logger.error('Round error', err);
  }
}

// ════════════════════════════════════════════════
// SHUTDOWN
// ════════════════════════════════════════════════

async function shutdown() {
  logger.header('BOT STOPPING...');
  printSummary();
  const s = getDailyStats();
  await notify.daily(s.totalTrades, s.totalProfitUsd);
  stopHealthCheck();
  process.exit(0);
}

// ════════════════════════════════════════════════
// MAIN
// ════════════════════════════════════════════════

async function main() {
  logger.header('SOLANA FLASHLOAN ARB BOT v1.0');

  const config = loadConfig();

  logger.info(`Wallet:      ${config.walletAddress}`);
  logger.info(`Mode:        ${config.isDryRun ? '🟡 DRY RUN' : '🔴 LIVE'}`);
  logger.info(`Interval:    ${config.scanIntervalMs / 1000}s`);
  logger.info(`Min profit:  $${config.minProfitUsd}`);
  logger.info(`Loan size:   $${config.flashloanAmountUsd}`);
  logger.info(`Slippage:    ${config.maxSlippageBps / 100}%`);

  // ─── Init services ───
  initTelegram();
  startHealthCheck();
  setMeta(config.isDryRun ? 'DRY_RUN' : 'LIVE', config.walletAddress.slice(0, 8) + '...');

  // ─── Test RPC ───
  const connection = getConnection(config.rpcUrl);
  await testConnection(connection);

  // ─── Safety delay untuk LIVE ───
  if (!config.isDryRun) {
    logger.warn('⚠️  LIVE MODE — starting in 5s. Ctrl+C to abort!');
    await sleep(5000);
  } else {
    logger.warn('DRY RUN — no real transactions');
  }

  // ─── Signal handlers ───
  process.on('SIGINT',  shutdown);
  process.on('SIGTERM', shutdown);
  process.on('uncaughtException', async (err) => {
    logger.error('Uncaught', err);
    await notify.error(String(err));
    await shutdown();
  });

  // ─── Notify start ───
  await notify.started(config.walletAddress, config.isDryRun);

  // ════════════════
  //  MAIN LOOP
  // ════════════════
  logger.success('Bot running! Scanning for arb opportunities...\n');

  while (true) {
    await runOneRound(config);
    await sleep(config.scanIntervalMs);
  }
}

main().catch(async (err) => {
  logger.error('Fatal startup error', err);
  await notify.error(String(err));
  process.exit(1);
});
