# ⚡ Solana Flashloan Arbitrage Bot

> Zero-capital arbitrage bot on Solana.
> Monitors price discrepancies across DEXes via Jupiter, executes profitable circular & triangular arb routes.

![Node](https://img.shields.io/badge/Node-v20+-green)
![TypeScript](https://img.shields.io/badge/TypeScript-5.5-blue)
![Solana](https://img.shields.io/badge/Solana-Mainnet-purple)

---

## 🧠 Cara Kerja

```
Setiap 3 detik:

1. Query Jupiter untuk semua pasangan token
   (USDC→mSOL→USDC, USDC→jitoSOL→USDC, dll)

2. Hitung apakah round-trip profitable:
   Beli 1000 USDC worth of mSOL
   Jual kembali ke USDC
   Kalau output > 1000 USDC + fee → PROFIT!

3. Kalau profit > threshold → eksekusi 2 swap berurutan

4. Simpan hasil ke logs/trades.json
```

### Contoh Peluang yang Dicari

```
Circular Arb:
USDC → mSOL → USDC
Input:  $1000 USDC
Output: $1002.5 USDC
Profit: $2.50 (0.25%)

Triangular Arb:
USDC → SOL → jitoSOL → USDC
Input:  $1000 USDC
Output: $1003.1 USDC
Profit: $3.10 (0.31%)
```

---

## 🗂 Struktur Project

```
solana-flashloan-arb/
├── src/
│   ├── index.ts          → Main loop
│   ├── config.ts         → Load env
│   ├── tokens.ts         → Token list & pairs to monitor
│   ├── priceMonitor.ts   → Scan peluang via Jupiter API
│   ├── executor.ts       → Eksekusi swap on-chain
│   ├── tracker.ts        → P&L logging
│   ├── notifications.ts  → Telegram alerts
│   ├── healthcheck.ts    → HTTP status server
│   └── utils/
│       ├── logger.ts
│       └── rpc.ts
├── logs/                 → Trade history (auto-created)
├── .env.example
├── package.json
└── tsconfig.json
```

---

## 🚀 Setup

### 1. Install

```bash
git clone https://github.com/USERNAME/solana-flashloan-arb.git
cd solana-flashloan-arb
npm install
```

### 2. Environment

```bash
cp .env.example .env
```

Isi `.env`:

```env
WALLET_PRIVATE_KEY=your_base58_private_key
RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_KEY
DRY_RUN=true
MIN_PROFIT_USD=0.10
FLASHLOAN_AMOUNT_USD=1000
```

### 3. Run DRY RUN dulu

```bash
npm run dev
```

Output:
```
======================================================
  SOLANA FLASHLOAN ARB BOT v1.0
======================================================
OK  RPC OK — slot: 415240603
!!  DRY RUN — no real transactions
OK  Bot running! Scanning for arb opportunities...
    SCAN pairs=17 opportunities=0 executed=0
```

### 4. Go Live

```env
DRY_RUN=false
```

```bash
npm run dev
```

---

## ⚙️ Konfigurasi

| Variable | Default | Keterangan |
|---|---|---|
| `WALLET_PRIVATE_KEY` | — | Private key (base58) |
| `RPC_URL` | — | Helius RPC URL |
| `SCAN_INTERVAL_MS` | `3000` | Interval scan (ms) |
| `MIN_PROFIT_USD` | `0.10` | Minimum profit sebelum eksekusi |
| `FLASHLOAN_AMOUNT_USD` | `1000` | Ukuran simulasi trade |
| `MAX_SLIPPAGE_BPS` | `50` | Max slippage (50 = 0.5%) |
| `PRIORITY_FEE_MICROLAMPORTS` | `100000` | Priority fee |
| `DRY_RUN` | `true` | true = simulasi saja |

---

## 💡 Token Pairs yang Dimonitor

Bot secara default memonitor:

**Circular (A → B → A):**
- USDC ↔ mSOL
- USDC ↔ jitoSOL
- USDC ↔ bSOL
- USDC ↔ INF
- USDC ↔ USDT
- SOL ↔ mSOL
- SOL ↔ jitoSOL
- + lebih banyak

**Triangular (A → B → C → A):**
- USDC → SOL → mSOL → USDC
- USDC → SOL → jitoSOL → USDC
- USDC → USDT → SOL → USDC

Tambah pasangan baru di `src/tokens.ts`.

---

## 📊 Health Check

```bash
curl http://localhost:3000
```

```json
{
  "status": "running",
  "uptime": "1h 23m",
  "currentRound": 1480,
  "today": {
    "trades": 7,
    "profitUsd": 3.42,
    "netProfitUsd": 3.38
  }
}
```

---

## 🖥️ Deploy ke VPS

```bash
# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs git

# Clone & setup
git clone https://github.com/USERNAME/solana-flashloan-arb.git
cd solana-flashloan-arb
npm install
cp .env.example .env && nano .env

# Run dengan PM2
npm install -g pm2
pm2 start npm --name "arb-bot" -- run dev
pm2 save && pm2 startup
```

---

## ⚠️ Penting

### Modal yang Dibutuhkan
- **SOL untuk gas:** ~0.1–0.3 SOL
- **Token untuk swap:** kamu butuh USDC/SOL di wallet untuk eksekusi

### True Flashloan vs Ini
Bot ini menggunakan **2 swap terpisah**, bukan 1 transaksi atomik seperti di Ethereum. True atomic flashloan di Solana butuh custom on-chain Rust program. Ini versi yang lebih mudah diimplementasikan dan tetap bisa profit.

### Risiko
- Swap pertama berhasil tapi kedua gagal → sementara holding intermediate token
- Slippage bisa lebih besar dari estimasi saat market volatile
- Selalu test DRY_RUN dulu minimal 1 hari

### Security
- Jangan commit `.env` ke GitHub
- Gunakan wallet dedicated
- Isi SOL secukupnya saja

---

## 📈 Roadmap

- [x] Circular arbitrage scanner
- [x] Triangular arbitrage scanner
- [x] Jupiter API integration
- [x] DRY RUN mode
- [x] P&L tracker
- [x] Telegram notifications
- [x] Health check server
- [ ] True atomic flashloan (Rust on-chain program)
- [ ] Jito bundle integration
- [ ] More token pairs
- [ ] Auto-compound profit

---

## 📄 License

MIT
