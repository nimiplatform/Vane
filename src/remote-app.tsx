import { useEffect, useState, type SyntheticEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import {
  NimiAppSessionProvider, NimiAppAccessGate, NimiConnectionTrigger,
  useNimiAppSession, type NimiAppScope, type NimiAppSession,
} from '@nimiplatform/kit/auth/app';
import { TooltipProvider } from '@nimiplatform/kit/ui';
import { VaneClientProvider, VaneRemoteScope, type VaneClient } from './nimi/client-context';
import { createRemoteVane } from './nimi/remote-client';
import { setClientSettings } from './lib/config/clientRegistry';
import ThemeProvider from './components/theme/Provider';
import { Workspace } from './workspace';
import { DocumentSelectionProvider } from './nimi/document-selection';
import './app/globals.css';
import './remote.css';

const language = navigator.language.startsWith('zh') ? 'zh' : 'en';
const zh = language === 'zh';
const webApp = {
  iconUrl: '/icon.png',
  description: zh ? '查阅文档、研究问题，并通过引文核对原文。' : 'Research questions and check cited passages against your documents.',
  introductionUrl: 'https://nimi.ai/apps/vane',
};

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
  return <>
    <header className="vane-account">
      <strong>Vane</strong>
      <span>{zh ? '研究工作区' : 'Research workspace'}</span>
      <NimiConnectionTrigger language={language} variant="pill" />
    </header>
    {error && <section className="vane-connect" role="status">
      <h1>{zh ? '连接 PC 上的 Vane' : 'Connect PC Vane'}</h1><p>{error}</p>
      <button disabled={!scope} onClick={() => setAttempt(value => value + 1)}>
        {zh ? '重新检查 PC 工作区' : 'Check PC workspace'}
      </button>
    </section>}
    {!connection && !error && <p className="vane-connect" role="status">{zh ? '正在打开 PC 研究库…' : 'Opening your PC research library…'}</p>}
    {connection && <VaneRemoteScope.Provider value={mobile ? undefined : ready ? scope : null}>
      {!ready && <p className="vane-note" role="status">{zh ? '连接恢复前可以继续编辑草稿。' : 'You can keep editing your draft while the connection recovers.'}</p>}
      <div onClickCapture={preventDisconnectedAction}>
        <VaneClientProvider client={connection.client}>
          <Workspace key={connection.client.workspaceKey} />
        </VaneClientProvider>
      </div>
    </VaneRemoteScope.Provider>}
  </>;
}

function Content({ mobile }: { mobile: boolean }) {
  const { snapshot } = useNimiAppSession();
  if (!mobile) return <NimiAppAccessGate title="Vane" language={language} retainWebView webApp={webApp} externalAccountControl>
    {view => <ConnectedWorkspace key={view.viewKey} scope={view.scope} />}
  </NimiAppAccessGate>;
  const gate = <NimiAppAccessGate title="Vane" language={language} externalAccountControl>
    {scope => <ConnectedWorkspace key={scope.viewKey} scope={scope} mobile />}
  </NimiAppAccessGate>;
  return snapshot.identity.status === 'signed-in'
    ? <DocumentSelectionProvider key={snapshot.identity.viewKey} signal={snapshot.identity.signal}>{gate}</DocumentSelectionProvider>
    : gate;
}

export function mountRemoteVane(session: NimiAppSession, mobile = false) {
  document.body.classList.add('vane-remote');
  const root = createRoot(document.getElementById('root')!);
  root.render(<main className="vane-connect" role="status"><h1>Vane</h1><p>{zh ? '正在检查连接…' : 'Checking your connection…'}</p></main>);
  let disposed = false;
  void session.start().then(() => {
    if (!disposed) root.render(
      <ThemeProvider followSystem={!mobile}><TooltipProvider><NimiAppSessionProvider session={session}>
        <Content mobile={mobile} /><Toaster />
      </NimiAppSessionProvider></TooltipProvider></ThemeProvider>,
    );
  });
  return () => { disposed = true; root.unmount(); session.dispose(); };
}
