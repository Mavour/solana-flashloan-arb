import { TOKENS, ARB_PAIRS, TRIANGULAR_ROUTES, JUPITER_API, TokenInfo } from './tokens';
import { ArbConfig } from './config';
import { logger } from './utils/logger';

// ════════════════════════════════════════════════
// TIPE DATA
// ════════════════════════════════════════════════

export interface ArbOpportunity {
  type: 'circular' | 'triangular';
  route: string;           // Human readable: "USDC → mSOL → USDC"
  inputMint: string;
  outputMint: string;
  intermediateMint?: string;

  inputAmount: number;     // Dalam base units
  outputAmount: number;    // Dalam base units
  inputAmountUsd: number;
  outputAmountUsd: number;

  grossProfitUsd: number;
  estimatedGasUsd: number;
  netProfitUsd: number;
  profitPct: number;

  // Data mentah dari Jupiter untuk eksekusi
  quoteA: JupiterQuote;
  quoteB: JupiterQuote;
}

export interface JupiterQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  slippageBps: number;
  routePlan: Array<{ swapInfo: { label: string; feeAmount: string } }>;
}

// ════════════════════════════════════════════════
// JUPITER QUOTE
// ════════════════════════════════════════════════

/**
 * Ambil quote dari Jupiter untuk satu swap.
 * Mengembalikan rute terbaik + output amount.
 */
export async function getQuote(
  inputMint: string,
  outputMint: string,
  amountBaseUnits: number,
  slippageBps: number = 50
): Promise<JupiterQuote | null> {
  try {
    const url = new URL(JUPITER_API.QUOTE);
    url.searchParams.set('inputMint', inputMint);
    url.searchParams.set('outputMint', outputMint);
    url.searchParams.set('amount', Math.floor(amountBaseUnits).toString());
    url.searchParams.set('slippageBps', slippageBps.toString());

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      logger.warn(`Jupiter ${res.status}: ${url.toString().slice(0,60)}`);
      return null;
    }

    const data = await res.json() as any;

    // Debug: log kalau ada error dari Jupiter
    if (data.error) {
      logger.warn(`Jupiter error: ${data.error}`);
      return null;
    }

    // Debug: log sukses pertama kali
    if (data.outAmount) {
      logger.info(`Quote OK: ${amountBaseUnits} → ${data.outAmount}`);
    }

    return data as JupiterQuote;
  } catch (err) {
    logger.warn(`Jupiter fetch failed: ${err}`);
    return null;
  }
}

// ════════════════════════════════════════════════
// CEK CIRCULAR ARB (A → B → A)
// ════════════════════════════════════════════════

/**
 * Cek apakah ada profit dari round-trip swap:
 * Input: X USDC → beli token B → jual kembali ke USDC
 * Profit kalau output USDC > input USDC
 */
async function checkCircularArb(
  tokenA: TokenInfo,
  tokenB: TokenInfo,
  inputAmountUsd: number,
  slippageBps: number,
  minProfitUsd: number
): Promise<ArbOpportunity | null> {
  const inputBaseUnits = inputAmountUsd * Math.pow(10, tokenA.decimals);

  const quoteAtoB = await getQuote(tokenA.mint, tokenB.mint, inputBaseUnits, slippageBps);
  if (!quoteAtoB) return null;

  const bAmount = parseInt(quoteAtoB.outAmount);
  if (bAmount <= 0) return null;

  const quoteBtoA = await getQuote(tokenB.mint, tokenA.mint, bAmount, slippageBps);
  if (!quoteBtoA) return null;

  const finalAmount = parseInt(quoteBtoA.outAmount);

  // Kalkulasi akurat
  const ratio          = finalAmount / inputBaseUnits;
  const outputUsd      = inputAmountUsd * ratio;
  const grossProfit    = outputUsd - inputAmountUsd;
  const estimatedGasUsd = 0.02;
  const netProfit      = grossProfit - estimatedGasUsd;
  const profitPct      = (grossProfit / inputAmountUsd) * 100;

  // Debug log selalu tampil
  logger.info(`[${tokenA.symbol}→${tokenB.symbol}→${tokenA.symbol}] in=$${inputAmountUsd} out=$${outputUsd.toFixed(4)} gross=$${grossProfit.toFixed(4)} net=$${netProfit.toFixed(4)}`);

  if (netProfit < minProfitUsd) return null;

  const impactA = parseFloat(quoteAtoB.priceImpactPct);
  const impactB = parseFloat(quoteBtoA.priceImpactPct);
  if (impactA > 1.0 || impactB > 1.0) return null;

  const route = `${tokenA.symbol} → ${tokenB.symbol} → ${tokenA.symbol}`;
  logger.opportunity(route, netProfit, profitPct);

  return {
    type: 'circular', route,
    inputMint: tokenA.mint, outputMint: tokenA.mint,
    intermediateMint: tokenB.mint,
    inputAmount: inputBaseUnits, outputAmount: finalAmount,
    inputAmountUsd, outputAmountUsd: outputUsd,
    grossProfitUsd: grossProfit, estimatedGasUsd,
    netProfitUsd: netProfit, profitPct,
    quoteA: quoteAtoB, quoteB: quoteBtoA,
  };
}

