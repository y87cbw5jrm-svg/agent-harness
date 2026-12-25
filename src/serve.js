/* The agents' side of the harness over the network: one server that outside agents connect to over MCP, from
   this computer or from anywhere (`harness serve`). Each comes with a key of its own, which the owner made with
   `harness agent invite <id>`, and the key decides who it is: every call is made as that agent, with the same
   tools and the same rules as the others. Nothing of the owner's is here.

   Every request stands alone, so a key that was replaced, or an agent that was suspended, stops at the next one.
   The server speaks plain HTTP and listens on this computer only, unless told otherwise. An address on the
   internet, with https, comes from a tunnel or a proxy in front of it. */
import http from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Harness, HarnessError } from './harness.js';
import { createServer } from './mcp.js';
import { PORT, HOST, PATH, LOCAL } from './outside.js';
import { DocumentFolder } from './document-folder.js';

/** How big one request may be: many times the longest draft. */
export const MAX_BODY = 1024 * 1024;

function refuse(res, status, message, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

/** The key a request comes with: in its header or, for an app that can't send one, at the end of the address. */
function keyOf(req, path) {
  const bearer = /^Bearer +(\S+) *$/i.exec(req.headers.authorization || '');
  return bearer ? bearer[1] : path.startsWith(`${PATH}/`) ? path.slice(PATH.length + 1) : '';
}

async function answer(h, req, res, origins) {
  const path = req.url.split('?')[0];
  if (path !== PATH && !path.startsWith(`${PATH}/`)) return refuse(res, 404, `Nothing here. Agents connect to ${PATH}, each with its own key.`);
  /* Agents rarely say where a request comes from; web pages always do, and no web page has any business here
     unless the owner says so. The browser of one that has asks first, without the key. */
  const { origin } = req.headers;
  if (origin) {
    if (!origins.includes(origin)) return refuse(res, 403, 'This server takes no requests from web pages. If your agent runs on one, start the server with: harness serve --origin <the address of that page, like https://example.com>');
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'origin');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'authorization, content-type, accept, mcp-protocol-version, mcp-session-id', 'access-control-max-age': '600' });
      return res.end();
    }
  }
  const agent = h.agentByKey(keyOf(req, path));
  if (!agent) return refuse(res, 401, 'This needs the key of an agent that was invited: harness agent invite <id>. An older key stops working when a new one is made.', { 'www-authenticate': 'Bearer realm="harness"' });
  if (agent.status === 'suspended') return refuse(res, 403, `Agent "${agent.id}" is suspended.`);
  if (req.method !== 'POST') return refuse(res, 405, 'This server answers requests one by one: send them with POST.', { allow: 'POST' });
  const server = createServer(h, agent.id);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_BODY });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}

/** Starts the server for a harness. origins: the web pages that may send requests, none by default. Port 0 takes
    a free one. */
export async function serve(h, { port = PORT, host = HOST, origins = [] } = {}) {
  const server = http.createServer((req, res) => {
    answer(h, req, res, origins).catch(error => {
      process.stderr.write(`harness: ${error && error.stack || error}\n`);
      if (!res.headersSent) refuse(res, 500, 'Something went wrong in the harness. Its owner can see what, where the server runs.');
      else res.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', error => reject(error.code === 'EADDRINUSE'
      ? new HarnessError('conflict', `Something else listens on port ${port} already. Take another one: harness serve --port ${port + 1}`)
      : new HarnessError('invalid', `The server can’t listen on ${host}, port ${port}: ${error.message}`)));
    server.listen(port, host, resolve);
  });
  const at = server.address();
  return {
    address: `http://${['0.0.0.0', '::'].includes(at.address) ? '<this computer>' : at.family === 'IPv6' ? `[${at.address}]` : at.address}:${at.port}${PATH}`,
    local: LOCAL.includes(host),
    close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }),
  };
}

/** `harness serve`: runs until it is stopped. */
export async function runServe({ path, port, host, origins, say }) {
  const h = new Harness({ path });
  new DocumentFolder(h, path);
  let running;
  try { running = await serve(h, { port, host, origins }); } catch (error) { h.close(); throw error; }
  const invited = h.invited();
  say(`Agents connect to ${running.address}, each with its own key.`);
  say(invited.length ? `Invited: ${invited.map(a => `${a.id} (${a.seenAt ? `last here ${a.seenAt.slice(0, 16).replace('T', ' ')}` : 'not here yet'})`).join(', ')}.`
    : 'No agent has a key yet. Make one with: harness agent invite <id>');
  say(running.local ? 'It listens on this computer only. For an agent somewhere else, put a tunnel or a proxy with https in front of it.'
    : 'It listens on the network without encryption, so a key can be read on the way. Put https in front of it before an agent comes in over the internet.');
  say('Stop it with Ctrl-C.');
  const stop = () => running.close().then(() => { h.close(); process.exit(0); });
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
