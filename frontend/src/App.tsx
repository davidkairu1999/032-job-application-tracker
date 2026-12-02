import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, messageFor, statusLabels, statuses } from './api';
import type { Application, Company, Filters, Status, Summary } from './api';
import { dateLabel, initials } from './format';
import Dialog from './Dialog';
import ApplicationForm from './ApplicationForm';
import ApplicationDetail from './ApplicationDetail';

type Workspace = { companies: Company[]; applications: Application[]; summary: Summary };
const emptyFilters: Filters = { q: '', status: '', company_id: '' };

function Icon({ type }: { type: 'overview' | 'applications' | 'calendar' | 'plus' | 'search' | 'building' }) {
  const paths = {
    overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    applications: 'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4',
    calendar: 'M3 5h18v16H3z M3 10h18 M7 3v4 M17 3v4 M7 14h3 M14 14h3',
    plus: 'M12 5v14 M5 12h14', search: 'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5',
    building: 'M4 21V3h16v18 M1 21h22 M8 7h2 M14 7h2 M8 11h2 M14 11h2 M10 21v-6h4v6',
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[type]} /></svg>;
}

function CompanyForm({ onSaved, onCancel, onBusyChange }: { onSaved: () => void; onCancel: () => void; onBusyChange: (busy: boolean) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true); onBusyChange(true);
    try { await api.createCompany(name.trim()); onSaved(); }
    catch (caught) { setError(messageFor(caught)); }
    finally { setBusy(false); onBusyChange(false); }
  }
  return <form className="entry-form" onSubmit={submit}>
    <p className="muted">Add a fictional company to organize its opportunities.</p>
    <label>Company name<input autoFocus required maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Northstar Studio" /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="form-actions"><button className="secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button><button disabled={busy}>{busy ? 'Saving…' : 'Save company'}</button></div>
  </form>;
}

function Pipeline({ summary, selected, onSelect }: { summary: Summary; selected: Status | ''; onSelect: (status: Status | '') => void }) {
  return <section className="panel pipeline" aria-labelledby="pipeline-title">
    <div className="section-heading"><div><p className="eyebrow">EVERY OPPORTUNITY, IN VIEW</p><h2 id="pipeline-title">Application pipeline</h2></div><span className="muted small">Select a stage to filter</span></div>
    <div className="pipeline-grid">{statuses.map(status => {
      const count = summary.status_counts[status];
      return <button key={status} className={`pipeline-stage ${status}`} aria-pressed={selected === status} onClick={() => onSelect(selected === status ? '' : status)}>
        <span className="stage-name"><i />{statusLabels[status]}</span>{' '}<strong>{count}</strong>{' '}<span className="sr-only">applications</span>
        <span className="stage-track" aria-hidden="true"><span style={{ width: `${count / Math.max(1, summary.total_applications) * 100}%` }} /></span>
      </button>;
    })}</div>
    <p className="small muted pipeline-note">Counts reflect the same search, company, and status filters as the application table.</p>
    <details><summary>View pipeline data table</summary><table className="compact-table"><caption className="sr-only">Filtered application counts by status</caption><thead><tr><th scope="col">Stage</th><th scope="col">Applications</th></tr></thead><tbody>{statuses.map(status => <tr key={status}><th scope="row">{statusLabels[status]}</th><td>{summary.status_counts[status]}</td></tr>)}</tbody></table></details>
  </section>;
}

function FollowUps({ summary, asOf, days, onDate, onDays, onOpen }: { summary: Summary; asOf: string; days: number; onDate: (value: string) => void; onDays: (value: number) => void; onOpen: (application: Application) => void }) {
  return <section id="followups" className="panel followups" aria-labelledby="followups-title">
    <div className="section-heading"><div><p className="eyebrow">LOOKING AHEAD</p><h2 id="followups-title">Upcoming follow-ups</h2></div><span className="calendar-icon"><Icon type="calendar" /></span></div>
    <div className="followup-controls"><label>Follow-ups from<input type="date" required value={asOf} onChange={e => { if (e.target.value) onDate(e.target.value); }} /></label><label>Window<select aria-label="Follow-up window (days)" value={days} onChange={e => onDays(Number(e.target.value))}><option value={7}>7 days</option><option value={14}>14 days</option><option value={30}>30 days</option><option value={60}>60 days</option></select></label></div>
    <p className="window-note">{dateLabel(summary.as_of)} inclusive to {dateLabel(summary.until)} exclusive. Rejected and withdrawn records are excluded.</p>
    {summary.upcoming.length === 0 ? <div className="empty"><strong>No follow-ups in this window</strong><p>Adjust the date window or add a follow-up date to an application.</p></div> : <ul className="followup-list">{summary.upcoming.map(app => <li key={app.id}>
      <span className="company-monogram" aria-hidden="true">{initials(app.company_name)}</span><div><strong>{app.company_name}</strong><p>{app.position}</p><time dateTime={app.follow_up_date ?? undefined}>{dateLabel(app.follow_up_date)}</time></div><button className="text-button" aria-label={`Review follow-up for ${app.position} at ${app.company_name}`} onClick={() => onOpen(app)}>Review</button>
    </li>)}</ul>}
    <p className="followup-footer">A planning view for fictional records. No notifications are sent.</p>
  </section>;
}

