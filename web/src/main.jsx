import { createRoot } from 'react-dom/client';
import './index.css';
import './app-theme.css';
import './layout.css';
import App from './App.jsx';
import { boot } from './store.js';

createRoot(document.getElementById('root')).render(<App />);
boot();
