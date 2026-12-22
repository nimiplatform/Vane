import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiAppSession,
  type NimiAppSessionSnapshot,
  type NimiScopeChangeReason,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import { resetClientSettings } from '@/lib/config/clientRegistry';

export type VaneShellCarrier = 'desktop' | 'web' | 'mobile';

const INITIAL_SNAPSHOT: NimiAppSessionSnapshot = Object.freeze({
  identity: { status: 'checking' as const },
  runtime: { status: 'disconnected' as const },
  busy: 'none' as const,
  issue: null,
  pendingRevocation: false,
  revoked: false,
  webView: null,
  view: null,
});

export interface VaneShellScopeState {
  readonly scope: NimiAppScope | null;
  readonly viewKey: string | null;
  readonly retained: boolean;
  readonly reason: NimiScopeChangeReason | null;
  readonly revoked: boolean;
}

export interface VaneNimiShellContextValue extends VaneShellScopeState {
  readonly shell: NimiShellElement | null;
  readonly session: NimiAppSession | null;
  readonly snapshot: NimiAppSessionSnapshot;
  readonly slotVersion: number;
}

export function isRevokedSnapshot(snapshot: NimiAppSessionSnapshot): boolean {
  return snapshot.revoked;
}

export function resolveShellScope(snapshot: NimiAppSessionSnapshot): NimiAppScope | null {
  return snapshot.runtime.status === 'connected'
    ? snapshot.runtime.scope
    : snapshot.view?.scope ?? null;
}

/**
 * Unified `@nimiplatform/app-shell@0.28.0` viewKey resolution:
 * ALWAYS `detailViewKey ?? snapshot?.view?.viewKey ?? effectiveScope?.viewKey ?? null`.
 * Never compares `scope.viewKey` (`connection-*`) against `view.viewKey` (`web-*-*`)
 * or `identity.viewKey` (`identity-*`), and stays consistent across `nimi:scope-change`
 * and same-tick `nimi:state-change` on Desktop, Web, and Mobile.
 */
export function resolveStableViewKey(
  detailViewKey: string | null | undefined,
  snapshot: NimiAppSessionSnapshot | null | undefined,
  scope?: NimiAppScope | null,
): string | null {
  const effectiveScope =
    scope !== undefined
      ? scope
      : snapshot
        ? resolveShellScope(snapshot)
        : null;
  return (
    detailViewKey ??
    snapshot?.view?.viewKey ??
    effectiveScope?.viewKey ??
    null
  );
}

/** Convenience projection for a snapshot with no event detail viewKey. */
export function resolveShellViewKey(snapshot: NimiAppSessionSnapshot): string | null {
  return resolveStableViewKey(null, snapshot);
}

export function isShellUnavailable(snapshot: NimiAppSessionSnapshot, carrier?: VaneShellCarrier): boolean {
  // A connection error can follow a transient disconnect without retiring the Web workspace.
  const retainedWebView =
    carrier === 'web' && snapshot.identity.status === 'signed-in' && !snapshot.revoked && snapshot.view !== null;
  return (
    snapshot.identity.status === 'unavailable' ||
    snapshot.runtime.status === 'unavailable' ||
    (snapshot.issue !== null && !retainedWebView)
  );
}

function isMobileBackgroundSuspendSnapshot(
  previous: VaneShellScopeState,
  snapshot: NimiAppSessionSnapshot | null | undefined,
  carrier: VaneShellCarrier | undefined,
): boolean {
  if (carrier !== 'mobile') return false;
  if (previous.revoked) return false;
  if (previous.viewKey === null || (previous.scope === null && !previous.retained)) return false;
  if (!snapshot) return true;
  if (isRevokedSnapshot(snapshot)) return false;
  if (snapshot.identity.status !== 'signed-in') return false;
  if (isShellUnavailable(snapshot, carrier)) return false;
  if (snapshot.runtime.status === 'disconnected' && snapshot.runtime.reason) return false;
  return (
    snapshot.runtime.status === 'disconnected' ||
    snapshot.runtime.status === 'connecting' ||
    snapshot.runtime.status === 'recovering'
  );
}

