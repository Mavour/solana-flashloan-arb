import { Connection, ConnectionConfig } from "@solana/web3.js";
import { logger } from "./logger";
const CFG: ConnectionConfig = { commitment: "confirmed", confirmTransactionInitialTimeout: 60000 };
let _conn: Connection | null = null;
export function getConnection(url: string): Connection {
  if (!_conn) { _conn = new Connection(url, CFG); logger.info(`RPC: ${url.slice(0, 50)}...`); }
  return _conn;
}
export async function testConnection(conn: Connection): Promise<void> {
  const slot = await conn.getSlot();
  logger.success(`RPC OK - slot: ${slot}`);
}
export function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}
