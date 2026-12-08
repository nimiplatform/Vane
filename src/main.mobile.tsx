import {
  createMobileNimiAppSession,
  ensureNimiShellMounted,
  type NimiRemoteAppConfig,
} from '@nimiplatform/app-shell/mobile';
import { Browser } from '@capacitor/browser';
import { toast } from 'sonner';
import { mountRemoteVane } from './remote-app';

declare const __NIMI_APP_MOBILE_CONFIG__: Omit<NimiRemoteAppConfig, 'fetch'>;

if (!document.getElementById('nimi-shell-bootstrap') && typeof __NIMI_APP_SHELL_BOOTSTRAP__ !== 'undefined') {
  const script = document.createElement('script');
  script.id = 'nimi-shell-bootstrap';
  script.type = 'application/json';
  script.textContent = JSON.stringify(__NIMI_APP_SHELL_BOOTSTRAP__);
  (document.head ?? document.documentElement).appendChild(script);
}
const shell = ensureNimiShellMounted(document);
const session = createMobileNimiAppSession(__NIMI_APP_MOBILE_CONFIG__);
shell?.attachSession(session, { autoStart: true });

const dispose = mountRemoteVane(true, () => session.dispose());
const openSource = (event: MouseEvent) => {
  const link =
    event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement)) return;
  const url = new URL(link.href, location.href);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.origin === location.origin
  )
    return;
  event.preventDefault();
  void Browser.open({ url: url.href }).catch(() =>
    toast.error('The source could not be opened.'),
  );
};
document.addEventListener('click', openSource, true);
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    document.removeEventListener('click', openSource, true);
    dispose();
  });
