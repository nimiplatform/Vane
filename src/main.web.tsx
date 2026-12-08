import { mountRemoteVane } from './remote-app';

const dispose = mountRemoteVane(false);
if (import.meta.hot) import.meta.hot.dispose(dispose);
