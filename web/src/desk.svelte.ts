// The laptop layout: true when the page is at least DESK_MIN wide. Screens read
// it to leave out what the laptop's top bar already shows.
import { MediaQuery } from 'svelte/reactivity';

export const DESK_MIN = 1024;
const query = new MediaQuery(`min-width: ${DESK_MIN}px`, false);
export const isDesk = () => query.current;
