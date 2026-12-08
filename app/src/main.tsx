import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import Themed from './theme/Themed';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('页面上没有 #root');

createRoot(container).render(
  <StrictMode>
    <Themed>
      <App />
    </Themed>
  </StrictMode>,
);
