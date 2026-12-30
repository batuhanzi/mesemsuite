import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Kabuk from './Kabuk';
import './stil.css';

// Kayıtlı tema adresle gelir; ekran ilk çizimden önce doğru renkle açılır.
document.documentElement.dataset.tema = new URLSearchParams(location.search).get('tema') === 'koyu' ? 'koyu' : 'acik';

createRoot(document.getElementById('kok')!).render(
  <StrictMode>
    <Kabuk />
  </StrictMode>,
);
