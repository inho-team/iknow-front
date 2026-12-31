import { z } from 'zod';
import { err, ok, type Result } from './result.js';

const resource = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
export const memberPattern = String.raw`[a-z0-9_\-]{3,64}`;
export const MemberNameSchema = z.string().regex(new RegExp('^' + memberPattern + '$'));
export const OrganizationIdSchema = z.uuid().brand<'OrganizationId'>();
export const NoteIdSchema = resource.brand<'NoteId'>();
export const JobIdSchema = resource.brand<'JobId'>();
export const RevisionETagSchema = z
  .string()
  .regex(/^"[^"\r\n]*"$/)
  .brand<'RevisionETag'>();
export const IdempotencyKeySchema = resource.brand<'IdempotencyKey'>();

export type OrganizationId = z.infer<typeof OrganizationIdSchema>;
export type NoteId = z.infer<typeof NoteIdSchema>;
export type JobId = z.infer<typeof JobIdSchema>;
export type RevisionETag = z.infer<typeof RevisionETagSchema>;
export type IdempotencyKey = z.infer<typeof IdempotencyKeySchema>;

export type IdError = { code: 'INVALID_ID'; field: string };

function parser<S extends z.ZodType>(schema: S, field: string) {
  return (value: unknown): Result<z.output<S>, IdError> => {
    const result = schema.safeParse(value);
    return result.success ? ok(result.data) : err({ code: 'INVALID_ID', field });
  };
}

export const parseOrganizationId = parser(OrganizationIdSchema, 'organizationId');
export const parseNoteId = parser(NoteIdSchema, 'noteId');
export const parseJobId = parser(JobIdSchema, 'jobId');
export const parseStrongETag = parser(RevisionETagSchema, 'etag');
export const parseIdempotencyKey = parser(IdempotencyKeySchema, 'idempotencyKey');
export const newIdempotencyKey = () => IdempotencyKeySchema.parse(crypto.randomUUID());
