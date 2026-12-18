import { createRoot } from 'react-dom/client';
import './theme.css';
import App from './App.jsx';
import { boot } from './store.js';
import { lookForClaude } from './analysis.js';

createRoot(document.getElementById('root')).render(<App />);
boot();
lookForClaude();
