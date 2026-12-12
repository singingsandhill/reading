import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Hono, type Context } from 'hono';
import type { AppEnv } from './types.ts';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const IMMUTABLE = 'public, max-age=31536000, immutable';
const SHORT = 'public, max-age=3600';
const REVALIDATE = 'no-cache';

/**
 * 요청 경로를 안전한 세그먼트로 풀어 쓴다. 점으로 시작하는 이름(`..`, `.env`), 구분자(`/`, `\`)나 널 문자가 든 이름,
 * 잘못된 퍼센트 인코딩이 하나라도 있으면 null. 이렇게 하면 `path.join` 결과가 항상 webDist 아래에 머문다.
 */
function safeSegments(relative: string): string[] | null {
  const segments: string[] = [];
  for (const raw of relative.split('/')) {
    if (raw === '') continue;
    let segment: string;
    try {
      segment = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (segment === '' || segment.startsWith('.') || /[\\/\0]/.test(segment)) return null;
    segments.push(segment);
  }
  return segments;
}

function matchesEtag(header: string | undefined, etag: string): boolean {
  if (header === undefined) return false;
  return header.split(',').some((candidate) => {
    const value = candidate.trim();
    return value === '*' || value === etag;
  });
}

function statFile(file: string): fs.Stats | null {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() ? stat : null;
  } catch {
    return null;
  }
}

function fileResponse(c: Context, file: string, stat: fs.Stats, cacheControl: string): Response {
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = new Headers({
    'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': cacheControl,
    ETag: etag,
  });
  if (matchesEtag(c.req.header('if-none-match'), etag)) return new Response(null, { status: 304, headers });
  headers.set('Content-Length', String(stat.size));
  // HEAD는 파일을 열지 않는다(열기만 하고 읽지 않으면 파일 핸들이 남는다).
  if (c.req.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, { status: 200, headers });
}

/**
 * 빌드된 SPA(`web/dist`)를 서빙한다. 마운트 위치는 basePath 루트이고 API 뒤에 붙는다.
 * - `assets/` 아래(해시 파일명)는 1년 immutable, 그 밖의 파일은 1시간, `index.html`은 매번 확인(no-cache).
 * - 확장자가 없는 경로(`/books/1`)는 SPA 경로이므로 `index.html`. 확장자가 있는데 없는 파일은 404(HTML을 주지 않는다).
 */
export function staticRoutes(options: { webDist: string; basePath: string }): Hono<AppEnv> {
  const root = path.resolve(options.webDist);
  const app = new Hono<AppEnv>();

  app.get('*', (c) => {
    const segments = safeSegments(c.req.path.slice(options.basePath.length));
    if (segments === null) return c.text('Not Found', 404);

    const last = segments[segments.length - 1] ?? '';
    const isAssetRequest = segments.length > 0 && /\.[A-Za-z0-9]{1,10}$/.test(last);
    if (isAssetRequest) {
      const file = path.join(root, ...segments);
      const stat = statFile(file);
      if (stat === null) return c.text('Not Found', 404);
      const isIndex = segments.length === 1 && last === 'index.html';
      const cacheControl = isIndex ? REVALIDATE : segments[0] === 'assets' ? IMMUTABLE : SHORT;
      return fileResponse(c, file, stat, cacheControl);
    }

    const indexFile = path.join(root, 'index.html');
    const indexStat = statFile(indexFile);
    if (indexStat === null) return c.text('웹 화면이 아직 빌드되지 않았어요. npm run build를 실행하세요.', 503);
    return fileResponse(c, indexFile, indexStat, REVALIDATE);
  });

  return app;
}
