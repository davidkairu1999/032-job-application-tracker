import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, filterParams, isSafeSource, messageFor } from './api';
import type { Application, ApplicationInput } from './api';

const app: Application = { id: 'a1', company_id: 'c1', company_name: 'Fictional Company', position: 'Engineer', source_url: 'https://example.com/role', application_date: '2026-12-01', follow_up_date: null, notes: '', status: 'saved', created_at: '2026-12-01T12:00:00Z', updated_at: '2026-12-01T12:00:00Z' };
const input: ApplicationInput = { company_id: 'c1', position: 'Engineer', source_url: null, application_date: null, follow_up_date: null, notes: '', status: 'saved' };
const counts = { saved: 1, applied: 0, interview: 0, offer: 0, rejected: 0, withdrawn: 0 };
const fetcher = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
beforeEach(() => { fetcher.mockReset(); vi.stubGlobal('fetch', fetcher); });
afterEach(() => vi.unstubAllGlobals());

describe('safe source URLs', () => {
  it.each(['https://example.com/role?q=one', 'http://example.com:8080/role', 'https://xn--bcher-kva.example/'])('accepts a safe source %s', source => expect(isSafeSource(source)).toBe(true));
  it.each(['javascript:alert(1)', 'data:text/html,hello', 'https://name:password@example.com', 'https://example.com:0/', 'https://example.com/a b', 'https:\\example.com', 'not a url', 'https://example.com/' + 'a'.repeat(2048)])('rejects unsafe or malformed sources', source => expect(isSafeSource(source)).toBe(false));
});

describe('runtime-validated API boundary', () => {
  it('shares encoded filters and threads cancellation through list and summary', async () => {
    const filters = { q: 'role & notes', status: 'saved' as const, company_id: 'c1' };
    fetcher.mockResolvedValueOnce(json([app])).mockResolvedValueOnce(json({ total_applications: 1, status_counts: counts, as_of: '2026-12-02', until: '2026-12-16', upcoming: [] }));
    const signal = new AbortController().signal;
    await api.applications(filters, signal); await api.summary(filters, '2026-12-02', 14, signal);
    expect(fetcher.mock.calls[0][0]).toBe('/api/applications?q=role+%26+notes&status=saved&company_id=c1');
    expect(fetcher.mock.calls[1][0]).toBe('/api/summary?q=role+%26+notes&status=saved&company_id=c1&as_of=2026-12-02&days=14');
    expect(fetcher.mock.calls[0][1]?.signal).toBe(signal); expect(filterParams({ q: '', status: '', company_id: '' }).size).toBe(0);
  });
  it('uses POST, PUT, PATCH, DELETE with mandatory mutation headers', async () => {
    fetcher.mockResolvedValueOnce(json(app)).mockResolvedValueOnce(json(app)).mockResolvedValueOnce(json({ ...app, status: 'applied' })).mockResolvedValueOnce(new Response(null, { status: 204 }));
    await api.saveApplication(input); await api.saveApplication(input, 'a/1'); await api.changeStatus('a/1', 'applied'); await api.deleteApplication('a/1');
    expect(fetcher.mock.calls.map(call => call[1]?.method)).toEqual(['POST', 'PUT', 'PATCH', 'DELETE']);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ body: JSON.stringify(input), headers: { 'X-Requested-With': 'Project100' } });
    expect(fetcher.mock.calls[2][0]).toBe('/api/applications/a%2F1/status'); expect(fetcher.mock.calls[2][1]?.body).toBe('{"status":"applied"}');
  });
  it('validates companies and immutable history events', async () => {
    const company = { id: 'c1', name: 'Fictional Company', created_at: app.created_at };
    const history = [{ id: 1, from_status: null, to_status: 'saved', changed_at: app.created_at }];
    fetcher.mockResolvedValueOnce(json([company])).mockResolvedValueOnce(json(company)).mockResolvedValueOnce(json(history));
    expect(await api.companies()).toEqual([company]); expect(await api.createCompany(company.name)).toEqual(company); expect(await api.history('a1')).toEqual(history);
    expect(fetcher.mock.calls[1][1]?.body).toBe('{"name":"Fictional Company"}');
  });
  it.each([{ ...app, status: 'unknown' }, { ...app, source_url: 'javascript:alert(1)' }, { ...app, application_date: '2026-02-30' }, { ...app, updated_at: 'yesterday' }])('rejects malformed application responses', async malformed => {
    fetcher.mockResolvedValue(json([malformed])); await expect(api.applications({ q: '', status: '', company_id: '' })).rejects.toThrow('unexpected data');
  });
  it('rejects malformed count types and translates errors safely', async () => {
    fetcher.mockResolvedValueOnce(json({ total_applications: true, status_counts: counts, as_of: '2026-12-02', until: '2026-12-16', upcoming: [] })).mockResolvedValueOnce(json({ detail: 'Company already exists' }, 409)).mockResolvedValueOnce(json({ detail: [{ loc: ['source_url'] }] }, 422)).mockResolvedValueOnce(new Response('unavailable', { status: 503 }));
    await expect(api.summary({ q: '', status: '', company_id: '' }, '2026-12-02', 14)).rejects.toThrow('unexpected data');
    await expect(api.createCompany('Duplicate')).rejects.toThrow('Company already exists'); await expect(api.companies()).rejects.toThrow('Check the values'); await expect(api.companies()).rejects.toThrow('(503)');
    expect(messageFor(new Error('Offline'))).toBe('Offline'); expect(messageFor(undefined)).toContain('Unable to reach');
  });
});
