import { parseSave } from '../src/game/save';
import { redeemTicket } from './auth';
import type { Env } from './env';
import { parseBearer } from './session';
import { GAME_ID, TicketError } from './ticket';

export { TicketLedger } from './ledger';

const MAX_BODY_BYTES = 4096;
const MAX_SAVE_BYTES = 8192;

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

/** Redeems a lobby ticket once; returns the lobby account and a token for /api/save. */
async function createSession(request: Request, env: Env): Promise<Response> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return json(415, { error: '請用 JSON' });
  try {
    const account = await redeemTicket(env, await readTicket(request), GAME_ID);
    const secret = await env.LEDGER.get(env.LEDGER.idFromName(account.id)).openSession();
    return json(200, { id: account.id, name: account.name, token: `${account.id}.${secret}` });
  } catch (error) {
    if (error instanceof TicketError) return json(401, { error: error.message });
    throw error;
  }
}

async function handleSave(request: Request, env: Env): Promise<Response> {
  const token = parseBearer(request.headers.get('authorization'));
  if (!token) return json(401, { error: '請重新登入大廳' });
  const ledger = env.LEDGER.get(env.LEDGER.idFromName(token.accountId));
  if (request.method === 'GET') {
    const save = await ledger.readSave(token.secret);
    return save === undefined ? json(401, { error: '登入已過期，請重新登入' }) : json(200, { save });
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return json(415, { error: '請用 JSON' });
  const text = await request.text();
  if (text.length > MAX_SAVE_BYTES) return json(413, { error: '存檔太大' });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json(400, { error: '存檔格式錯誤' });
  }
  const save = parseSave(raw);
  if (!save) return json(400, { error: '存檔內容不正確' });
  if (!(await ledger.writeSave(token.secret, save))) return json(401, { error: '登入已過期，請重新登入' });
  return json(200, { save });
}

function handleApi(request: Request, env: Env, url: URL): Promise<Response> | Response {
  if (url.pathname === '/api/config' && request.method === 'GET') return json(200, { lobbyOrigin: env.LOBBY_ORIGIN, gameId: GAME_ID });
  if (url.pathname === '/api/session' && request.method === 'POST') return createSession(request, env);
  if (url.pathname === '/api/save' && (request.method === 'GET' || request.method === 'PUT')) return handleSave(request, env);
  return json(404, { error: '找不到這個 API' });
}

export default {
  fetch(request, env): Promise<Response> | Response {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return handleApi(request, env, url);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
