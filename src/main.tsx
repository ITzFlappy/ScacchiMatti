import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';

const online = /^\/online\/?$/.test(location.pathname);
const Online = React.lazy(() => import('./online/Online'));

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {online ? <React.Suspense fallback={<p>Apertura stanza…</p>}><Online /></React.Suspense> : <App />}
  </React.StrictMode>
);
