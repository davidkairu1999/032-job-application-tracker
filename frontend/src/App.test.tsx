import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { api } from './api';
import type { Application, Company, HistoryEvent, Summary } from './api';

vi.mock('./api', async original => {
  const actual = await original<typeof import('./api')>();
  return { ...actual, api: Object.fromEntries(Object.keys(actual.api).map(key => [key, vi.fn()])) };
});
const company: Company = { id: 'northstar', name: 'Northstar Studio', created_at: '2026-12-01T12:00:00Z' };
const application: Application = { id: '01', company_id: company.id, company_name: company.name, position: 'Frontend Engineer', source_url: 'https://example.com/role', application_date: '2026-12-01', follow_up_date: '2026-12-04', notes: '<b>Plain-text preparation</b>', status: 'applied', created_at: company.created_at, updated_at: company.created_at };
const history: HistoryEvent[] = [{ id: 1, from_status: null, to_status: 'applied', changed_at: company.created_at }];
const summary: Summary = { total_applications: 1, status_counts: { saved: 0, applied: 1, interview: 0, offer: 0, rejected: 0, withdrawn: 0 }, as_of: '2026-12-02', until: '2026-12-16', upcoming: [application] };
beforeEach(() => {
  vi.resetAllMocks(); vi.mocked(api.companies).mockResolvedValue([company]); vi.mocked(api.applications).mockResolvedValue([application]); vi.mocked(api.summary).mockResolvedValue(summary); vi.mocked(api.history).mockResolvedValue(history);
  vi.mocked(api.createCompany).mockResolvedValue(company); vi.mocked(api.saveApplication).mockResolvedValue(application); vi.mocked(api.deleteApplication).mockResolvedValue(undefined); vi.mocked(api.changeStatus).mockResolvedValue({ ...application, status: 'interview' });
});
async function loaded() { render(<App />); await screen.findByRole('button', { name: 'View details for Frontend Engineer at Northstar Studio' }); }
async function openDetail() { await userEvent.click(await screen.findByRole('button', { name: 'View details for Frontend Engineer at Northstar Studio' })); return within(screen.getByRole('dialog')); }

