import { redeemTicket } from './auth';
import type { Env } from './env';
import { GAME_ID, TicketError } from './ticket';

export { TicketLedger } from './ledger';

const MAX_BODY_BYTES = 4096;

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function readTicket(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new TicketError('請求太大');
  try {
    return (JSON.parse(text) as { ticket?: unknown }).ticket;
  } catch {
    throw new TicketError('請求格式錯誤');
  }
}

/** Redeems a lobby ticket once and returns the lobby account's display name. */
async function createSession(request: Request, env: Env): Promise<Response> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return json(415, { error: '請用 JSON' });
  try {
    const account = await redeemTicket(env, await readTicket(request), GAME_ID);
    return json(200, { id: account.id, name: account.name });
  } catch (error) {
    if (error instanceof TicketError) return json(401, { error: error.message });
    throw error;
  }
}

function handleApi(request: Request, env: Env, url: URL): Promise<Response> | Response {
  if (url.pathname === '/api/config' && request.method === 'GET') return json(200, { lobbyOrigin: env.LOBBY_ORIGIN, gameId: GAME_ID });
  if (url.pathname === '/api/session' && request.method === 'POST') return createSession(request, env);
  return json(404, { error: '找不到這個 API' });
}

export default {
  fetch(request, env): Promise<Response> | Response {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return handleApi(request, env, url);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
