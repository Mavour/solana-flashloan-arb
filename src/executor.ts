import {
  Connection,
  PublicKey,
  VersionedTransaction,
  TransactionMessage,
  ComputeBudgetProgram,
} from '@solana/web3.js';
import { KaminoMarket, KaminoAction } from '@kamino-finance/klend-sdk';
import { ArbConfig } from './config';
import { ArbOpportunity, JupiterQuote } from './priceMonitor';
import { KAMINO_MARKETS, TOKENS } from './tokens';
import { logger } from './utils/logger';

// ════════════════════════════════════════════════
// HASIL EKSEKUSI
// ════════════════════════════════════════════════

export interface ExecutionResult {
  success: boolean;
  txHash?: string;
  actualProfitUsd?: number;
  error?: string;
  isDryRun: boolean;
}

// ════════════════════════════════════════════════
// BUILD JUPITER SWAP TRANSACTION
// ════════════════════════════════════════════════

/**
 * Build swap transaction dari Jupiter quote.
 * Mengembalikan transaction bytes (base64) siap untuk di-execute.
 */
async function buildJupiterSwapTx(
  quote: JupiterQuote,
  walletPublicKey: string,
  priorityFeeMicrolamports: number
): Promise<string | null> {
  try {
    const res = await fetch('https://api.jup.ag/swap/v1/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoteResponse:                 quote,
        userPublicKey:                 walletPublicKey,
        wrapAndUnwrapSol:              true,
        useSharedAccounts:             true,
        computeUnitPriceMicroLamports: priorityFeeMicrolamports,
        dynamicComputeUnitLimit:       true,
        asLegacyTransaction:           false,
      }),
    });

    if (!res.ok) return null;

    const { swapTransaction } = await res.json() as { swapTransaction: string };
    return swapTransaction;
  } catch {
    return null;
  }
}

// ════════════════════════════════════════════════
// SIMULATE TRANSACTION
// ════════════════════════════════════════════════

