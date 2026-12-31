import {
  newIdempotencyKey,
  parseJobId,
  parseNoteId,
  parseStrongETag,
  parseIdempotencyKey,
  type IdError
} from '@inho-team/iknow-front/ids';
import type { Result } from '@inho-team/iknow-front/browser';

type Note = { id: string; title: string };
type VersionedNote = Note & { etag: string };
type EditOutcome =
  | { kind: 'saved'; note: VersionedNote }
  | { kind: 'conflict'; draft: VersionedNote; latest: VersionedNote };

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`Workflow example received HTTP ${response.status}.`);
  return response.json();
}

function checked<T>(result: Result<T, IdError>): T {
  if (!result.ok) throw new TypeError('Invalid ' + result.error.field);
  return result.data;
}

async function readNote(response: Response): Promise<Note> {
  const body = await readJson(response);
  if (
    typeof body !== 'object' ||
    body === null ||
    !('id' in body) ||
    typeof body.id !== 'string' ||
    !('title' in body) ||
    typeof body.title !== 'string'
  ) {
    throw new TypeError('Invalid note response.');
  }
  return { id: checked(parseNoteId(body.id)), title: body.title };
}

async function readVersionedNote(response: Response, expectedId: string): Promise<VersionedNote> {
  const note = await readNote(response);
  if (note.id !== expectedId) throw new TypeError('Unexpected note ID.');
  return { ...note, etag: checked(parseStrongETag(response.headers.get('ETag'))) };
}

export function createSaveAttempt(draft: Pick<Note, 'title'>, request = fetch) {
  const idempotencyKey = newIdempotencyKey();
  const body = JSON.stringify({ title: draft.title });
  return async () =>
    readNote(
      await request('/api/v1/notes', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body
      })
    );
}

export async function updateNote(draft: VersionedNote, request = fetch): Promise<EditOutcome> {
  const submitted = { ...draft };
  const path = '/api/v1/notes/' + checked(parseNoteId(submitted.id));
  const response = await request(path, {
    method: 'PATCH',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'If-Match': checked(parseStrongETag(submitted.etag)) },
    body: JSON.stringify({ title: submitted.title })
  });

  if (response.status === 412) {
    const latest = await request(path, { method: 'GET', cache: 'no-store', redirect: 'error' });
    return { kind: 'conflict', draft: submitted, latest: await readVersionedNote(latest, submitted.id) };
  }
  return { kind: 'saved', note: await readVersionedNote(response, submitted.id) };
}

export function createLatestRequest<Input, Output>(
  load: (input: Input, signal: AbortSignal) => Promise<Output>,
  apply: (value: Output) => void,
  fail: (error: unknown) => void
) {
  let current: AbortController | undefined;

  return {
    async run(input: Input) {
      const previous = current;
      const controller = new AbortController();
      current = controller;
      previous?.abort();

      try {
        let value: Output;
        try {
          value = await load(input, controller.signal);
        } catch (error) {
          if (current === controller) fail(error);
          return;
        }
        if (current === controller) apply(value);
      } finally {
        if (current === controller) current = undefined;
      }
    },
    cancel() {
      const canceled = current;
      current = undefined;
      canceled?.abort();
    }
  };
}

type ReportOperation = {
  accountId: string;
  reportId: string;
  operationId: string;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
};
type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export async function readOrStartReport(
  { accountId, reportId, operationId, storage }: ReportOperation,
  request = fetch
): Promise<{ id: string; status: JobStatus; storageUnavailable?: true }> {
  const storageKey = 'example:report:' + JSON.stringify([accountId, reportId, operationId]);
  let storageUnavailable = false;
  let jobId: string | null = null;
  try {
    jobId = storage.getItem(storageKey);
  } catch {
    // Retrying the same operation key relies on server-side deduplication.
    storageUnavailable = true;
  }

  if (jobId === null) {
    // The caller persists the operation ID before the first POST.
    const started = await readJson(
      await request('/api/v1/report-jobs', {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': checked(parseIdempotencyKey(operationId)) },
        body: JSON.stringify({ reportId: checked(parseNoteId(reportId)) })
      })
    );
    if (typeof started !== 'object' || started === null || !('id' in started) || typeof started.id !== 'string') {
      throw new TypeError('Invalid report job response.');
    }
    jobId = checked(parseJobId(started.id));
    if (!storageUnavailable) {
      try {
        storage.setItem(storageKey, jobId);
      } catch {
        storageUnavailable = true;
      }
    }
  }

  const job = await readJson(
    await request('/api/v1/report-jobs/' + checked(parseJobId(jobId)), {
      method: 'GET',
      redirect: 'error',
      cache: 'no-store'
    })
  );
  if (
    typeof job !== 'object' ||
    job === null ||
    !('id' in job) ||
    job.id !== jobId ||
    !('status' in job) ||
    (job.status !== 'queued' && job.status !== 'running' && job.status !== 'succeeded' && job.status !== 'failed')
  ) {
    throw new TypeError('Invalid report status response.');
  }
  return storageUnavailable
    ? { id: jobId, status: job.status, storageUnavailable: true }
    : { id: jobId, status: job.status };
}