export default function App() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [asOf, setAsOf] = useState('2026-12-02');
  const [days, setDays] = useState(14);
  const [data, setData] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState<Application | 'new' | null>(null);
  const [companyForm, setCompanyForm] = useState(false);
  const [detail, setDetail] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState<Application | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    Promise.all([api.companies(controller.signal), api.applications(filters, controller.signal), api.summary(filters, asOf, days, controller.signal)])
      .then(([companies, applications, summary]) => { if (!controller.signal.aborted) setData({ companies, applications, summary }); })
      .catch(caught => { if (!controller.signal.aborted) setError(messageFor(caught)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, asOf, days, version]);

  function refresh(message: string) { setNotice(message); setVersion(v => v + 1); }
  function openDelete(application: Application) { setDetail(null); setDeleteError(''); setDeleting(application); }
  async function remove() {
    if (!deleting) return;
    setModalBusy(true); setDeleteError('');
    try { await api.deleteApplication(deleting.id); setDeleting(null); refresh('Application deleted.'); }
    catch (caught) { setDeleteError(messageFor(caught)); }
    finally { setModalBusy(false); }
  }
  const hasFilters = Boolean(filters.q || filters.status || filters.company_id);
  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <aside className="sidebar"><a className="brand" href="#overview"><span className="brand-mark" aria-hidden="true">w</span><span>waypoint<span className="brand-dot">.</span></span></a><p className="workspace-label">YOUR APPLICATION WORKSPACE</p>
      <nav aria-label="Main navigation"><a className="active" href="#overview"><Icon type="overview" />Overview</a><a href="#applications"><Icon type="applications" />Applications</a><a href="#followups"><Icon type="calendar" />Follow-ups</a></nav>
      <div className="sidebar-card"><span className="sidebar-card-icon"><Icon type="building" /></span><strong>Make space for what’s next.</strong><p>A clear record of every opportunity and conversation.</p></div>
      <div className="sidebar-note"><span className="demo-mark">W</span><div><strong>Fictional workspace</strong><p>Local records only</p></div></div>
    </aside>
    <main id="main"><div className="topline"><span>Workspace / <strong>Overview</strong></span><span className="local-badge">Synthetic data only</span></div>
      <header id="overview" className="page-header"><div><p className="eyebrow">YOUR NEXT CHAPTER, ORGANIZED</p><h1>Your opportunity overview</h1><p>Keep the details close. See the next step clearly.</p></div><div className="header-actions"><button className="secondary" onClick={() => setCompanyForm(true)} disabled={!data}><Icon type="building" />Add company</button><button onClick={() => setEditor('new')} disabled={!data?.companies.length}><Icon type="plus" />Add application</button></div></header>
      <section className="filter-panel" aria-label="Application filters"><label className="search-label">Search applications<span className="search-input"><Icon type="search" /><input type="search" maxLength={200} value={filters.q} onChange={e => setFilters({ ...filters, q: e.target.value })} placeholder="Role, company, or notes…" /></span></label><label>Filter company<select aria-label="Filter company" value={filters.company_id} onChange={e => setFilters({ ...filters, company_id: e.target.value })}><option value="">All companies</option>{data?.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Filter status<select aria-label="Filter status" value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value as Status | '' })}><option value="">All statuses</option>{statuses.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</select></label><button className="secondary reset-button" disabled={!hasFilters} onClick={() => setFilters(emptyFilters)}>Clear filters</button></section>
      <div className="status-line" role="status" aria-live="polite">{loading ? 'Loading your application workspace…' : notice}</div>
      {error && <div role="alert" className="error error-panel"><strong>We couldn’t load your workspace.</strong><p>{error}</p><button className="secondary" onClick={() => setVersion(v => v + 1)}>Retry loading</button></div>}
      {data && !error && <div className={loading ? 'data-content refreshing' : 'data-content'} aria-busy={loading} inert={loading}>
        <section className="metrics" aria-label="Application summary"><article className="metric featured"><div className="metric-label">Applications<Icon type="applications" /></div><strong>{data.summary.total_applications}</strong><span>{hasFilters ? 'Matching your current filters' : 'Every opportunity in your workspace'}</span></article><article className="metric"><div className="metric-label">In progress<span className="metric-symbol active-symbol">◌</span></div><strong>{data.summary.status_counts.saved + data.summary.status_counts.applied + data.summary.status_counts.interview}</strong><span>Saved, applied, and interviewing</span></article><article className="metric"><div className="metric-label">Interviews<span className="metric-symbol interview-symbol">◇</span></div><strong>{data.summary.status_counts.interview}</strong><span>Conversations in motion</span></article><article className="metric"><div className="metric-label">Offers<span className="metric-symbol offer-symbol">✓</span></div><strong>{data.summary.status_counts.offer}</strong><span>Recorded opportunities to consider</span></article></section>
        <Pipeline summary={data.summary} selected={filters.status} onSelect={status => setFilters({ ...filters, status })} />
        <div className="dashboard-grid"><section id="applications" className="panel applications" aria-labelledby="applications-title"><div className="section-heading"><div><p className="eyebrow">YOUR OPPORTUNITIES</p><h2 id="applications-title">Applications <span className="count">{data.applications.length}</span></h2></div><span className="small muted">{data.companies.length} fictional companies</span></div>
          {data.applications.length === 0 ? <div className="empty"><strong>No applications match</strong><p>Clear a filter or add a fictional opportunity to get started.</p></div> : <div className="table-scroll" role="region" aria-label="Applications table" tabIndex={0}><table><caption className="sr-only">Applications matching the search, status, and company filters</caption><thead><tr><th scope="col">Company &amp; role</th><th scope="col">Status</th><th scope="col">Applied</th><th scope="col">Follow-up</th><th scope="col">Details</th></tr></thead><tbody>{data.applications.map(app => <tr key={app.id}><th scope="row"><div className="opportunity-name"><span className="company-monogram" aria-hidden="true">{initials(app.company_name)}</span><div><strong>{app.company_name}</strong><span>{app.position}</span></div></div></th><td><span className={`status-tag ${app.status}`}>{statusLabels[app.status]}</span></td><td className="date-cell">{dateLabel(app.application_date)}</td><td className="date-cell">{dateLabel(app.follow_up_date)}</td><td><button className="text-button" aria-label={`View details for ${app.position} at ${app.company_name}`} onClick={() => setDetail(app)}>View</button></td></tr>)}</tbody></table></div>}
        </section><FollowUps summary={data.summary} asOf={asOf} days={days} onDate={setAsOf} onDays={setDays} onOpen={setDetail} /></div>
      </div>}
      <footer>Built for practice. All companies and opportunities are fictional.<span>Project 032 · Job Application Tracker</span></footer>
    </main>
    {companyForm && <Dialog title="Add company" busy={modalBusy} onClose={() => setCompanyForm(false)}><CompanyForm onBusyChange={setModalBusy} onCancel={() => setCompanyForm(false)} onSaved={() => { setCompanyForm(false); refresh('Company added.'); }} /></Dialog>}
    {editor && data && <Dialog title={editor === 'new' ? 'Add application' : 'Edit application'} busy={modalBusy} onClose={() => setEditor(null)}><ApplicationForm companies={data.companies} application={editor === 'new' ? undefined : editor} onBusyChange={setModalBusy} onCancel={() => setEditor(null)} onSaved={() => { setEditor(null); refresh(editor === 'new' ? 'Application added.' : 'Application updated.'); }} /></Dialog>}
    {detail && <Dialog title="Application details" busy={modalBusy} onClose={() => setDetail(null)}><ApplicationDetail key={detail.id} application={detail} onBusyChange={setModalBusy} onChanged={updated => { setDetail(updated); refresh('Application status saved.'); }} onEdit={() => { setEditor(detail); setDetail(null); }} onDelete={() => openDelete(detail)} /></Dialog>}
    {deleting && <Dialog title="Delete application?" busy={modalBusy} onClose={() => setDeleting(null)}><p>Delete “{deleting.position}” at {deleting.company_name}? This removes the application and its status history.</p>{deleteError && <p role="alert" className="error">{deleteError}</p>}<div className="form-actions"><button className="secondary" disabled={modalBusy} onClick={() => { setDetail(deleting); setDeleting(null); }}>Keep application</button><button className="danger" disabled={modalBusy} onClick={() => void remove()}>{modalBusy ? 'Deleting…' : 'Confirm deletion'}</button></div></Dialog>}
  </div>;
}
