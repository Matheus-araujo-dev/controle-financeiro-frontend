import React from 'react';
import ReactDOM from 'react-dom/client';
import { SessionQueryProvider } from './store/SessionQueryProvider';
import './styles/theme.css';
import App from './App';
import { initTheme } from './store/theme-store';


// Tema claro/escuro aplicado antes do primeiro render (data-theme no <html>). O tema do
// Ant Design acompanha em AntdScope, nas rotas que ainda o usam.
initTheme();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SessionQueryProvider>
      <App />
    </SessionQueryProvider>
  </React.StrictMode>
);
