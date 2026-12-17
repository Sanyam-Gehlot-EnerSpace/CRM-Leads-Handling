/**
 * FILE: client/src/main.jsx
 * PURPOSE (plain English): Entry point that mounts the React application onto the web page.
 * TECHNICAL NOTES: Wraps App in React StrictMode and imports global Tailwind styles.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
