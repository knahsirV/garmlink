// The laptop layout: true when the page is at least DESK_MIN wide. Screens read
// it to leave out what the laptop's top bar already shows.
import { createContext, useContext, useSyncExternalStore } from 'react';

export const DESK_MIN = 1024;
const query = typeof matchMedia === 'function' ? matchMedia(`(min-width: ${DESK_MIN}px)`) : null;
const subscribe = fn => { if (!query) return () => {}; query.addEventListener('change', fn); return () => query.removeEventListener('change', fn); };
export const useWide = () => useSyncExternalStore(subscribe, () => !!(query && query.matches));

export const Desk = createContext(false);
export const useDesk = () => useContext(Desk);
