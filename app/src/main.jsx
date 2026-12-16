import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { createMockFormulusApi } from './utils/mockFormulusApi';
// Import extension functions to bundle them with the app
import './extensions/index.js';

(async function () {
  const container = document.getElementById('root');
  let api = null;
  let useMockFormPlayer = false;

  try {
    api = await window.getFormulus();
    console.log('✅ Formulus API loaded successfully');
  } catch (err) {
    // Not running inside Formulus (e.g. browser dev) – use mock API
    console.warn('Formulus API not available, using mock API for local development.', err.message);
    api = await createMockFormulusApi();
    useMockFormPlayer = true;
    console.log('✅ Mock Formulus API ready (data persists in localStorage)');
  }

  // Render the app
  ReactDOM.createRoot(container).render(
    <React.StrictMode>
      <App formulusApi={api} useMockFormPlayer={useMockFormPlayer} />
    </React.StrictMode>
  );
})();
