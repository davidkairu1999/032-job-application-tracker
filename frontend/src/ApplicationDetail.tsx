import { useEffect, useState } from 'react';
import { api, messageFor, statusLabels, statuses } from './api';
import type { Application, HistoryEvent, Status } from './api';
import { dateLabel, timeLabel } from './format';

export default function ApplicationDetail({ application, onChanged, onEdit, onDelete, onBusyChange }: {
  application: Application; onChanged: (updated: Application) => void; onEdit: () => void; onDelete: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const [nextStatus, setNextStatus] = useState<Status>(application.status);
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setHistoryError('');
    api.history(application.id, controller.signal)
      .then(events => { if (!controller.signal.aborted) setHistory(events); })
      .catch(caught => { if (!controller.signal.aborted) setHistoryError(messageFor(caught)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [application.id, version]);
  async function saveStatus() {
    setBusy(true); onBusyChange(true); setStatusError(''); setNotice('');
    try {
      const updated = await api.changeStatus(application.id, nextStatus);
      setNotice(`Status saved as ${statusLabels[updated.status]}. History refreshed below.`);
      onChanged(updated); setVersion(v => v + 1);
    } catch (caught) { setStatusError(messageFor(caught)); }
    finally { setBusy(false); onBusyChange(false); }
  }
  return <div className="application-detail">
    <div className="detail-intro"><p className="eyebrow">{application.company_name}</p><h3>{application.position}</h3><span className={`status-tag ${application.status}`}>{statusLabels[application.status]}</span></div>
    <dl className="detail-dates"><div><dt>Applied on</dt><dd>{dateLabel(application.application_date)}</dd></div><div><dt>Follow-up</dt><dd>{dateLabel(application.follow_up_date)}</dd></div></dl>
    {application.source_url ? <a className="source-link" href={application.source_url} target="_blank" rel="noopener noreferrer">Open source listing <span className="sr-only">(opens a new tab)</span></a> : <p className="muted small">No source link recorded.</p>}
    <section className="detail-notes"><h3>Notes</h3><p>{application.notes || 'No notes yet.'}</p></section>
    <section className="status-update" aria-label="Update application status">
      <label>New status<select aria-label="New status" value={nextStatus} onChange={e => setNextStatus(e.target.value as Status)} disabled={busy}>{statuses.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</select></label>
      <button onClick={() => void saveStatus()} disabled={busy}>{busy ? 'Updating…' : 'Update status'}</button>
    </section>
    {statusError && <p role="alert" className="error">{statusError}</p>}
    <p role="status" className="detail-notice">{notice}</p>
    <section className="history" aria-labelledby="history-heading"><div className="section-heading"><h3 id="history-heading">Status history</h3><span className="count">{history.length} events</span></div>
      {loading && <p className="small muted">Loading history…</p>}
      {historyError && <div role="alert" className="error"><p>{historyError}</p><button className="secondary" onClick={() => setVersion(v => v + 1)}>Retry history</button></div>}
      {!loading && !historyError && <ol>{history.map(event => <li key={event.id}><span className={`history-marker ${event.to_status}`} /><div><strong>{event.from_status ? `${statusLabels[event.from_status]} to ${statusLabels[event.to_status]}` : `Created as ${statusLabels[event.to_status]}`}</strong><time dateTime={event.changed_at}>{timeLabel(event.changed_at)}</time></div></li>)}</ol>}
    </section>
    <div className="detail-actions"><button className="secondary" onClick={onEdit} disabled={busy}>Edit application</button><button className="danger-outline" onClick={onDelete} disabled={busy}>Delete application</button></div>
  </div>;
}