export function initialScopeState(
  snapshot: NimiAppSessionSnapshot,
  carrier?: VaneShellCarrier,
): VaneShellScopeState {
  if (isRevokedSnapshot(snapshot)) {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'revoked',
      revoked: true,
    };
  }
  if (snapshot.runtime.status === 'disconnected' && snapshot.runtime.reason === 'signed-out') {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'signed-out',
      revoked: false,
    };
  }
  if (snapshot.runtime.status === 'disconnected' && snapshot.runtime.reason === 'manual-disconnect') {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'manual-disconnect',
      revoked: false,
    };
  }
  if (snapshot.identity.status === 'signed-out') {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'signed-out',
      revoked: false,
    };
  }
  if (isShellUnavailable(snapshot, carrier)) {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'session-changed',
      revoked: false,
    };
  }
  const scope = resolveShellScope(snapshot);
  const viewKey = resolveStableViewKey(null, snapshot, scope);
  if (scope !== null) {
    return {
      scope,
      viewKey,
      retained: false,
      reason: 'connected',
      revoked: false,
    };
  }
  if (snapshot.view && viewKey && carrier !== 'desktop') {
    return {
      scope: null,
      viewKey,
      retained: true,
      reason: 'transient-disconnect',
      revoked: false,
    };
  }
  return {
    scope: null,
    viewKey: null,
    retained: false,
    reason: null,
    revoked: false,
  };
}

export function reduceScopeChange(
  previous: VaneShellScopeState,
  detail: {
    readonly scope: NimiAppScope | null;
    readonly viewKey: string | null;
    readonly retained: boolean;
    readonly reason: NimiScopeChangeReason;
  },
  snapshot?: NimiAppSessionSnapshot | null,
  carrier?: VaneShellCarrier,
): VaneShellScopeState {
  if (detail.reason === 'revoked' || (snapshot && isRevokedSnapshot(snapshot))) {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'revoked',
      revoked: true,
    };
  }
  if (detail.reason === 'signed-out') {
    // Explicit signed-out clears any prior revocation latch so a later sign-in starts clean.
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'signed-out',
      revoked: false,
    };
  }
  if (detail.reason === 'manual-disconnect') {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'manual-disconnect',
      revoked: previous.revoked,
    };
  }
  if (detail.reason === 'connected') {
    const nextScope = detail.scope ?? (snapshot ? resolveShellScope(snapshot) : null);
    const nextViewKey = resolveStableViewKey(detail.viewKey, snapshot, nextScope);
    return {
      scope: nextScope,
      viewKey: nextViewKey,
      retained: false,
      reason: 'connected',
      revoked: false,
    };
  }
  if (
    detail.reason === 'transient-disconnect' &&
    detail.retained &&
    !previous.revoked &&
    !(snapshot && isShellUnavailable(snapshot, carrier))
  ) {
    const nextViewKey =
      resolveStableViewKey(detail.viewKey, snapshot, detail.scope) ?? previous.viewKey;
    return {
      scope: null,
      viewKey: nextViewKey,
      retained: Boolean(nextViewKey),
      reason: 'transient-disconnect',
      revoked: false,
    };
  }
  if (detail.reason === 'session-changed') {
    if (isMobileBackgroundSuspendSnapshot(previous, snapshot, carrier)) {
      return {
        scope: null,
        viewKey: previous.viewKey,
        retained: true,
        reason: 'session-changed',
        revoked: false,
      };
    }
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'session-changed',
      revoked: previous.revoked,
    };
  }
  return {
    scope: null,
    viewKey: null,
    retained: false,
    reason: detail.reason,
    revoked: previous.revoked,
  };
}

