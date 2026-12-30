import { currentRequests, isDocumentComplete, type DocumentRequest } from './management';

export type WorkspaceSummary = {
  expected: number; completed: number; action: number; review: number; unavailable: number; ready: boolean;
};

const ACTION = new Set(['pending_signature', 'pending_response', 'pending_upload', 'rejected']);

/** A missing assignment, failed read or unrecognised state is not evidence that a worker is compliant. */
export function summarizeWorkspace(requests: DocumentRequest[], requiresCertificate: boolean): WorkspaceSummary {
  const expected = requiresCertificate ? 4 : 3;
  const current = currentRequests(requests, requiresCertificate);
  let completed = 0, action = 0, review = 0;
  for (const r of current) {
    if (isDocumentComplete(r)) completed++;
    else if (ACTION.has(r.status)) action++;
    else if (r.status === 'pending_review') review++;
  }
  const unavailable = expected - completed - action - review;
  return { expected, completed, action, review, unavailable, ready: completed === expected };
}
