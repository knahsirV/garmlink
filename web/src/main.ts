import { mount } from 'svelte';
import './theme.css';
import App from './App.svelte';
import { boot } from './store.svelte.ts';
import { lookForClaude } from './analysis.svelte.ts';

mount(App, { target: document.getElementById('root')! });
boot();
lookForClaude();
