import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRemoteVane} from './remote-client.ts';

test('repeated progress snapshots notify completion once and never restart research',async()=>{
  const controller=new AbortController();const calls=[];let reads=0;
  const client=await createRemoteVane({signal:controller.signal,viewKey:'test',client:{integration:{
    listCatalog:async()=>[{integrationId:'vane.research.v1',available:true,permittedOperations:['chats.list'],targetRef:'workspace'}],
    invoke:async input=>{calls.push(input.operation);const updates=[{type:'researchComplete',reason:'budget'},...(++reads>=3?[{type:'messageEnd'}]:[])];return {status:'completed',resultJson:JSON.stringify({ok:true,value:input.operation==='research.read'?{updates}:{}})};}
  }}});
  const received=[];let finished;const done=new Promise(resolve=>{finished=resolve;});
  const stop=await client.research.start({runId:'run',chatId:'chat',messageId:'message',query:'test',sources:[],fileIds:[],mode:'speed',rewrite:false},update=>{received.push(update);if(update.type==='messageEnd')finished();});
  await done;stop();controller.abort();
  assert.equal(calls.filter(name=>name==='research.start').length,1);
  assert.equal(received.filter(update=>update.type==='researchComplete').length,1);
  assert.equal(received.at(-1).type,'messageEnd');
});
test('an unconfirmed write is surfaced without a second invocation',async()=>{
  let writes=0;
  const client=await createRemoteVane({signal:new AbortController().signal,viewKey:'test',client:{integration:{
    listCatalog:async()=>[{integrationId:'vane.research.v1',available:true,permittedOperations:['chats.list'],targetRef:'workspace'}],
    invoke:async()=>{writes++;throw new Error('Connection lost after submission');}
  }}});
  await assert.rejects(client.research.start({runId:'run'},()=>{}),/Connection lost/);
  assert.equal(writes,1);
});

test('remote research and indexing preserve the structured embedding failure', async () => {
  const issue = { reasonCode: 'ai-model-not-found', slotId: 'embed' };
  const client = await createRemoteVane({ signal: new AbortController().signal, viewKey: 'test', client: { integration: {
    listCatalog: async () => [{ integrationId: 'vane.research.v1', available: true, permittedOperations: ['chats.list'], targetRef: 'workspace' }],
    invoke: async ({operation, inputJson}) => {
      const value = operation === 'research.read'
        ? { updates: [{ type: 'error', status: 'error', data: 'Unavailable', issue }] }
        : JSON.parse(inputJson).action === 'read'
          ? { state: 'failed', error: 'Unavailable', issue } : { id: 'test' };
      return { status: 'completed', resultJson: JSON.stringify({ ok: true, value }) };
    },
  } } });
  const updates = [];
  const stop = await client.research.subscribe('run', update => updates.push(update));
  stop();
  assert.deepEqual(updates[0].issue, issue);
  await assert.rejects(client.upload([new File(['hi'], 'note.txt', {type:'text/plain'})]), { issue });
});

test('switching library/account aborts in-flight queries and observers immediately', async () => {
  const scopeController = new AbortController();
  const lifecycleController = new AbortController();
  const deferred = Promise.withResolvers();
  let observedAfterStop = 0;
  const client = await createRemoteVane(
    {
      signal: scopeController.signal,
      viewKey: 'view-a',
      client: {
        integration: {
          listCatalog: async () => [
            {
              integrationId: 'vane.research.v1',
              available: true,
              permittedOperations: ['chats.list', 'chats.get', 'research.read'],
              targetRef: 'workspace-a',
            },
          ],
          invoke: async ({ operation }) => {
            if (operation === 'chats.list') return deferred.promise;
            if (operation === 'research.read') {
              return {
                status: 'completed',
                resultJson: JSON.stringify({
                  ok: true,
                  value: { updates: [{ type: 'block', block: { id: 'b1', type: 'text', data: 'partial' } }] },
                }),
              };
            }
            return { status: 'completed', resultJson: JSON.stringify({ ok: true, value: {} }) };
          },
        },
      },
    },
    lifecycleController.signal,
  );
  const stop = await client.research.subscribe('run-1', () => {
    observedAfterStop++;
  });
  assert.equal(observedAfterStop, 1);
  stop();
  const inflightList = client.chats.list();
  lifecycleController.abort(new Error('Switched viewKey'));
  await assert.rejects(inflightList, /Switched viewKey/);
  deferred.resolve({ status: 'completed', resultJson: JSON.stringify({ ok: true, value: [{ id: 'stale' }] }) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(observedAfterStop, 1);
});
