import * as dotenv from 'dotenv';
import { Keypair } from '@solana/web3.js';
import bs58 from 'bs58';

dotenv.config();

export interface ArbConfig {
  wallet: Keypair;
  walletAddress: string;
  rpcUrl: string;
  scanIntervalMs: number;
  minProfitUsd: number;
  flashloanAmountUsd: number;
  maxSlippageBps: number;
  priorityFeeMicrolamports: number;
  isDryRun: boolean;
}

function req(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`Missing env: ${key}`);
  return v;
}

function opt(key: string, def: string): string {
  return process.env[key] ?? def;
}

export function loadConfig(): ArbConfig {
  console.log('Loading config...');

  const wallet = Keypair.fromSecretKey(bs58.decode(req('WALLET_PRIVATE_KEY')));

  return {
    wallet,
    walletAddress:             wallet.publicKey.toBase58(),
    rpcUrl:                    req('RPC_URL'),
    scanIntervalMs:            parseInt(opt('SCAN_INTERVAL_MS', '3000')),
    minProfitUsd:              parseFloat(opt('MIN_PROFIT_USD', '0.10')),
    flashloanAmountUsd:        parseFloat(opt('FLASHLOAN_AMOUNT_USD', '1000')),
    maxSlippageBps:            parseInt(opt('MAX_SLIPPAGE_BPS', '50')),
    priorityFeeMicrolamports:  parseInt(opt('PRIORITY_FEE_MICROLAMPORTS', '100000')),
    isDryRun:                  opt('DRY_RUN', 'true') === 'true',
  };
}
