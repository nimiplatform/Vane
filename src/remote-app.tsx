import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import type { NimiAppScope } from '@nimiplatform/app-shell';
import { VaneClientProvider, VaneRemoteScope, type VaneClient } from './nimi/client-context';
import { createRemoteVane } from './nimi/remote-client';
import { createGuestReferenceVane } from './nimi/guest-reference';
import {
  isRevokedSnapshot,
  NimiShellProvider,
  resolveShellScope,
  resolveStableViewKey,
  useNimiShell,
} from './nimi/shell-context';
import { resetClientSettings, setClientSettings } from './lib/config/clientRegistry';
import ThemeProvider from './components/theme/Provider';
import { Workspace } from './workspace';
import { DocumentSelectionProvider } from './nimi/document-selection';
import './app/globals.css';
import './remote.css';

const lang = new URLSearchParams(location.search).get('lang');
const zh = /^zh([-_]|$)/i.test(lang && /^(zh|en)([-_]|$)/i.test(lang) ? lang : navigator.language);
document.documentElement.lang = zh ? 'zh' : 'en';

function ConnectedWorkspace({ scope }: { scope: NimiAppScope | null }) {
  const [connection, setConnection] = useState<{ scope: NimiAppScope; client: VaneClient }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const clientLifecycle = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    clientLifecycle.current?.abort();
    clientLifecycle.current = controller;
    setError('');
    void createRemoteVane(scope, controller.signal)
      .then(async (client) => {
        const settings = await client.settings.get(controller.signal);
        if (!controller.signal.aborted && !scope.signal.aborted) {
          setClientSettings(settings);
          setConnection({ scope, client });
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && !scope.signal.aborted)
          setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      controller.abort();
      if (clientLifecycle.current === controller) clientLifecycle.current = null;
    };
  }, [scope, attempt]);

  useEffect(
    () => () => {
      clientLifecycle.current?.abort();
      clientLifecycle.current = null;
    },
    [],
  );

  const ready = !!scope && connection?.scope === scope && !scope.signal.aborted;
  const preventDisconnectedAction = (event: SyntheticEvent) => {
    if (!ready && event.target instanceof Element && event.target.closest('button, a, input[type=file]')) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  return (
    <>
      {error && (
        <section className="vane-connect" role="status">
          <h1>{zh ? '连接 PC 上的 Vane' : 'Connect PC Vane'}</h1>
          <p>{error}</p>
          <button disabled={!scope} onClick={() => setAttempt((value) => value + 1)}>
            {zh ? '重新检查 PC 工作区' : 'Check PC workspace'}
          </button>
        </section>
      )}
      {!connection && !error && (
        <p className="vane-connect" role="status">
          {zh ? '正在打开 PC 研究库…' : 'Opening your PC research library…'}
        </p>
      )}
      {connection && (
        <VaneRemoteScope.Provider value={ready ? scope : null}>
          <div onClickCapture={preventDisconnectedAction}>
            <VaneClientProvider client={connection.client}>
              <Workspace key={connection.client.workspaceKey} />
            </VaneClientProvider>
          </div>
        </VaneRemoteScope.Provider>
      )}
    </>
  );
}

function GuestWorkspace() {
  const guestClient = useMemo(() => createGuestReferenceVane(), []);
  return (
    <VaneClientProvider client={guestClient}>
      <Workspace key={guestClient.workspaceKey} />
    </VaneClientProvider>
  );
}

export function RemoteContent({ mobile }: { mobile: boolean }) {
  const { snapshot, viewKey, scope, retained, revoked } = useNimiShell();

  const isRevoked = revoked || isRevokedSnapshot(snapshot);
  const isUnavailable =
    snapshot.identity.status === 'unavailable' ||
    snapshot.runtime.status === 'unavailable' ||
    snapshot.issue !== null;
  const activeScope = isRevoked || isUnavailable ? null : scope ?? resolveShellScope(snapshot);
  const activeViewKey =
    isRevoked || isUnavailable ? null : resolveStableViewKey(viewKey, snapshot, activeScope);

  useEffect(() => {
    if (isRevoked || snapshot.identity.status !== 'signed-in' || (!retained && activeScope === null)) {
      resetClientSettings();
    }
  }, [isRevoked, snapshot.identity.status, retained, activeScope]);

  if (isRevoked) return null;

  if (snapshot.identity.status === 'signed-in') {
    if (!mobile) {
      if (activeViewKey && (activeScope !== null || retained)) {
        return <ConnectedWorkspace key={activeViewKey} scope={activeScope} />;
      }
      if (
        !isUnavailable &&
        (snapshot.runtime.status === 'connecting' || snapshot.runtime.status === 'recovering')
      ) {
        return (
          <p className="vane-connect" role="status">
            {zh ? '正在打开 PC 研究库…' : 'Opening your PC research library…'}
          </p>
        );
      }
      return <GuestWorkspace />;
    }

    if (activeScope !== null || (retained && !isUnavailable)) {
      return (
        <DocumentSelectionProvider key={snapshot.identity.viewKey} signal={snapshot.identity.signal}>
          <ConnectedWorkspace key={snapshot.identity.viewKey} scope={activeScope} />
        </DocumentSelectionProvider>
      );
    }
    if (
      !isUnavailable &&
      (snapshot.runtime.status === 'connecting' || snapshot.runtime.status === 'recovering')
    ) {
      return (
        <DocumentSelectionProvider key={snapshot.identity.viewKey} signal={snapshot.identity.signal}>
          <p className="vane-connect" role="status">
            {zh ? '正在打开 PC 研究库…' : 'Opening your PC research library…'}
          </p>
        </DocumentSelectionProvider>
      );
    }
    return <GuestWorkspace />;
  }

  return <GuestWorkspace />;
}

export function mountRemoteVane(mobile = false, onDispose?: () => void) {
  document.body.classList.add('vane-remote');
  const root = createRoot(document.getElementById('root')!);
  root.render(
    <ThemeProvider followSystem={!mobile}>
      <NimiShellProvider carrier={mobile ? 'mobile' : 'web'}>
        <RemoteContent mobile={mobile} />
        <Toaster />
      </NimiShellProvider>
    </ThemeProvider>,
  );
  return () => {
    root.unmount();
    onDispose?.();
  };
}
