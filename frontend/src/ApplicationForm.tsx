import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, isSafeSource, messageFor, statusLabels, statuses } from './api';
import type { Application, Company, Status } from './api';

export default function ApplicationForm({ companies, application, onSaved, onCancel, onBusyChange }: {
  companies: Company[]; application?: Application; onSaved: () => void; onCancel: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const [company, setCompany] = useState(application?.company_id ?? companies[0]?.id ?? '');
  const [position, setPosition] = useState(application?.position ?? '');
  const [source, setSource] = useState(application?.source_url ?? '');
  const [appliedOn, setAppliedOn] = useState(application?.application_date ?? '');
  const [followUp, setFollowUp] = useState(application?.follow_up_date ?? '');
  const [notes, setNotes] = useState(application?.notes ?? '');
  const [status, setStatus] = useState<Status>(application?.status ?? 'saved');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    const sourceUrl = source.trim();
    if (sourceUrl && !isSafeSource(sourceUrl)) { setError('Use an http:// or https:// source URL without embedded credentials.'); return; }
    if (appliedOn && followUp && followUp < appliedOn) { setError('Follow-up date cannot be before the application date.'); return; }
    setBusy(true); onBusyChange(true);
    try {
      await api.saveApplication({
        company_id: company, position: position.trim(), source_url: sourceUrl || null,
        application_date: appliedOn || null, follow_up_date: followUp || null, notes: notes.trim(), status,
      }, application?.id);
      onSaved();
    } catch (caught) { setError(messageFor(caught)); }
    finally { setBusy(false); onBusyChange(false); }
  }
  return <form onSubmit={submit} className="entry-form">
    <p className="muted">Keep a fictional opportunity and its next steps together.</p>
    <label>Position title<input autoFocus required maxLength={160} value={position} onChange={e => setPosition(e.target.value)} placeholder="e.g. Frontend Engineer" /></label>
    <div className="form-grid">
      <label>Company<select aria-label="Company" required value={company} onChange={e => setCompany(e.target.value)}>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Application status<select aria-label="Application status" value={status} onChange={e => setStatus(e.target.value as Status)}>{statuses.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</select></label>
    </div>
    <label>Source URL <span className="field-hint">Optional · http or https</span><input type="url" maxLength={2048} value={source} onChange={e => setSource(e.target.value)} placeholder="https://example.com/opportunity" aria-label="Source URL" /></label>
    <div className="form-grid">
      <label>Application date<input type="date" value={appliedOn} onChange={e => setAppliedOn(e.target.value)} /></label>
      <label>Follow-up date<input type="date" value={followUp} onChange={e => setFollowUp(e.target.value)} /></label>
    </div>
    <p className="field-hint">Dates are optional. A follow-up must be on or after the application date.</p>
    <label>Notes<textarea maxLength={4000} rows={4} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Fictional requirements, preparation notes, or questions…" /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="form-actions"><button className="secondary" type="button" onClick={onCancel} disabled={busy}>Cancel</button><button disabled={busy}>{busy ? 'Saving…' : application ? 'Save changes' : 'Save application'}</button></div>
  </form>;
}