export function reduceStateChange(
  previous: VaneShellScopeState,
  snapshot: NimiAppSessionSnapshot,
  carrier?: VaneShellCarrier,
): VaneShellScopeState {
  // A revoked session takes precedence over connection and sign-out events.
  if (isRevokedSnapshot(snapshot)) {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'revoked',
      revoked: true,
    };
  }
  // 2. Explicit signed-out (including `nimi:state-change`-only after `manual-disconnect` or `revoked`)
  //    clears the revocation latch and discards all private state.
  if (snapshot.runtime.status === 'disconnected' && snapshot.runtime.reason === 'signed-out') {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'signed-out',
      revoked: false,
    };
  }
  // 3. Explicit manual-disconnect retires immediately.
  if (snapshot.runtime.status === 'disconnected' && snapshot.runtime.reason === 'manual-disconnect') {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'manual-disconnect',
      revoked: previous.revoked,
    };
  }
  const nextScope = resolveShellScope(snapshot);
  const nextViewKey = resolveStableViewKey(null, snapshot, nextScope);
  // 4. Active signed-in connection clears prior revocation lock and publishes unified viewKey.
  if (snapshot.identity.status === 'signed-in' && nextScope !== null) {
    return {
      scope: nextScope,
      viewKey: nextViewKey,
      retained: false,
      reason: 'connected',
      revoked: false,
    };
  }
  // 5. Preserve revocation latch until explicit signed-out or fresh signed-in connection.
  if (previous.revoked) {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'revoked',
      revoked: true,
    };
  }
  // 6. Signed-out without prior revocation retires cleanly.
  if (snapshot.identity.status === 'signed-out') {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'signed-out',
      revoked: false,
    };
  }
  // 7. A retained Web workspace can survive a connection error without an active scope.
  if (isShellUnavailable(snapshot, carrier)) {
    return {
      scope: null,
      viewKey: null,
      retained: false,
      reason: 'session-changed',
      revoked: false,
    };
  }
  // 8. Retained Web transient disconnect keeps the stable `view.viewKey`.
  if (
    snapshot.view &&
    nextViewKey &&
    carrier !== 'desktop' &&
    (previous.viewKey === null || previous.viewKey === nextViewKey)
  ) {
    return {
      scope: null,
      viewKey: nextViewKey,
      retained: true,
      reason: 'transient-disconnect',
      revoked: false,
    };
  }
  // 9. Mobile background suspend (`session-changed` with signed-in identity, no issue/reason/unavailable).
  if (isMobileBackgroundSuspendSnapshot(previous, snapshot, carrier)) {
    return {
      scope: null,
      viewKey: previous.viewKey,
      retained: true,
      reason: 'session-changed',
      revoked: false,
    };
  }
  return {
    scope: null,
    viewKey: null,
    retained: false,
    reason: previous.reason,
    revoked: false,
  };
}

function inferCarrier(
  explicit: VaneShellCarrier | undefined,
  shell: NimiShellElement | null,
): VaneShellCarrier | undefined {
  if (explicit) return explicit;
  const declared = shell?.bootstrap?.carrier;
  if (declared === 'mobile') return 'mobile';
  if (declared === 'native') return 'desktop';
  if (declared === 'hosted-web' || declared === 'managed-web') return 'web';
  return undefined;
}

const VaneNimiShellContext = createContext<VaneNimiShellContextValue | null>(null);

