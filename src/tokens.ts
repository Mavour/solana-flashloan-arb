// ════════════════════════════════════════════════
// TOKEN PAIRS & CONSTANTS
// Daftar token yang dimonitor untuk arbitrase
// ════════════════════════════════════════════════

export interface TokenInfo {
  mint: string;
  symbol: string;
  decimals: number;
}

// Token utama di Solana
export const TOKENS: Record<string, TokenInfo> = {
  USDC: {
    mint:     'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    symbol:   'USDC',
    decimals: 6,
  },
  SOL: {
    mint:     'So11111111111111111111111111111111111111112',
    symbol:   'SOL',
    decimals: 9,
  },
  USDT: {
    mint:     'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    symbol:   'USDT',
    decimals: 6,
  },
  WSOL: {
    mint:     'So11111111111111111111111111111111111111112',
    symbol:   'WSOL',
    decimals: 9,
  },
  MSOL: {
    mint:     'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So',
    symbol:   'mSOL',
    decimals: 9,
  },
  JITOSOL: {
    mint:     'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
    symbol:   'jitoSOL',
    decimals: 9,
  },
  BSOL: {
    mint:     'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1',
    symbol:   'bSOL',
    decimals: 9,
  },
  INF: {
    mint:     '5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm',
    symbol:   'INF',
    decimals: 9,
  },
  USDS: {
    mint:     'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA',
    symbol:   'USDS',
    decimals: 6,
  },
};

// ════════════════════════════════════════════════
// PASANGAN ARB YANG DIMONITOR
// Format: [token A, token B]
// Bot akan cek: A→B→A dan B→A→B
// ════════════════════════════════════════════════

export const ARB_PAIRS: Array<[string, string]> = [
  // LST arbitrage (paling sering ada selisih)
  ['USDC',    'MSOL'],
  ['USDC',    'JITOSOL'],
  ['USDC',    'BSOL'],
  ['USDC',    'INF'],
  ['SOL',     'MSOL'],
  ['SOL',     'JITOSOL'],
  ['SOL',     'BSOL'],
  ['SOL',     'INF'],

  // Stablecoin arbitrage
  ['USDC',    'USDT'],
  ['USDC',    'USDS'],
  ['USDT',    'USDS'],

  // SOL pairs
  ['USDC',    'SOL'],
];

// ════════════════════════════════════════════════
// TRIANGULAR ARB ROUTES
// Format: [A, B, C] → A→B→C→A
// ════════════════════════════════════════════════

export const TRIANGULAR_ROUTES: Array<[string, string, string]> = [
  ['USDC', 'SOL',     'MSOL'],
  ['USDC', 'SOL',     'JITOSOL'],
  ['USDC', 'SOL',     'BSOL'],
  ['USDC', 'MSOL',    'JITOSOL'],
  ['USDC', 'USDT',    'SOL'],
];

// Kamino lending market untuk flashloan
export const KAMINO_MARKETS = {
  JLP:  'DxXdAyU3kCjnyggvHmY5nAwg5cRbbmdyX3npfDMjjMek',
  MAIN: '7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5SDU',
};

// Jupiter API endpoints
export const JUPITER_API = {
  QUOTE: 'https://api.jup.ag/swap/v1/quote',
  SWAP:  'https://api.jup.ag/swap/v1/swap',
  PRICE: 'https://api.jup.ag/price/v2',
};
