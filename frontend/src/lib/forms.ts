import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1),
  organization_slug: z
    .string()
    .max(120)
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : undefined)),
});

export const registerSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(12).max(128),
  full_name: z.string().trim().min(1).max(200),
  organization_name: z.string().trim().min(1).max(200),
  organization_slug: z
    .string()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens'),
});

export const incidentCreateSchema = z.object({
  title: z.string().trim().min(4).max(255),
  description: z.string(),
  severity: z.enum(['SEV1', 'SEV2', 'SEV3', 'SEV4']),
  priority: z.coerce.number().int().min(1).max(5),
  service_name: z.string().trim().min(1),
});

export const incidentEditSchema = z.object({
  title: z.string().trim().min(4).max(255),
  description: z.string(),
  severity: z.enum(['SEV1', 'SEV2', 'SEV3', 'SEV4']),
  priority: z.coerce.number().int().min(1).max(5),
});

export const assignmentSchema = z.object({
  assigned_team: z.string().max(120),
  assigned_to: z.string().max(255),
});

export const organizationIdSchema = z.object({
  organization_id: z.string().uuid(),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type LoginFormInput = z.input<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type IncidentCreateFormValues = z.infer<typeof incidentCreateSchema>;
export type IncidentCreateFormInput = z.input<typeof incidentCreateSchema>;
export type IncidentEditFormValues = z.infer<typeof incidentEditSchema>;
export type IncidentEditFormInput = z.input<typeof incidentEditSchema>;
export type AssignmentFormValues = z.infer<typeof assignmentSchema>;
