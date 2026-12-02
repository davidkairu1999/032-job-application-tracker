import { z } from 'zod';

export const statuses = ['saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn'] as const;
export type Status = (typeof statuses)[number];
export const statusLabels: Record<Status, string> = {
  saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn',
};
export function isSafeSource(value: string): boolean {
  try {
    if (value.length > 2048 || /[\s\\]/.test(value)) return false;
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && url.port !== '0' && url.href.length <= 2048;
  } catch { return false; }
}
const date = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });
const status = z.enum(statuses);
const safeUrl = z.string().max(2048).refine(isSafeSource);
export const companySchema = z.object({ id: z.string().min(1), name: z.string().min(1), created_at: timestamp });
export const applicationSchema = z.object({
  id: z.string().min(1), company_id: z.string().min(1), company_name: z.string().min(1),
  position: z.string().min(1), source_url: safeUrl.nullable(), application_date: date.nullable(),
  follow_up_date: date.nullable(), notes: z.string(), status, created_at: timestamp, updated_at: timestamp,
});
export const historySchema = z.object({
  id: z.number().int().positive(), from_status: status.nullable(), to_status: status, changed_at: timestamp,
});
const count = z.number().int().safe().nonnegative();
export const summarySchema = z.object({
  total_applications: count,
  status_counts: z.object({ saved: count, applied: count, interview: count, offer: count, rejected: count, withdrawn: count }),
  as_of: date, until: date, upcoming: z.array(applicationSchema),
});
export type Company = z.infer<typeof companySchema>;
export type Application = z.infer<typeof applicationSchema>;
export type HistoryEvent = z.infer<typeof historySchema>;
export type Summary = z.infer<typeof summarySchema>;
export type ApplicationInput = Omit<Application, 'id' | 'company_name' | 'created_at' | 'updated_at'>;
export type Filters = { q: string; status: Status | ''; company_id: string };

function errorDetail(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('detail' in value)) return;
  if (typeof value.detail === 'string') return value.detail;
  if (Array.isArray(value.detail)) return 'Check the values and try again. Dates and source links must be valid.';
}

async function request<T>(path: string, schema: z.ZodType<T>, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Project100', ...options.headers },
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new Error(errorDetail(body) ?? `The server could not complete this request (${response.status}). Please retry.`);
  }
  const data: unknown = response.status === 204 ? undefined : await response.json();
  const result = schema.safeParse(data);
  if (!result.success) throw new Error('The server returned unexpected data. Please retry.');
  return result.data;
}

export function filterParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return params;
}
export const api = {
  companies: (signal?: AbortSignal) => request('/companies', z.array(companySchema), { signal }),
  createCompany: (name: string) => request('/companies', companySchema, { method: 'POST', body: JSON.stringify({ name }) }),
  applications: (filters: Filters, signal?: AbortSignal) => request(`/applications?${filterParams(filters)}`, z.array(applicationSchema), { signal }),
  summary: (filters: Filters, asOf: string, days: number, signal?: AbortSignal) => {
    const params = filterParams(filters); params.set('as_of', asOf); params.set('days', String(days));
    return request(`/summary?${params}`, summarySchema, { signal });
  },
  saveApplication: (input: ApplicationInput, id?: string) => request(`/applications${id ? `/${encodeURIComponent(id)}` : ''}`, applicationSchema, { method: id ? 'PUT' : 'POST', body: JSON.stringify(input) }),
  deleteApplication: (id: string) => request(`/applications/${encodeURIComponent(id)}`, z.undefined(), { method: 'DELETE' }),
  changeStatus: (id: string, next: Status) => request(`/applications/${encodeURIComponent(id)}/status`, applicationSchema, { method: 'PATCH', body: JSON.stringify({ status: next }) }),
  history: (id: string, signal?: AbortSignal) => request(`/applications/${encodeURIComponent(id)}/history`, z.array(historySchema), { signal }),
};
export function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Unable to reach the server. Please try again.';
}
