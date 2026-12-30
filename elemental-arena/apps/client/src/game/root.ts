/** The game may be served from any folder; the lab pages sit one level down. */
export const ROOT = import.meta.env.BASE_URL === './' && location.pathname.includes('/lab/') ? '../' : import.meta.env.BASE_URL;