// ════════════════════════════════════════════════
// CEK TRIANGULAR ARB (A → B → C → A)
// ════════════════════════════════════════════════

async function checkTriangularArb(
  tokenA: TokenInfo,
  tokenB: TokenInfo,
  tokenC: TokenInfo,
  inputAmountUsd: number,
  slippageBps: number,
  minProfitUsd: number
): Promise<ArbOpportunity | null> {
  const inputBaseUnits = inputAmountUsd * Math.pow(10, tokenA.decimals);

  const quoteAtoB = await getQuote(tokenA.mint, tokenB.mint, inputBaseUnits, slippageBps);
  if (!quoteAtoB) return null;

  const bAmount = parseInt(quoteAtoB.outAmount);

  const quoteBtoC = await getQuote(tokenB.mint, tokenC.mint, bAmount, slippageBps);
  if (!quoteBtoC) return null;

  const cAmount = parseInt(quoteBtoC.outAmount);

  const quoteCtoA = await getQuote(tokenC.mint, tokenA.mint, cAmount, slippageBps);
  if (!quoteCtoA) return null;

  const finalAmount = parseInt(quoteCtoA.outAmount);

  const ratio          = finalAmount / inputBaseUnits;
  const outputUsd      = inputAmountUsd * ratio;
  const grossProfit    = outputUsd - inputAmountUsd;
  const estimatedGasUsd = 0.04;
  const netProfit      = grossProfit - estimatedGasUsd;
  const profitPct      = (grossProfit / inputAmountUsd) * 100;

  logger.info(`[${tokenA.symbol}→${tokenB.symbol}→${tokenC.symbol}→${tokenA.symbol}] in=$${inputAmountUsd} out=$${outputUsd.toFixed(4)} gross=$${grossProfit.toFixed(4)} net=$${netProfit.toFixed(4)}`);

  if (netProfit < minProfitUsd) return null;

  const impacts = [quoteAtoB, quoteBtoC, quoteCtoA].map(q => parseFloat(q.priceImpactPct));
  if (impacts.some(i => i > 0.8)) return null;

  const route = `${tokenA.symbol} → ${tokenB.symbol} → ${tokenC.symbol} → ${tokenA.symbol}`;
  logger.opportunity(route, netProfit, profitPct);

  return {
    type: 'triangular', route,
    inputMint: tokenA.mint, outputMint: tokenA.mint,
    inputAmount: inputBaseUnits, outputAmount: finalAmount,
    inputAmountUsd, outputAmountUsd: outputUsd,
    grossProfitUsd: grossProfit, estimatedGasUsd,
    netProfitUsd: netProfit, profitPct,
    quoteA: quoteAtoB, quoteB: quoteBtoC,
  };
}

// ════════════════════════════════════════════════
// MAIN SCAN — cek semua pasangan
// ════════════════════════════════════════════════

export async function scanAllOpportunities(
  config: ArbConfig
): Promise<ArbOpportunity[]> {
  const opportunities: ArbOpportunity[] = [];
  let pairsChecked = 0;

  // Jalankan SEQUENTIAL (bukan paralel) untuk hindari rate limit
  for (const [symbolA, symbolB] of ARB_PAIRS) {
    const tokenA = TOKENS[symbolA];
    const tokenB = TOKENS[symbolB];
    if (!tokenA || !tokenB) continue;

    pairsChecked++;
    const opp = await checkCircularArb(
      tokenA, tokenB,
      config.flashloanAmountUsd,
      config.maxSlippageBps,
      config.minProfitUsd
    );
    if (opp) opportunities.push(opp);

    // Delay 500ms antar request
    await new Promise(r => setTimeout(r, 500));
  }

  // Triangular juga sequential
  for (const [sA, sB, sC] of TRIANGULAR_ROUTES) {
    const tA = TOKENS[sA], tB = TOKENS[sB], tC = TOKENS[sC];
    if (!tA || !tB || !tC) continue;

    pairsChecked++;
    const opp = await checkTriangularArb(
      tA, tB, tC,
      config.flashloanAmountUsd,
      config.maxSlippageBps,
      config.minProfitUsd
    );
    if (opp) opportunities.push(opp);

    await new Promise(r => setTimeout(r, 500));
  }

  opportunities.sort((a, b) => b.netProfitUsd - a.netProfitUsd);
  logger.scan(pairsChecked, opportunities.length, 0);
  return opportunities;
}