describe('Waypoint workspace', () => {
  it('renders server counts, follow-ups and an accessible pipeline table', async () => {
    await loaded(); expect(screen.getByRole('button', { name: 'Applied 1 applications' })).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Review follow-up for Frontend Engineer at Northstar Studio' })).toBeInTheDocument();
    await userEvent.click(screen.getByText('View pipeline data table')); expect(screen.getByRole('table', { name: 'Filtered application counts by status' })).toBeInTheDocument();
  });
  it('shares search/company/status filters and toggles the pipeline selection', async () => {
    await loaded(); const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Applied 1 applications' })); await waitFor(() => expect(api.applications).toHaveBeenLastCalledWith({ q: '', status: 'applied', company_id: '' }, expect.any(AbortSignal)));
    await user.click(await screen.findByRole('button', { name: 'Applied 1 applications' })); await waitFor(() => expect(screen.getByLabelText('Filter status')).toHaveValue(''));
    await user.selectOptions(screen.getByLabelText('Filter company'), 'northstar'); await user.type(screen.getByLabelText('Search applications'), 'notes');
    await waitFor(() => expect(api.summary).toHaveBeenLastCalledWith({ q: 'notes', status: '', company_id: 'northstar' }, '2026-12-02', 14, expect.any(AbortSignal)));
    await user.selectOptions(screen.getByLabelText('Filter status'), 'interview'); await user.click(screen.getByRole('button', { name: 'Clear filters' })); await waitFor(() => expect(screen.getByLabelText('Search applications')).toHaveValue(''));
  });
  it('updates the follow-up window using explicit dates and days', async () => {
    await loaded(); fireEvent.change(screen.getByLabelText('Follow-ups from'), { target: { value: '2026-12-05' } });
    await waitFor(() => expect(api.summary).toHaveBeenLastCalledWith(expect.any(Object), '2026-12-05', 14, expect.any(AbortSignal)));
    await userEvent.selectOptions(await screen.findByLabelText('Follow-up window (days)'), '7'); await waitFor(() => expect(api.summary).toHaveBeenLastCalledWith(expect.any(Object), '2026-12-05', 7, expect.any(AbortSignal)));
  });
  it('creates a company and retains a duplicate-name draft for correction', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Add company' })); const form = within(screen.getByRole('dialog'));
    await user.type(form.getByLabelText('Company name'), 'New Fictional Company'); vi.mocked(api.createCompany).mockRejectedValueOnce(new Error('Company already exists')); await user.click(form.getByRole('button', { name: 'Save company' })); expect(await form.findByRole('alert')).toHaveTextContent('already exists'); expect(form.getByLabelText('Company name')).toHaveValue('New Fictional Company');
    await user.click(form.getByRole('button', { name: 'Save company' })); expect(await screen.findByText('Company added.')).toBeInTheDocument(); expect(api.createCompany).toHaveBeenCalledWith('New Fictional Company');
  });
  it('creates a saved opportunity with optional dates and trimmed notes', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Add application' })); const form = within(screen.getByRole('dialog'));
    await user.type(form.getByLabelText('Position title'), '  Synthetic engineer  '); await user.type(form.getByLabelText('Notes'), ' Draft notes '); await user.click(form.getByRole('button', { name: 'Save application' }));
    await waitFor(() => expect(api.saveApplication).toHaveBeenCalledWith({ company_id: 'northstar', position: 'Synthetic engineer', source_url: null, application_date: null, follow_up_date: null, notes: 'Draft notes', status: 'saved' }, undefined)); expect(await screen.findByText('Application added.')).toBeInTheDocument();
  });
  it('rejects unsafe links and reversed dates without discarding draft values', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Add application' })); const form = within(screen.getByRole('dialog'));
    await user.type(form.getByLabelText('Position title'), 'Draft engineer'); await user.type(form.getByLabelText('Source URL'), 'javascript:alert(1)'); await user.click(form.getByRole('button', { name: 'Save application' })); expect(await form.findByRole('alert')).toHaveTextContent('without embedded credentials'); expect(api.saveApplication).not.toHaveBeenCalled();
    await user.clear(form.getByLabelText('Source URL')); await user.type(form.getByLabelText('Source URL'), 'https://example.com/job'); fireEvent.change(form.getByLabelText('Application date'), { target: { value: '2026-12-05' } }); fireEvent.change(form.getByLabelText('Follow-up date'), { target: { value: '2026-12-04' } }); await user.click(form.getByRole('button', { name: 'Save application' })); expect(await form.findByRole('alert')).toHaveTextContent('cannot be before');
    fireEvent.change(form.getByLabelText('Follow-up date'), { target: { value: '2026-12-06' } }); vi.mocked(api.saveApplication).mockRejectedValueOnce(new Error('Server unavailable')); await user.click(form.getByRole('button', { name: 'Save application' })); expect(await form.findByRole('alert')).toHaveTextContent('Server unavailable'); expect(form.getByLabelText('Position title')).toHaveValue('Draft engineer'); await user.click(form.getByRole('button', { name: 'Cancel' }));
  });
  it('renders notes as text, protects source links and refreshes authoritative status history', async () => {
    await loaded(); const dialog = await openDetail(); const user = userEvent.setup(); expect(dialog.getByText('<b>Plain-text preparation</b>')).toBeInTheDocument(); expect(dialog.getByRole('link', { name: /Open source listing/ })).toHaveAttribute('rel', 'noopener noreferrer'); expect(await dialog.findByText('Created as Applied')).toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText('New status'), 'interview'); vi.mocked(api.history).mockResolvedValue([...history, { id: 2, from_status: 'applied', to_status: 'interview', changed_at: company.created_at }]); await user.click(dialog.getByRole('button', { name: 'Update status' })); expect(await dialog.findByText('Applied to Interview')).toBeInTheDocument(); expect(dialog.getByRole('status')).toHaveTextContent('Status saved as Interview'); expect(api.changeStatus).toHaveBeenCalledWith('01', 'interview');
    await user.click(dialog.getByRole('button', { name: 'Update status' })); expect(await dialog.findByText('2 events')).toBeInTheDocument();
  });
  it('supports history retry and preserves a failed status selection', async () => {
    vi.mocked(api.history).mockRejectedValueOnce(new Error('History offline')); await loaded(); const dialog = await openDetail(); const user = userEvent.setup(); expect(await dialog.findByRole('alert')).toHaveTextContent('History offline'); await user.click(dialog.getByRole('button', { name: 'Retry history' })); expect(await dialog.findByText('Created as Applied')).toBeInTheDocument();
    vi.mocked(api.changeStatus).mockRejectedValueOnce(new Error('Status offline')); await user.selectOptions(dialog.getByLabelText('New status'), 'offer'); await user.click(dialog.getByRole('button', { name: 'Update status' })); expect(await dialog.findByRole('alert')).toHaveTextContent('Status offline'); expect(dialog.getByLabelText('New status')).toHaveValue('offer');
  });
  it('edits saved details then explicitly confirms deletion with retry', async () => {
    await loaded(); const user = userEvent.setup(); let dialog = await openDetail(); await user.click(dialog.getByRole('button', { name: 'Edit application' })); dialog = within(screen.getByRole('dialog')); expect(dialog.getByLabelText('Position title')).toHaveValue('Frontend Engineer'); await user.clear(dialog.getByLabelText('Position title')); await user.type(dialog.getByLabelText('Position title'), 'Updated engineer'); await user.selectOptions(dialog.getByLabelText('Application status'), 'offer'); await user.selectOptions(dialog.getByLabelText('Company', { exact: true }), 'northstar'); await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.saveApplication).toHaveBeenCalledWith(expect.objectContaining({ position: 'Updated engineer', status: 'offer' }), '01'));
    dialog = await openDetail(); await user.click(dialog.getByRole('button', { name: 'Delete application' })); expect(api.deleteApplication).not.toHaveBeenCalled(); await user.click(screen.getByRole('button', { name: 'Keep application' })); expect(screen.getByRole('heading', { name: 'Application details' })).toBeInTheDocument(); await user.click(screen.getByRole('button', { name: 'Delete application' })); vi.mocked(api.deleteApplication).mockRejectedValueOnce(new Error('Delete failed')); await user.click(screen.getByRole('button', { name: 'Confirm deletion' })); expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed'); await user.click(screen.getByRole('button', { name: 'Confirm deletion' })); expect(await screen.findByText('Application deleted.')).toBeInTheDocument();
  });
  it('recovers from initial network failure and displays real empty-state semantics', async () => {
    vi.mocked(api.companies).mockRejectedValueOnce(new Error('Offline')); vi.mocked(api.applications).mockResolvedValue([]); vi.mocked(api.summary).mockResolvedValue({ ...summary, total_applications: 0, status_counts: { saved: 0, applied: 0, interview: 0, offer: 0, rejected: 0, withdrawn: 0 }, upcoming: [] }); render(<App />); expect(await screen.findByRole('alert')).toHaveTextContent('Offline'); await userEvent.click(screen.getByRole('button', { name: 'Retry loading' })); expect(await screen.findByText('No applications match')).toBeInTheDocument(); expect(screen.getByText('No follow-ups in this window')).toBeInTheDocument();
  });
});
