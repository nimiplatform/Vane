import assert from 'node:assert/strict';
import test from 'node:test';
import UploadManager from './manager.ts';
import UploadStore from './store.ts';
import uploadsSearchAction from '../agents/search/researcher/actions/uploadsSearch.ts';
import { searchSearxng } from '../searxng.ts';
import { testSearchService } from '../../nimi/search-service.ts';
import { inVaneContext } from '../../nimi/context.ts';
import SessionManager from '../session.ts';

function createPdf(pages) {
  const objects = [];
  const pageIds = [];
  const contentIds = [];
  for (let i = 0; i < pages.length; i++) {
    pageIds.push(3 + i * 2);
    contentIds.push(4 + i * 2);
  }
  const fontId = 3 + pages.length * 2;
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  );
  for (let i = 0; i < pages.length; i++) {
    const stream = `BT /F1 18 Tf 50 700 Td (${pages[i]}) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentIds[i]} 0 R >>`,
    );
    objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
  }
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [idx, obj] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${idx + 1} 0 obj\n${obj}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n `)
    .join('\n')}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf));
}

test('multi-page PDF indexing and document querying preserve exact page numbers for citations', async () => {
  const assets = new Map();
  const scope = {
    signal: new AbortController().signal,
    services: {
      storage: {
        assets: {
          async write({ relativePath, body }) {
            assets.set(relativePath, Buffer.from(body));
          },
          async read({ relativePath }) {
            const bytes = assets.get(relativePath);
            if (!bytes) {
              throw Object.assign(new Error('not found'), { reasonCode: 'not-found' });
            }
            return {
              body: (async function* () {
                yield bytes;
              })(),
            };
          },
        },
      },
    },
  };
  const embeddingModel = {
    spaceId: 'embed-space-1',
    async embedText(texts) {
      return texts.map((text) =>
        text.toLowerCase().includes('copper kite') ? [1, 0] : [0, 1],
      );
    },
  };

  const pdfBytes = createPdf([
    'Juniper reading room opens at 16:15 on Tuesdays.',
    'The copper kite signal hangs above the eastern gate.',
  ]);

  await inVaneContext(scope, async () => {
    const manager = new UploadManager({ embeddingModel });
    const uploaded = await manager.processFiles([
      { fileName: 'juniper-field-note.pdf', mimeType: 'application/pdf', bytes: pdfBytes },
    ]);
    assert.equal(uploaded.length, 1);
    const fileId = uploaded[0].fileId;

    // Verify original PDF source bytes were persisted intact (not detached by pdf-parse)
    const savedSource = assets.get(`uploads/${fileId}/source.pdf`);
    assert.equal(savedSource.length, pdfBytes.length);

    // Query and verify exact page URLs and metadata
    const store = new UploadStore({ embeddingModel, fileIds: [fileId] });
    const hits = await store.query(['copper kite signal'], 5);
    assert.equal(hits.length, 2);
    assert.equal(hits[0].metadata.pageNumber, 2);
    assert.equal(hits[0].metadata.url, `file_id://${fileId}#page=2`);
    assert.equal(hits[0].metadata.title, 'juniper-field-note.pdf (p. 2)');
    assert.ok(hits[0].content.includes('copper kite'));
    assert.equal(hits[1].metadata.pageNumber, 1);
    assert.equal(hits[1].metadata.url, `file_id://${fileId}#page=1`);

    // Verify uploadsSearchAction keeps distinct pages as separate citable sources
    const session = SessionManager.createSession('pdf-pages-test', scope.signal);
    try {
      session.emitBlock({ id: 'res-1', type: 'research', data: { subSteps: [] } });
      const actionResult = await uploadsSearchAction.execute(
        { queries: ['copper kite signal'] },
        {
          session,
          researchBlockId: 'res-1',
          embedding: embeddingModel,
          fileIds: [fileId],
        },
      );
      assert.equal(actionResult.results.length, 2);
      assert.deepEqual(
        actionResult.results.map((r) => r.metadata.url),
        [`file_id://${fileId}#page=2`, `file_id://${fileId}#page=1`],
      );
    } finally {
      SessionManager.clear();
    }
  });
});

test('searchSearxng fails honestly on HTTP error, non-JSON error page, or unresponsive engines without fabricating results', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const makeScope = (searxngURL) => ({
    signal: new AbortController().signal,
    services: {
      storage: {
        async readJson() {
          return {
            value: {
              searxngURL,
              systemInstructions: '',
              autoMediaSearch: false,
              showWeatherWidget: false,
              showNewsWidget: false,
              measurementUnit: 'metric',
            },
          };
        },
      },
    },
  });

  // 1. Unconfigured search service
  await inVaneContext(makeScope(''), async () => {
    await assert.rejects(
      searchSearxng('test query'),
      /configure a SearxNG search service/,
    );
  });

  // 2. HTTP 503 with empty statusText
  globalThis.fetch = async () => new Response('Unavailable', { status: 503, statusText: '' });
  await inVaneContext(makeScope('http://127.0.0.1:8080'), async () => {
    await assert.rejects(searchSearxng('test query'), /SearXNG error \(503\)/);
  });

  // 3. HTTP 200 returning HTML proxy page instead of JSON
  globalThis.fetch = async () =>
    new Response('<html><body>Bad Gateway</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  await inVaneContext(makeScope('http://127.0.0.1:8080'), async () => {
    await assert.rejects(
      searchSearxng('test query'),
      /did not return SearxNG JSON results/,
    );
  });

  // 4. Empty results with unresponsive engines
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ results: [], unresponsive_engines: [['google', 'timeout']] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  await inVaneContext(makeScope('http://127.0.0.1:8080'), async () => {
    await assert.rejects(searchSearxng('test query'), /reported engine failures/);
  });

  // 5. Network failure (ECONNREFUSED)
  globalThis.fetch = async () => {
    throw new TypeError('fetch failed');
  };
  await inVaneContext(makeScope('http://127.0.0.1:8080'), async () => {
    await assert.rejects(searchSearxng('test query'), /fetch failed/);
  });

  // 6. testSearchService fails honestly on HTML proxy page and unresponsive engines
  globalThis.fetch = async () =>
    new Response('<html><body>Bad Gateway</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  await inVaneContext(makeScope('http://127.0.0.1:8080'), async () => {
    await assert.rejects(
      testSearchService('http://127.0.0.1:8080'),
      /did not return SearxNG JSON search results/,
    );
  });

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ results: [], unresponsive_engines: [['duckduckgo', 'timeout']] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  await inVaneContext(makeScope('http://127.0.0.1:8080'), async () => {
    await assert.rejects(
      testSearchService('http://127.0.0.1:8080'),
      /reported engine failures/,
    );
  });
});
