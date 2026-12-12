import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { normalizeBasePath } from '../server/config.ts';

// 서버와 같은 규칙으로 BASE_PATH를 해석한다(기본 /reading, 빈 값은 기본값, '/'는 루트).
const basePath = normalizeBasePath(process.env.BASE_PATH?.trim() || undefined);

export default defineConfig({
  base: `${basePath}/`,
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // design-system/ 은 web/ 밖(저장소 루트)에 있다. 개발 서버가 그 폴더의 CSS를 내줄 수 있게 허용한다.
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
    // 개발 중에는 API를 서버(8080)로 넘긴다. 쿠키 Path(/reading/)가 그대로 맞는다.
    proxy: { [`${basePath}/api`]: 'http://127.0.0.1:8080' },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    target: 'es2022',
    // 작은 폰트 조각을 data: URL로 CSS에 넣지 않는다. 서버의 CSP(font-src 'self')가 data:를 막기 때문이다.
    assetsInlineLimit: 0,
  },
});
