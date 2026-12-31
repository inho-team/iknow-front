import { z } from 'zod';
import { NoteIdSchema, JobIdSchema, MemberNameSchema as username, OrganizationIdSchema } from './ids.js';

const nonBlank = (limit: number) => z.string().max(limit).regex(/\S/);
const title = nonBlank(255);
const teamName = nonBlank(100);
const role = z.enum(['editor', 'viewer']);

export const CredentialsSchema = z.strictObject({ username, password: nonBlank(256).min(12) });
export const NoteInputSchema = z.strictObject({ title });
export const ReportInputSchema = z.strictObject({ reportId: NoteIdSchema });
export const TeamInputSchema = z.strictObject({ name: teamName });
export const MemberInputSchema = z.strictObject({ role });

export const SessionResponseSchema = z.object({
  token: z.string().regex(/^[a-zA-Z0-9_-]{43}$/),
  expiresIn: z.int().positive()
});
export const ProblemSchema = z.object({
  type: z.string().optional(),
  title: z.string().optional(),
  status: z.int().min(400).max(599).optional(),
  detail: z.string().optional(),
  requestId: z.string().optional(),
  code: z.string().regex(/^[A-Z0-9_]{1,80}$/),
  errors: z
    .array(
      z.object({
        field: z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/),
        code: z.string().regex(/^[a-zA-Z0-9_.-]{1,80}$/),
        message: z.string().optional()
      })
    )
    .optional()
});
export const OrganizationSchema = z.object({
  id: OrganizationIdSchema,
  name: teamName,
  role: z.enum(['admin', ...role.options])
});
export const OrganizationsSchema = z.array(OrganizationSchema);
export const OrganizationCreatedSchema = OrganizationSchema.pick({ id: true });
export const IdSchema = z.object({ id: JobIdSchema });
export const NoteSchema = z.object({ id: NoteIdSchema, title });
export const JobSchema = z.object({ id: JobIdSchema, status: z.enum(['queued', 'succeeded', 'failed']) });
export const ReportSchema = z.object({
  noteId: NoteIdSchema,
  title,
  revision: z.int().positive(),
  generatedAt: z.iso.datetime({ offset: true })
});
export const HealthSchema = z.object({ online: z.boolean() });
export const UpstreamHealthSchema = z.object({ status: z.literal('ok') });

export type Organization = z.infer<typeof OrganizationSchema>;
export type Health = z.infer<typeof HealthSchema>;
// Compare wire types before the parsers attach ID brands.
const PublicProblemSchema = ProblemSchema.pick({ type: true, title: true, status: true, code: true })
  .required({ status: true })
  .extend({
    errors: z.array(ProblemSchema.shape.errors.unwrap().element.omit({ message: true }))
  });
const SpringProblemSchema = ProblemSchema.required({ status: true, title: true }).extend({
  instance: z.string().optional()
});
const UnavailableSchema = z.object({ status: z.literal('unavailable') });

export type PublicProblem = z.input<typeof PublicProblemSchema>;
export type WorkflowContracts = {
  Credentials: z.input<typeof CredentialsSchema>;
  Note: z.input<typeof NoteSchema>;
  Id: z.input<typeof IdSchema>;
  NoteInput: z.input<typeof NoteInputSchema>;
  ReportInput: z.input<typeof ReportInputSchema>;
  Job: z.input<typeof JobSchema>;
  Report: z.input<typeof ReportSchema>;
  Organization: z.input<typeof OrganizationSchema>;
  TeamInput: z.input<typeof TeamInputSchema>;
  Membership: z.input<typeof MemberInputSchema>;
};

export type SpringContracts = Omit<WorkflowContracts, 'Membership'> & {
  MemberInput: z.input<typeof MemberInputSchema>;
  SessionResponse: z.input<typeof SessionResponseSchema>;
  Health: z.input<typeof UpstreamHealthSchema>;
  Unavailable: z.input<typeof UnavailableSchema>;
  Problem: z.input<typeof SpringProblemSchema>;
};
