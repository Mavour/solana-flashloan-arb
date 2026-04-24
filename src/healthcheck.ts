import * as http from 'http';
import { getDailyStats, getAllTimeStats } from './tracker';
import { logger } from './utils/logger';

let _uptime  = 0;
let _rounds  = 0;
let _lastScan = new Date().toISOString();
let _mode    = 'unknown';
let _wallet  = 'unknown';
let _server: http.Server | null = null;

export function tickRound() {
  _rounds++;
  _lastScan = new Date().toISOString();
}

export function setMeta(mode: string, wallet: string) {
  _mode = mode; _wallet = wallet;
}

function fmt(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${sec}s` : `${sec}s`;
}

export function startHealthCheck() {
  const port = parseInt(process.env.HEALTHCHECK_PORT ?? '3000');
  _server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (req.url === '/ping') {
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const today   = getDailyStats();
    const allTime = getAllTimeStats();

    res.writeHead(200);
    res.end(JSON.stringify({
      status:       'running',
      uptime:       fmt(_uptime),
      uptimeSeconds: _uptime,
      currentRound: _rounds,
      lastScanAt:   _lastScan,
      mode:         _mode,
      wallet:       _wallet,
      today: {
        trades:      today.totalTrades,
        profitUsd:   today.totalProfitUsd,
        netProfitUsd: today.netProfitUsd,
      },
      allTime: {
        trades:      allTime.totalTrades,
        netProfitUsd: allTime.netProfitUsd,
      },
    }, null, 2));
  });

  _server.listen(port, () => logger.success(`Health check: http://localhost:${port}`));
  _server.on('error', err => logger.warn(`Health check error (non-fatal): ${err.message}`));
  setInterval(() => _uptime++, 1000);
}

export function stopHealthCheck() { _server?.close(); }