export function NimiShellProvider({
  carrier,
  children,
}: {
  readonly carrier?: VaneShellCarrier;
  readonly children: ReactNode;
}) {
  const carrierRef = useRef(carrier);
  carrierRef.current = carrier;

  const [shell, setShell] = useState<NimiShellElement | null>(() => {
    const existing = getNimiShell();
    return existing?.ready ? existing : null;
  });
  const [snapshot, setSnapshot] = useState<NimiAppSessionSnapshot>(() => {
    const existing = getNimiShell();
    return existing?.ready ? existing.snapshot : INITIAL_SNAPSHOT;
  });
  const [scopeState, setScopeState] = useState<VaneShellScopeState>(() => {
    const existing = getNimiShell();
    return initialScopeState(
      existing?.ready ? existing.snapshot : INITIAL_SNAPSHOT,
      inferCarrier(carrier, existing?.ready ? existing : null),
    );
  });
  const [slotVersion, setSlotVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let mountedShell: NimiShellElement | null = null;

    const activeCarrier = () => inferCarrier(carrierRef.current, mountedShell);

    const clearPrivateSettingsIfUnretained = (next: VaneShellScopeState) => {
      if (!next.retained && next.scope === null) {
        resetClientSettings();
      }
    };

    const onStateChange = (event: Event) => {
      const detail = (event as CustomEvent<{ readonly snapshot: NimiAppSessionSnapshot }>).detail;
      const nextSnapshot = detail?.snapshot ?? mountedShell?.snapshot;
      if (!nextSnapshot) return;
      setSnapshot(nextSnapshot);
      setScopeState((previous) => {
        const next = reduceStateChange(previous, nextSnapshot, activeCarrier());
        clearPrivateSettingsIfUnretained(next);
        return next;
      });
    };

    const onScopeChange = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          readonly scope: NimiAppScope | null;
          readonly viewKey: string | null;
          readonly retained: boolean;
          readonly reason: NimiScopeChangeReason;
        }>
      ).detail;
      const nextSnapshot = mountedShell?.snapshot ?? null;
      if (nextSnapshot) setSnapshot(nextSnapshot);
      if (detail) {
        setScopeState((previous) => {
          const next = reduceScopeChange(previous, detail, nextSnapshot, activeCarrier());
          clearPrivateSettingsIfUnretained(next);
          return next;
        });
      }
    };

    const onRevoked = () => {
      if (mountedShell) setSnapshot(mountedShell.snapshot);
      resetClientSettings();
      setScopeState({
        scope: null,
        viewKey: null,
        retained: false,
        reason: 'revoked',
        revoked: true,
      });
    };

    const onSlotChange = () => {
      setSlotVersion((value) => value + 1);
    };

    const bindShell = (el: NimiShellElement) => {
      if (controller.signal.aborted) return;
      mountedShell = el;
      setShell(el);
      setSnapshot(el.snapshot);
      setScopeState(initialScopeState(el.snapshot, inferCarrier(carrierRef.current, el)));
      el.addEventListener('nimi:state-change', onStateChange);
      el.addEventListener('nimi:scope-change', onScopeChange);
      el.addEventListener('nimi:revoked', onRevoked);
      el.addEventListener('nimi:slot-change', onSlotChange);
    };

    const existing = getNimiShell();
    if (existing?.ready) {
      bindShell(existing);
    } else {
      void waitForNimiShell({ signal: controller.signal, timeoutMs: 0 })
        .then(bindShell)
        .catch(() => undefined);
    }

    return () => {
      controller.abort();
      if (mountedShell) {
        mountedShell.removeEventListener('nimi:state-change', onStateChange);
        mountedShell.removeEventListener('nimi:scope-change', onScopeChange);
        mountedShell.removeEventListener('nimi:revoked', onRevoked);
        mountedShell.removeEventListener('nimi:slot-change', onSlotChange);
      }
    };
  }, []);

  const value = useMemo<VaneNimiShellContextValue>(
    () => ({
      shell,
      session: shell?.session ?? null,
      snapshot,
      ...scopeState,
      slotVersion,
    }),
    [shell, snapshot, scopeState, slotVersion],
  );

  return <VaneNimiShellContext.Provider value={value}>{children}</VaneNimiShellContext.Provider>;
}

export function useNimiShell(): VaneNimiShellContextValue {
  const value = useContext(VaneNimiShellContext);
  if (!value) {
    throw new Error('useNimiShell must be used inside <NimiShellProvider>');
  }
  return value;
}
