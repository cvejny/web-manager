import { Redis } from "@upstash/redis";

/**
 * Sdílený Upstash KV store je připojený i k dalším projektům,
 * proto má Web Manager vlastní prefix klíče.
 */
export const BOARD_KEY = "web-manager:board";

let client: Redis | null = null;

export function getRedis(): Redis | null {
  if (client) return client;

  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;

  client = new Redis({ url, token });
  return client;
}
