import { createServer } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import { DatabaseSync } from 'node:sqlite';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { resolve, extname } from 'node:path';
import { parseArgs } from 'node:util';
import { api, assetHeaders, mimeTypes } from './portal.mjs';
import { createCatalog } from './catalog.mjs';

if (existsSync('.env')) process.loadEnvFile();
const demo = process.env.DEMO_MODE !== '0';
const {values: options} = parseArgs({options:{host:{type:'string'},port:{type:'string'},strictPort:{type:'boolean'}}});
const host = options.host || process.env.HOST || '127.0.0.1';
if (demo && !['127.0.0.1','localhost','::1'].includes(host)) throw new Error('Demo mode requires a loopback host.');
const {TLS_KEY_FILE, TLS_CERT_FILE} = process.env;
if (Boolean(TLS_KEY_FILE) !== Boolean(TLS_CERT_FILE)) throw new Error('Set both TLS_KEY_FILE and TLS_CERT_FILE to enable HTTPS.');
const tls = TLS_KEY_FILE ? {key:readFileSync(TLS_KEY_FILE),cert:readFileSync(TLS_CERT_FILE)} : null;
const secure = Boolean(tls) || process.env.COOKIE_SECURE === '1';
const catalog = createCatalog(process.env.PORTAL_FIRMS_JSON);
const defaultFirm = catalog.firms[0].id;
const legacyFirm = catalog.byId.has('orbit') ? 'orbit' : defaultFirm;
const accounts = JSON.parse(process.env.PORTAL_ACCOUNTS_JSON || '[]');
const secret = process.env.SESSION_SECRET || randomBytes(32);
if (!demo && (!Array.isArray(accounts) || !accounts.length || accounts.some(a => !a || typeof a.username !== 'string' || !a.username.trim()
  || typeof a.password !== 'string' || a.password.length < 12 || !['reviewer','client'].includes(a.role)
  || (a.role === 'reviewer' && !catalog.byId.has(a.firmId ?? legacyFirm)))
  || new Set(accounts.map(account => account.username)).size !== accounts.length
  || (process.env.SESSION_SECRET || '').length < 32)) {
  throw new Error('Configure unique accounts with passwords of 12+ characters reviewer firm IDs, and a SESSION_SECRET of 32+ characters.');
}
mkdirSync('data/originals', {recursive:true,mode:0o700});
const sqlite = new DatabaseSync('data/portal.sqlite');
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
sqlite.exec('BEGIN IMMEDIATE');
if (!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='requests'").get()) {
  sqlite.exec(readFileSync(new URL('./schema.sql', import.meta.url),'utf8'));
} else {
  const fields = new Set(sqlite.prepare('PRAGMA table_info(requests)').all().map(field => field.name));
  if (!fields.has('firm_id')) {
    sqlite.exec("ALTER TABLE requests ADD COLUMN firm_id TEXT NOT NULL DEFAULT 'orbit'");
    sqlite.prepare('UPDATE requests SET firm_id=?').run(legacyFirm);
  }
  if (!fields.has('service')) {
    sqlite.exec("ALTER TABLE requests ADD COLUMN service TEXT NOT NULL DEFAULT 'review' CHECK(service IN ('review','draft','consult'))");
    sqlite.exec("UPDATE requests SET service='consult' WHERE kind='query'");
  }
  sqlite.exec('CREATE INDEX IF NOT EXISTS requests_firm_created ON requests(firm_id, created_at DESC)');
}
sqlite.exec('COMMIT');
const DB = {prepare(sql) {
  const statement = sqlite.prepare(sql);
  return {bind(...parameters) {
    return {
      first:() => statement.get(...parameters),
      all:() => ({results:statement.all(...parameters)}),
      run:() => ({meta:statement.run(...parameters)})
    };
  }};
}};
const BUCKET = {
  put:(key, bytes) => writeFile(resolve('data',key),Buffer.from(bytes),{mode:0o600,flag:'wx'}),
  async get(key) {
    try { return {body:await readFile(resolve('data',key))}; }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  },
  delete:key => unlink(resolve('data',key))
};
const config = {...process.env, DB, BUCKET, catalog, defaultFirm};
const digest = value => createHmac('sha256',secret).update(value).digest('base64url');
const matches = (one,two) => timingSafeEqual(Buffer.from(digest(one)), Buffer.from(digest(two)));
const cookie = (value, ttl) => 'portal_session=' + value + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + ttl + (secure ? '; Secure' : '');
const ttl = 8 * 60 * 60;
const loginAttempts = new Map();

