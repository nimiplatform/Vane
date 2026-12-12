import type { ModelIssue, UploadResult } from './contracts';

export class ModelFailure extends Error {
  constructor(message: string, readonly issue: ModelIssue) {
    super(message);
  }
}

// Embedding and text failures can have the same Runtime reason code.
export function modelIssue(error: unknown, slotId: ModelIssue['slotId']): ModelIssue | undefined {
  if (error instanceof ModelFailure) return error.issue;
  const code = (error as { reasonCode?: unknown } | null)?.reasonCode;
  if (typeof code !== 'string') return;
  return { slotId, reasonCode: code };
}

export function modelAction(issue?: ModelIssue) {
  if (!issue) return;
  switch (issue.reasonCode) {
    case 'ai-text-behavior-unsupported':
      return { slotId: 'main' as const, label: 'Choose a compatible research model' };
    case 'ai-config-invalid':
    case 'ai-model-not-found':
    case 'ai-model-not-ready':
      return issue.slotId === 'embed'
        ? { slotId: 'embed' as const, label: 'Choose an embedding model' }
        : { slotId: 'main' as const, label: 'Choose a research model' };
  }
}

export function uploadedFiles(result: UploadResult) {
  if (Array.isArray(result)) return result;
  throw new ModelFailure(result.error, result.issue);
}
