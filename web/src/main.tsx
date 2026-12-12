import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
// 디자인 시스템의 글꼴(제목 Noto Serif KR, 본문 Noto Sans KR)을 같은 출처에서 내보낸다. 구글 글꼴 서버로는 요청이 가지 않는다.
import '@fontsource-variable/noto-serif-kr/index.css';
import '@fontsource-variable/noto-sans-kr/index.css';
import './styles.css';
import { App } from './App.tsx';
import { AuthProvider } from './auth.tsx';
import { ToastProvider } from './components/Toast.tsx';

const container = document.getElementById('root');
if (container === null) throw new Error('#root를 찾을 수 없어요');

// Vite의 base('/reading/')에서 끝 슬래시를 뺀 값이 라우터 basename이다.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

createRoot(container).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
