import { useEffect, useState } from 'react';

// Hash routes work on GitHub Pages without server rewrites, and the phone's back button works.
export type Route =
  | { name: 'home' }
  | { name: 'faults' }
  | { name: 'fault'; key: string }
  | { name: 'howto' }
  | { name: 'proc'; key: string }
  | { name: 'ask'; q: string; voice: boolean; chat: boolean }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const h = decodeURIComponent(hash.replace(/^#\/?/, ''));
  const [head, ...rest] = h.split('/');
  const arg = rest.join('/');
  switch (head) {
    case 'faults':
      return { name: 'faults' };
    case 'fault':
      return arg ? { name: 'fault', key: arg } : { name: 'faults' };
    case 'howto':
      return { name: 'howto' };
    case 'proc':
      return arg ? { name: 'proc', key: arg } : { name: 'howto' };
    case 'ask': {
      // ?voice = the question was spoken; ?chat = the technician asked the chat explicitly (topic or "מה עושים?" button)
      const voice = arg.endsWith('?voice');
      const chat = arg.endsWith('?chat');
      return { name: 'ask', q: voice ? arg.slice(0, -6) : chat ? arg.slice(0, -5) : arg, voice, chat };
    }
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'home' };
  }
}

export function go(path: string): void {
  window.location.hash = `#/${path}`;
}

export function back(): void {
  if (window.history.length > 1) window.history.back();
  else go('');
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
