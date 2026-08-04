import React from 'react';
import ReactDOM from 'react-dom/client';

// Aplicar tema guardado antes del primer render para evitar flash
if (localStorage.getItem("agora.theme") === "light") {
  document.documentElement.classList.add("light");
}
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import App from './App';
import './index.css';
import { NotificacionProvider } from './context/NotificacionContext';
import { SessionProvider } from './context/SessionContext';
import { Toaster } from "./components/toast";
import { ErrorBoundary } from './components/ErrorBoundary';
import { queryClient } from './lib/queryClient';
import { MetaInboxUnreadProvider } from './modules/metaInbox/context/MetaInboxUnreadContext';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary variant="global">
        <SessionProvider>
          <NotificacionProvider>
            <MetaInboxUnreadProvider>
              <App />
              {/* Toast propio (src/components/toast): fondo oscuro + acento por tipo,
                  estilo en globals.css, sin inyección inline → CSP style-src estricto. */}
              <Toaster />
            </MetaInboxUnreadProvider>
          </NotificacionProvider>
        </SessionProvider>
      </ErrorBoundary>
      {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  </React.StrictMode>
);
