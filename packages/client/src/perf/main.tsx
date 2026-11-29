import { createRoot } from 'react-dom/client';
import '../index.css';
import PerfApp, { perfApi } from './PerfApp';

declare global {
  interface Window {
    __perf: typeof perfApi;
  }
}

window.__perf = perfApi;
createRoot(document.getElementById('root')!).render(<PerfApp />);
