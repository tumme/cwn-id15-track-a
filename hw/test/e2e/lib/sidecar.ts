import { docker, sql, waitHealthy } from './docker';

/**
 * Temporary containers for cases the mock cannot produce (TC-G5-03 upstream timeout / bad answer /
 * unreachable; TC-NFR10-01 env switching). A second web container from the same `app-web` image runs on
 * its own database (`sitegate_<suffix>`) on the compose network, so it never touches the main stack's data.
 */
export const NETWORK = 'app_default';

const FAKE_UPSTREAM = String.raw`
import http.server, json, time, re
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get('content-length') or 0)
        body = self.rfile.read(n)
        m = re.search(rb'filename="([^"]+)"', body)
        name = m.group(1).decode() if m else ''
        attempt = int(self.headers.get('x-attempt') or 0)
        if 'slow' in name:
            time.sleep(3.0)
        if 'fail1' in name and attempt == 1:
            self.send_response(500); self.end_headers(); return
        if 'missing' in name:
            ans = {'P': 4, 'NH': 0, 'NM': 0}
        elif 'range' in name:
            ans = {'P': 1000, 'NH': 0, 'NM': 0, 'NV': 0}
        else:
            ans = {'P': 3, 'NH': 0, 'NM': 0, 'NV': 0}
        out = json.dumps({'raw': {'boxes': [], 'conf_threshold': 0.25, 'imgsz': 640}, 'answer': ans}).encode()
        self.send_response(200)
        self.send_header('content-type', 'application/json')
        self.send_header('x-upstream', 'fake-upstream:9000')
        self.send_header('x-request-id', 'fake%d%d' % (int(time.time()*1000), attempt))
        self.send_header('content-length', str(len(out)))
        self.end_headers(); self.wfile.write(out)
http.server.ThreadingHTTPServer(('0.0.0.0', 9000), H).serve_forever()
`;

/** Fake upstream on port 9000; the container stays up after the server is killed (killFakeServer). */
export function startFakeUpstream(name: string): void {
  stopContainer(name);
  docker(['run', '-d', '--name', name, '--network', NETWORK, '--network-alias', name, '-e', `FAKE=${FAKE_UPSTREAM}`,
    'app-mock-ai-0:latest', 'sh', '-c', 'python -c "$FAKE" & exec sleep 100000']);
}

/** Kill only the HTTP server: the host still resolves, connections are refused (ECONNREFUSED). */
export function killFakeServer(name: string): void {
  docker(['exec', name, 'python', '-c',
    "import os,signal\nfor p in os.listdir('/proc'):\n  if p.isdigit() and int(p)!=os.getpid():\n    try:\n      c=open('/proc/'+p+'/cmdline','rb').read()\n    except Exception:\n      continue\n    if b'ThreadingHTTPServer' in c: os.kill(int(p), signal.SIGKILL)"]);
}

export interface SideWeb {
  name: string;
  port: number;
  url: string;
  db: string;
}

export async function startSideWeb(suffix: string, port: number, env: Record<string, string>): Promise<SideWeb> {
  const name = `sg-e2e-web-${suffix}`;
  const db = `sitegate_${suffix}`;
  stopContainer(name);
  sql(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
  sql(`CREATE DATABASE ${db}`);
  const base: Record<string, string> = {
    NODE_ENV: 'production',
    PORT: '3430',
    HOSTNAME: '0.0.0.0',
    DATABASE_URL: `postgres://sitegate:sitegate-dev@db:5432/${db}`,
    AI_MODE: 'mock',
    AI_BASE_URL: 'http://nginx:8080',
    AI_API_KEY: webEnvKey(),
    ENABLE_TEST_API: '1',
    TEST_KEY: 'hw-test-key',
    BUG_MODE: '0',
    STUDENT_TAG: 'hw-15a-c3bv3n',
    DISPATCHER_CONCURRENCY: '2',
    MOCK_DELAY_MS: '200',
  };
  const all = { ...base, ...env };
  const args = ['run', '-d', '--name', name, '--network', NETWORK, '-p', `127.0.0.1:${port}:3430`];
  // the key is handed over through the docker CLI environment (`-e NAME`), so it never appears in argv or errors
  for (const [k, v] of Object.entries(all)) args.push('-e', k === 'AI_API_KEY' ? k : `${k}=${v}`);
  args.push('app-web:latest');
  docker(args, 120_000, { AI_API_KEY: all.AI_API_KEY });
  const url = `http://127.0.0.1:${port}`;
  await waitHealthy(120_000, url);
  return { name, port, url, db };
}

export function stopContainer(name: string): void {
  try {
    docker(['rm', '-f', name]);
  } catch {
    /* not running */
  }
}

export function dropDb(db: string): void {
  try {
    sql(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
  } catch {
    /* ignore */
  }
}

/** The mock-mode key the main web uses (read at run time, never written to evidence). */
export function webEnvKey(): string {
  return docker(['exec', 'app-web-1', 'printenv', 'AI_API_KEY']).trim();
}