function identity(req) {
  if (demo) {
    const selected = req.headers.get('x-demo-firm');
    return {demo, role:req.headers.get('x-demo-role') === 'client' ? 'client' : 'reviewer', owner:'demo:local',
      firm:catalog.byId.has(selected) ? selected : defaultFirm};
  }
  const token = /(?:^|;\s*)portal_session=([^;]+)/.exec(req.headers.get('cookie') || '')?.[1];
  if (!token || token.length > 2048) return null;
  const [value, signature] = token.split('.');
  if (!signature || !matches(digest(value),signature)) return null;
  try {
    const {username,expires} = JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
    if (expires < Date.now()) return null;
    const account = accounts.find(item => item.username === username);
    return account ? {demo,role:account.role,owner:'local:' + username,firm:account.role === 'reviewer' ? (account.firmId ?? legacyFirm) : null} : null;
  } catch { return null; }
}

function loginResponse(error, status, headers) {
  return Response.json(error ? {error} : {ok:true}, {status,headers:{'Cache-Control':'no-store',...headers}});
}

async function login(req, address) {
  if (req.method !== 'POST' || req.headers.get('x-portal-action') !== '1' || demo) return loginResponse('Unavailable.', 404);
  if (new URL(req.url).pathname === '/api/logout') return loginResponse(null,200,{'Set-Cookie':cookie('',0)});
  const now = Date.now();
  for (const [key, entry] of loginAttempts) if (entry.until < now) loginAttempts.delete(key);
  const entry = loginAttempts.get(address) || {count:0,until:now + 60_000};
  entry.count++;
  loginAttempts.set(address,entry);
  if (entry.count > 10) return loginResponse('Too many attempts. Try again in one minute.',429);
  let form;
  try { form = await req.json(); } catch { return loginResponse('Invalid login.',400); }
  if (typeof form?.username !== 'string' || typeof form.password !== 'string') return loginResponse('Enter your username and password.',400);
  const account = accounts.find(item => item.username === form.username);
  if (!matches(form.password, account?.password || digest('invalid-user')) || !account) return loginResponse('Invalid username or password.',401);
  loginAttempts.delete(address);
  const value = Buffer.from(JSON.stringify({username:account.username,expires:now + ttl*1000})).toString('base64url');
  return loginResponse(null, 200, {'Set-Cookie':cookie(value + '.' + digest(value),ttl)});
}

async function handle(incoming, outgoing) {
  try {
    if (demo && !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(incoming.headers.host || '')) {
      outgoing.writeHead(403);
      outgoing.end('Demo mode is available on localhost only.');
      return;
    }
    const url = new URL(incoming.url,'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const writing = !['GET','HEAD'].includes(incoming.method);
      const limit = ['/api/login','/api/logout'].includes(url.pathname) ? 8 * 1024 : 16 * 1024 * 1024;
      let size = 0;
      const chunks = [];
      if (writing) for await (const chunk of incoming) {
        size += chunk.length;
        if (size > limit) {
          outgoing.writeHead(413,{'Content-Type':'application/json','Connection':'close'});
          outgoing.end(JSON.stringify({error:'Request is too large.'}));
          return;
        }
        chunks.push(chunk);
      }
      const req = new Request(url,{method:incoming.method,headers:incoming.headers,body:writing ? Buffer.concat(chunks) : undefined});
      const result = ['/api/login','/api/logout'].includes(url.pathname)
        ? await login(req,incoming.socket.remoteAddress)
        : await api(req,config,identity(req));
      outgoing.writeHead(result.status,Object.fromEntries(result.headers));
      if (result.body) Readable.fromWeb(result.body).pipe(outgoing);
      else outgoing.end();
      return;
    }
    const name = ({'/':'marketplace.html','/workspace':'index.html'})[url.pathname] || url.pathname.slice(1);
    if (!/^[A-Za-z0-9_.-]+$/.test(name) || !mimeTypes[extname(name).slice(1)] || !existsSync(new URL('../public/' + name,import.meta.url))) {
      outgoing.writeHead(404);
      outgoing.end('Page not found.');
      return;
    }
    outgoing.writeHead(200,{...assetHeaders,'Cache-Control':'no-cache','Content-Type':mimeTypes[extname(name).slice(1)]});
    createReadStream(new URL('../public/' + name,import.meta.url)).pipe(outgoing);
  } catch (error) {
    console.error(error?.name);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  }
}
const server = tls ? createTlsServer(tls,handle) : createServer(handle);
server.listen(Number(options.port || process.env.PORT || 3000),host,() => {
  const address = host.includes(':') ? '[' + host + ']' : host;
  console.log('AdvoHQ is available at ' + (tls ? 'https://' : 'http://') + address + ':' + server.address().port);
});
