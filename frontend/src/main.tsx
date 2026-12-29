import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { clienteConsultas } from '@/api/consultas';
import { App } from './App';
import { prepararActualizaciones } from './actualizacion';
import { cargarDetector } from './motor/detector';
import './index.css';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

// El modelo se adelanta para que Empezar responda antes. Si falla, se reintenta y avisa al pulsarlo.
// El service worker espera a que termine para no descargar dos veces los mismos archivos.
cargarDetector()
  .catch((error) => console.warn('No se ha podido adelantar la carga del modelo:', error))
  .finally(prepararActualizaciones);
