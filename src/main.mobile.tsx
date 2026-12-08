import {
  createMobileNimiAppSession,
  ensureNimiShellMounted,
  type NimiRemoteAppConfig,
  type NimiShellBootstrap,
} from '@nimiplatform/app-shell/mobile';
import { Browser } from '@capacitor/browser';
import { toast } from 'sonner';
import { APP_ID } from './nimi/constants';
import { mountRemoteVane } from './remote-app';

declare const __NIMI_APP_MOBILE_CONFIG__: Omit<NimiRemoteAppConfig, 'fetch'>;

const MOBILE_BOOTSTRAP: NimiShellBootstrap = {
  appId: APP_ID,
  displayName: 'Vane',
  surfaceTone: 'auto',
  accessMode: 'auth-required',
  carrier: 'mobile',
  aiSlots: [
    {
      slotId: 'main',
      capabilityContract: 'text.generate',
      label: 'Research Model',
      description: 'Primary text, tool calling, and structured research planning model.',
      required: true,
    },
    {
      slotId: 'embed',
      capabilityContract: 'text.embed',
      label: 'Document Embeddings',
      description: 'Embedding model for indexing and searching uploaded documents.',
      required: true,
    },
  ],
};

if (!document.getElementById('nimi-shell-bootstrap')) {
  const script = document.createElement('script');
  script.id = 'nimi-shell-bootstrap';
  script.type = 'application/json';
  script.textContent = JSON.stringify(MOBILE_BOOTSTRAP);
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