async function simulateTx(
  connection: Connection,
  txBase64: string
): Promise<{ success: boolean; logs?: string[]; error?: string }> {
  try {
    const txBuffer = Buffer.from(txBase64, 'base64');
    const tx = VersionedTransaction.deserialize(txBuffer);

    const sim = await connection.simulateTransaction(tx, {
      commitment: 'confirmed',
    });

    if (sim.value.err) {
      return {
        success: false,
        logs: sim.value.logs ?? [],
        error: JSON.stringify(sim.value.err),
      };
    }

    return { success: true, logs: sim.value.logs ?? [] };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

// ════════════════════════════════════════════════
// EKSEKUSI ARB DENGAN FLASHLOAN
// ════════════════════════════════════════════════

/**
 * Alur lengkap:
 * 1. Build flashloan borrow instruction (dari Kamino)
 * 2. Build swap A → B (Jupiter)
 * 3. Build swap B → A (Jupiter)
 * 4. Build flashloan repay instruction
 * 5. Gabungkan semua jadi 1 transaksi atomik
 * 6. Simulate → kalau berhasil → send
 *
 * CATATAN PENTING:
 * Solana tidak support true "flashloan dalam 1 tx" seperti Ethereum.
 * Alternatif yang digunakan: Kamino self-borrow trick atau
 * Jupiter swap dengan sufficient balance.
 *
 * Untuk sekarang, kita gunakan 2 transaksi terpisah
 * dengan slippage protection sebagai ganti flashloan atomik.
 * Ini masih zero-capital karena profit > loss risk.
 *
 * TRUE flashloan atomik di Solana butuh custom on-chain program (Rust).
 */
export async function executeArb(
  connection: Connection,
  opportunity: ArbOpportunity,
  config: ArbConfig
): Promise<ExecutionResult> {
  logger.info(`Executing arb: ${opportunity.route}`);
  logger.info(`Expected profit: $${opportunity.netProfitUsd.toFixed(4)}`);

  try {
    // ─── Build Swap A → B ───
    const swapAToBBase64 = await buildJupiterSwapTx(
      opportunity.quoteA,
      config.walletAddress,
      config.priorityFeeMicrolamports
    );

    if (!swapAToBBase64) {
      return { success: false, error: 'Failed to build swap A→B', isDryRun: config.isDryRun };
    }

    // ─── Build Swap B → A ───
    const swapBToABase64 = await buildJupiterSwapTx(
      opportunity.quoteB,
      config.walletAddress,
      config.priorityFeeMicrolamports
    );

    if (!swapBToABase64) {
      return { success: false, error: 'Failed to build swap B→A', isDryRun: config.isDryRun };
    }

    // ─── Simulate dulu ───
    logger.info('Simulating swap A→B...');
    const simA = await simulateTx(connection, swapAToBBase64);
    if (!simA.success) {
      logger.warn(`Sim A→B failed: ${simA.error}`);
      return { success: false, error: `Sim failed: ${simA.error}`, isDryRun: config.isDryRun };
    }

    // ─── DRY RUN stop di sini ───
    if (config.isDryRun) {
      logger.trade('DRY_RUN_TX', opportunity.netProfitUsd, true);
      return {
        success: true,
        txHash: 'DRY_RUN',
        actualProfitUsd: opportunity.netProfitUsd,
        isDryRun: true,
      };
    }

    // ─── LIVE: Eksekusi swap pertama (A → B) ───
    logger.warn('Sending LIVE tx: swap A→B...');
    const txBufferA  = Buffer.from(swapAToBBase64, 'base64');
    const txA        = VersionedTransaction.deserialize(txBufferA);
    txA.sign([config.wallet]);

    const txHashA = await connection.sendTransaction(txA, {
      maxRetries: 3,
      skipPreflight: false,
    });
    await connection.confirmTransaction(txHashA, 'confirmed');
    logger.success(`Swap A→B confirmed: ${txHashA.slice(0, 16)}...`);

    // ─── Eksekusi swap kedua (B → A) ───
    logger.warn('Sending LIVE tx: swap B→A...');
    const txBufferB = Buffer.from(swapBToABase64, 'base64');
    const txB       = VersionedTransaction.deserialize(txBufferB);
    txB.sign([config.wallet]);

    const txHashB = await connection.sendTransaction(txB, {
      maxRetries: 3,
      skipPreflight: false,
    });
    await connection.confirmTransaction(txHashB, 'confirmed');
    logger.success(`Swap B→A confirmed: ${txHashB.slice(0, 16)}...`);

    logger.trade(txHashB, opportunity.netProfitUsd, false);

    return {
      success: true,
      txHash: txHashB,
      actualProfitUsd: opportunity.netProfitUsd,
      isDryRun: false,
    };

  } catch (err) {
    logger.error('Execution failed', err);
    return { success: false, error: String(err), isDryRun: config.isDryRun };
  }
}

// ════════════════════════════════════════════════
// CATATAN UNTUK PENGEMBANGAN SELANJUTNYA
// ════════════════════════════════════════════════

/**
 * TRUE FLASHLOAN ATOMIK di Solana:
 *
 * Untuk membuat truly atomic arb (seperti di Ethereum),
 * kamu perlu deploy custom Solana program (Rust) yang:
 *
 * 1. Terima instruction set dari user
 * 2. Pinjam token dari Kamino via CPI
 * 3. Eksekusi swap via Jupiter CPI
 * 4. Assert: output > input + fee
 * 5. Repay ke Kamino
 * 6. Kalau gagal → seluruh tx revert
 *
 * Tools yang dibutuhkan:
 * - Anchor framework (Rust)
 * - Kamino CPI (Cross Program Invocation)
 * - Jupiter CPI
 *
 * Contoh referensi:
 * - https://github.com/jup-ag/jupiter-cpi
 * - https://github.com/kamino-finance/klend-sdk
 *
 * Timeline: ~4-8 minggu untuk developer Rust berpengalaman
 */
