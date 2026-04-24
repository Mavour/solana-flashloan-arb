const C: Record<string, string> = {
  reset: '\x1b[0m', red: '\x1b[31m', green: '\x1b[32m',
  yellow: '\x1b[33m', blue: '\x1b[34m', magenta: '\x1b[35m',
  cyan: '\x1b[36m', bold: '\x1b[1m', dim: '\x1b[2m',
};
const ts = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const c  = (col: string, txt: string) => `${C[col]}${txt}${C.reset}`;
export const logger = {
  info:    (msg: string) => console.log(`${c('dim', ts())} ${c('cyan', 'i')} ${msg}`),
  success: (msg: string) => console.log(`${c('dim', ts())} ${c('green', 'OK')} ${c('green', msg)}`),
  warn:    (msg: string) => console.log(`${c('dim', ts())} ${c('yellow', '!!')} ${c('yellow', msg)}`),
  error:   (msg: string, err?: unknown) => { console.error(`${c('dim', ts())} ${c('red', 'ERR')} ${c('red', msg)}`); if (err) console.error(err); },
  header:  (msg: string) => { console.log(`\n${'='.repeat(52)}`); console.log(`  ${msg}`); console.log(`${'='.repeat(52)}\n`); },
  opportunity: (route: string, profit: number, pct: number) => console.log(`${c('dim', ts())} ${c('yellow', 'ARB')} ${c('cyan', route)} profit=${c('green', '$'+profit.toFixed(4))} (${pct.toFixed(3)}%)`),
  trade:   (tx: string, profit: number, dry: boolean) => console.log(`${c('dim', ts())} ${c('green', 'EXECUTED')} ${dry ? '[DRY RUN]' : '[LIVE]'} tx=${tx.slice(0,16)} profit=$${profit.toFixed(4)}`),
  scan:    (pairs: number, opps: number, exec: number) => console.log(`${c('dim', ts())} ${c('blue', 'SCAN')} pairs=${pairs} opportunities=${opps} executed=${exec}`),
};
