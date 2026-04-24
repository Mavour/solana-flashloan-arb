import { logger } from './utils/logger';

let _token  = '';
let _chatId = '';
let _enabled = false;

export function initTelegram() {
  _token   = process.env.TELEGRAM_BOT_TOKEN ?? '';
  _chatId  = process.env.TELEGRAM_CHAT_ID ?? '';
  _enabled = !!(_token && _chatId);
  if (!_enabled) logger.warn('Telegram not configured — notifications disabled');
  else logger.success('Telegram notifications enabled');
}

async function send(text: string) {
  if (!_enabled) return;
  try {
    await fetch(`https://api.telegram.org/bot${_token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: _chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
  } catch { /* non-fatal */ }
}

export const notify = {
  started: (wallet: string, dry: boolean) =>
    send(`🤖 <b>Flashloan Arb Bot Started</b>\nWallet: <code>${wallet.slice(0, 8)}...</code>\nMode: <code>${dry ? 'DRY RUN' : 'LIVE'}</code>`),

  trade: (route: string, profit: number, tx: string, dry: boolean) =>
    send(
      `💰 <b>${dry ? '[DRY RUN] ' : ''}ARB EXECUTED</b>\n` +
      `Route: <code>${route}</code>\n` +
      `Profit: <b>+$${profit.toFixed(4)}</b>\n` +
      (dry ? '' : `Tx: <a href="https://solscan.io/tx/${tx}">${tx.slice(0, 16)}...</a>`)
    ),

  error: (msg: string) =>
    send(`❌ <b>FATAL ERROR</b>\n<code>${msg.slice(0, 400)}</code>`),

  daily: (trades: number, profit: number) =>
    send(`📊 <b>Daily Summary</b>\nTrades: <code>${trades}</code>\nProfit: <b>$${profit.toFixed(4)}</b>`),
};
