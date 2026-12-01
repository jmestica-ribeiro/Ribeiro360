import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import './index.css'
import App from './App.jsx'

// ── Versión nueva publicada ──────────────────────────────────────────────────
// Si alguien tenía la intranet abierta durante una publicación, su pestaña sigue pidiendo
// los archivos de la versión anterior (que ya no existen) y falla al navegar.
// En ese caso recargamos una vez para traer la versión nueva (con un freno anti-bucle).
const RELOAD_KEY = 'r360-reload-version-nueva';
function recargarPorVersionNueva() {
  try {
    const ultima = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - ultima < 15000) return; // ya se recargó hace instantes: no insistir
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* sin sessionStorage: recargamos igual */ }
  window.location.reload();
}
const ES_CHUNK_VIEJO = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Expected a JavaScript-or-Wasm module script/i;

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  recargarPorVersionNueva();
});
window.addEventListener('unhandledrejection', (event) => {
  if (ES_CHUNK_VIEJO.test(String(event.reason?.message ?? event.reason ?? ''))) recargarPorVersionNueva();
});
window.addEventListener('error', (event) => {
  if (ES_CHUNK_VIEJO.test(String(event.message ?? event.error?.message ?? ''))) recargarPorVersionNueva();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
