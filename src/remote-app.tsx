import { useEffect, useState, type SyntheticEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import type { NimiAppScope } from '@nimiplatform/app-shell';
import { VaneClientProvider, VaneRemoteScope, type VaneClient } from './nimi/client-context';
import { createRemoteVane } from './nimi/remote-client';
import { NimiShellProvider, useNimiShell } from './nimi/shell-context';
import { setClientSettings } from './lib/config/clientRegistry';
import ThemeProvider from './components/theme/Provider';
import { Workspace } from './workspace';
import { DocumentSelectionProvider } from './nimi/document-selection';
import './app/globals.css';
import './remote.css';

const language = navigator.language.startsWith('zh') ? 'zh' : 'en';
const zh = language === 'zh';

function ConnectedWorkspace({ scope, mobile = false }: { scope: NimiAppScope | null; mobile?: boolean }) {
  const [connection, setConnection] = useState<{ scope: NimiAppScope; client: VaneClient }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!scope) return;
    let current = true;
    setError('');
    void createRemoteVane(scope)
      .then(async (client) => {
        const settings = await client.settings.get();
        if (current && !scope.signal.aborted) {
          setClientSettings(settings);
          setConnection({ scope, client });
        }
      })
      .catch((error) => {
        if (current && !scope.signal.aborted)
          setError(error instanceof Error ? error.message : String(error));
      });
    return () => { current = false; };
  }, [scope, attempt]);

  const ready = !!scope && connection?.scope === scope && !scope.signal.aborted;
  const preventDisconnectedAction = (event: SyntheticEvent) => {
    if (!ready && event.target instanceof Element && event.target.closest('button, a, input[type=file]')) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  return (
    <>
      <header className="vane-account">
        <strong>Vane</strong>
        <span>{zh ? '研究工作区' : 'Research workspace'}</span>
        <nimi-status-pill variant="pill" align="end" />
      </header>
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
        <VaneRemoteScope.Provider value={mobile ? undefined : ready ? scope : null}>
          {!ready && (
            <p className="vane-note" role="status">
              {zh ? '连接恢复前可以继续编辑草稿。' : 'You can keep editing your draft while the connection recovers.'}
            </p>
          )}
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

function Content({ mobile }: { mobile: boolean }) {
  const { snapshot } = useNimiShell();
  if (snapshot.identity.status !== 'signed-in') return null;
  if (!mobile) {
    if (!snapshot.webView) return null;
    return <ConnectedWorkspace key={snapshot.webView.viewKey} scope={snapshot.webView.scope} />;
  }
  return (
    <DocumentSelectionProvider key={snapshot.identity.viewKey} signal={snapshot.identity.signal}>
      {snapshot.runtime.status === 'connected' ? (
        <ConnectedWorkspace key={snapshot.runtime.scope.viewKey} scope={snapshot.runtime.scope} mobile />
      ) : null}
    </DocumentSelectionProvider>
  );
}

export function mountRemoteVane(mobile = false, onDispose?: () => void) {
  document.body.classList.add('vane-remote');
  const root = createRoot(document.getElementById('root')!);
  root.render(
    <ThemeProvider followSystem={!mobile}>
      <NimiShellProvider>
        <Content mobile={mobile} />
        <Toaster />
      </NimiShellProvider>
    </ThemeProvider>,
  );
  return () => {
    root.unmount();
    onDispose?.();
  };
}
