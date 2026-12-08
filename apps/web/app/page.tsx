'use client';

import { FormEvent, useEffect, useState } from 'react';

type Payment = { id: string; state: string; amount_minor: string; currency: string; method: string; attempts?: Array<{ id: string; provider_id: string; state: string; provider_ref: string | null }> };
type AgentRun = { id: string; status: string; model: string; result: { summary: string; severity: string } };
type ProviderHealth = { provider: string; window_minutes: number; total: number; succeeded: number; failed: number; unknown: number; success_rate: number | null; status: string };
type ReconciliationRun = { id: string; provider: string; status: string; cases: Array<{ id: string; type: string; status: string; evidence?: string }> };
type Incident = { id: string; providerId: string; severity: string; status: string; summary: string; created_at: string };
const simulatorScenarios = ['healthy', 'slow', 'decline', 'timeout_before', 'timeout_after', 'outage'] as const;
type Proposal = { id: string; state: string; policy_version: number; diff: { provider: string; target_weight: number }; expires_at: string; approval: { approver_id: string; consumed_at: string | null } | null };
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
const API_HEADERS: Record<string, string> = process.env.NEXT_PUBLIC_API_KEY ? { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY } : {};

export default function HomePage() {
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'degraded' | 'offline'>('checking');
  const [amount, setAmount] = useState('10000');
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [agentRun, setAgentRun] = useState<AgentRun | null>(null);
  const [agentLoading, setAgentLoading] = useState(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [providerHealth, setProviderHealth] = useState<ProviderHealth[]>([]);
  const [healthLoading, setHealthLoading] = useState(false);
  const [simulatorScenario, setSimulatorScenario] = useState('healthy');
  const [scenarioLoading, setScenarioLoading] = useState(false);
  const [reconciliation, setReconciliation] = useState<ReconciliationRun | null>(null);
  const [reconciliationLoading, setReconciliationLoading] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [proposalWeight, setProposalWeight] = useState('0.5');
  const [proposalLoading, setProposalLoading] = useState(false);
  const [periodStart, setPeriodStart] = useState(() => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 16));
  const [periodEnd, setPeriodEnd] = useState(() => new Date().toISOString().slice(0, 16));

  async function refreshProviderHealth() {
    setHealthLoading(true);
    try {
      const response = await fetch(`${API_URL}/providers/health?window_minutes=15`, { headers: API_HEADERS, cache: 'no-store' });
      if (response.ok) setProviderHealth(await response.json() as ProviderHealth[]);
    } finally { setHealthLoading(false); }
  }

  async function refreshIncidents() {
    setIncidentsLoading(true);
    try {
      const response = await fetch(`${API_URL}/incidents`, { headers: API_HEADERS, cache: 'no-store' });
      if (response.ok) setIncidents(await response.json() as Incident[]);
    } finally { setIncidentsLoading(false); }
  }

  async function changeScenario(value: string) {
    setScenarioLoading(true); setError('');
    try {
      const response = await fetch(`${API_URL}/simulator/scenarios`, { method: 'POST', headers: { ...API_HEADERS, 'Content-Type': 'application/json', 'x-actor-id': 'dashboard-admin', 'x-actor-role': 'ADMIN' }, body: JSON.stringify({ scenario: value }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Could not change simulator scenario');
      setSimulatorScenario(data.scenario ?? value);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Could not change simulator scenario'); }
    finally { setScenarioLoading(false); }
  }

  useEffect(() => {
    fetch(`${API_URL}/health`).then(async (response) => {
      if (!response.ok) throw new Error('API unavailable');
      const health = await response.json() as { status?: string };
      setApiStatus(health.status === 'degraded' ? 'degraded' : 'online');
      if (health.status !== 'degraded') await Promise.all([refreshProviderHealth(), refreshIncidents()]);
    }).catch(() => setApiStatus('offline'));
  }, []);

  useEffect(() => {
    if (!payment || ['SUCCEEDED', 'FAILED', 'REQUIRES_REVIEW'].includes(payment.state)) return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`${API_URL}/payments/${payment.id}`, { headers: API_HEADERS, cache: 'no-store' });
        if (response.ok) setPayment(await response.json());
      } catch {
        // The manual refresh action remains available when the API is temporarily offline.
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [payment?.id, payment?.state]);

  async function submitPayment(idempotencyKey: string) {
    setSubmitting(true); setError(''); setPayment(null);
    try {
      const response = await fetch(`${API_URL}/payments`, {
        method: 'POST',
        headers: { ...API_HEADERS, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ amount_minor: amount, currency: 'INR', method: 'SIM_UPI' }),
      });
      setRequestId(response.headers.get('x-request-id'));
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Payment request failed');
      setPayment(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Payment request failed');
    } finally { setSubmitting(false); }
  }

  async function createPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const idempotencyKey = `dashboard-${crypto.randomUUID()}`;
    setLastIdempotencyKey(idempotencyKey);
    await submitPayment(idempotencyKey);
  }

  async function replayPayment() {
    if (lastIdempotencyKey) await submitPayment(lastIdempotencyKey);
  }

  async function refreshPayment() {
    if (!payment) return;
    setRefreshing(true);
    try {
      const response = await fetch(`${API_URL}/payments/${payment.id}`, { headers: API_HEADERS, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Could not refresh payment');
      setPayment(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not refresh payment');
    } finally { setRefreshing(false); }
  }

  async function runAgent() {
    setAgentLoading(true); setError('');
    try {
      const response = await fetch(`${API_URL}/agent/runs`, { method: 'POST', headers: { ...API_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'sim-a' }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Could not run analysis');
      setAgentRun(data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not run analysis');
    } finally { setAgentLoading(false); }
  }

  async function startReconciliation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setReconciliationLoading(true); setError('');
    try {
      const response = await fetch(`${API_URL}/reconciliation/runs`, { method: 'POST', headers: { ...API_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'sim-a', period_start: new Date(periodStart).toISOString(), period_end: new Date(periodEnd).toISOString() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Could not reconcile provider export');
      setReconciliation(data);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Could not reconcile provider export'); }
    finally { setReconciliationLoading(false); }
  }

  async function createProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setProposalLoading(true); setError('');
    try {
      const response = await fetch(`${API_URL}/proposals`, { method: 'POST', headers: { ...API_HEADERS, 'Content-Type': 'application/json', 'x-actor-id': 'dashboard-ops' }, body: JSON.stringify({ provider: 'sim-a', weight: Number(proposalWeight), reason: 'Dashboard sandbox routing adjustment', evidence_ids: ['provider-health:dashboard'] }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Could not create proposal');
      setProposal(data);
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Could not create proposal'); }
    finally { setProposalLoading(false); }
  }

  async function updateProposal(action: 'approve' | 'execute') {
    if (!proposal) return;
    setProposalLoading(true); setError('');
    try {
      const response = await fetch(`${API_URL}/proposals/${proposal.id}/${action}`, { method: 'POST', headers: { ...API_HEADERS, 'x-actor-id': 'dashboard-admin', 'x-actor-role': 'ADMIN' } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? `Could not ${action} proposal`);
      if (action === 'approve') setProposal({ ...proposal, state: data.state, approval: { approver_id: data.approver_id, consumed_at: null } });
      else setProposal({ ...proposal, state: data.state });
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : `Could not ${action} proposal`); }
    finally { setProposalLoading(false); }
  }

  return (
    <main className="dashboard">
      <header className="topbar"><div><p className="eyebrow">PAYFLUX AI / OPERATIONS</p><h1>Payment control room</h1></div><span className="simulated">SIMULATED</span></header>
      <section className="status-grid" aria-label="System status" aria-live="polite">
        <article className="status-card"><span>API</span><strong className={apiStatus} role="status">{apiStatus}</strong></article>
        <article className="status-card"><span>Provider mode</span><strong>Sandbox</strong></article>
        <article className="status-card"><span>Currency</span><strong>INR</strong></article>
        <article className="status-card"><span>Agent</span><strong>Read-only</strong></article>
      </section>
      <section className="panel provider-panel" aria-live="polite"><div className="section-heading"><div><p className="eyebrow">PROVIDER HEALTH</p><h2>Sandbox routing signals</h2><p className="muted">Recent persisted attempts used by routing and incident analysis.</p></div><button className="secondary compact" type="button" onClick={refreshProviderHealth} disabled={healthLoading || apiStatus !== 'online'}>{healthLoading ? 'Refreshing...' : 'Refresh health'}</button></div><div className="scenario-control"><label htmlFor="simulator-scenario">Simulator scenario</label><select id="simulator-scenario" value={simulatorScenario} onChange={(event) => void changeScenario(event.target.value)} disabled={scenarioLoading || apiStatus !== 'online'}>{simulatorScenarios.map((scenario) => <option key={scenario} value={scenario}>{scenario.replace('_', ' ')}</option>)}</select><small>Admin-only sandbox control · {scenarioLoading ? 'updating...' : 'ready'}</small></div>{providerHealth.length ? <div className="provider-grid">{providerHealth.map((provider) => <article className="provider-card" key={provider.provider}><div><strong>{provider.provider}</strong><span className={provider.status === 'HEALTHY' ? 'online' : 'offline'}>{provider.status}</span></div><p>{provider.total} attempts · {provider.unknown} unknown</p><small>{provider.success_rate === null ? 'No completed attempts' : `${Math.round(provider.success_rate * 100)}% success`} · last {provider.window_minutes}m</small></article>)}</div> : <p className="muted">No provider health data yet. Start the database and worker to populate this view.</p>}</section>
      <section className="content-grid">
        <article className="panel">
          <p className="eyebrow">PAYMENT INTENTS</p><h2>Create a simulated payment</h2>
          <p className="muted">Creates an intent and durable outbox event. A worker processes it asynchronously.</p>
          <form onSubmit={createPayment}><label htmlFor="amount">Amount in paise</label><input id="amount" inputMode="numeric" pattern="[0-9]+" value={amount} onChange={(event) => setAmount(event.target.value)} required /><button type="submit" disabled={submitting || apiStatus !== 'online'}>{submitting ? 'Creating...' : 'Create payment intent'}</button></form>
          {lastIdempotencyKey && <button className="secondary" type="button" onClick={replayPayment} disabled={submitting || apiStatus !== 'online'}>Replay same idempotency key</button>}
          {apiStatus === 'offline' && <p className="notice">Start the API on port 4000 to enable payment creation.</p>}
          {apiStatus === 'degraded' && <p className="notice">The API is reachable, but its database is unavailable. Payment creation is paused.</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </article>
        <article className="panel result-panel" aria-live="polite"><p className="eyebrow">LATEST RESULT</p>{payment ? <><span className="state" role="status">{payment.state}</span><h2>{payment.amount_minor} {payment.currency}</h2><p className="muted">{payment.method}</p><code>{payment.id}</code>{requestId && <p className="trace">Trace: {requestId}</p>}<button className="secondary" type="button" onClick={refreshPayment} disabled={refreshing}>{refreshing ? 'Refreshing...' : 'Refresh status'}</button><div className="attempts"><p className="eyebrow">ATTEMPTS</p>{payment.attempts?.length ? payment.attempts.map((attempt) => <div className="attempt" key={attempt.id}><strong>{attempt.state}</strong><span>{attempt.provider_id}</span></div>) : <p className="muted">No worker attempt yet.</p>}</div></> : <div className="empty"><span aria-hidden="true">○</span><p>No payment selected</p><small>Create an intent to inspect its initial state.</small></div>}</article>
      </section>
      <section className="panel agent-panel" aria-live="polite"><div><p className="eyebrow">READ-ONLY AGENT</p><h2>Deterministic incident analysis</h2><p className="muted">Analyzes the last 15 minutes of persisted simulator attempts. No external AI key is required.</p></div><button className="secondary" type="button" onClick={runAgent} disabled={agentLoading || apiStatus !== 'online'}>{agentLoading ? 'Analyzing...' : 'Run analysis'}</button>{agentRun && <div className="agent-result"><span className="state">{agentRun.result.severity}</span><p>{agentRun.result.summary}</p><small>{agentRun.model} · {agentRun.status}</small></div>}</section>
      <section className="panel incidents-panel" aria-live="polite"><div className="section-heading"><div><p className="eyebrow">INCIDENTS</p><h2>Evidence-linked operations queue</h2><p className="muted">Merchant-scoped incidents created by deterministic analysis.</p></div><button className="secondary compact" type="button" onClick={refreshIncidents} disabled={incidentsLoading || apiStatus !== 'online'}>{incidentsLoading ? 'Refreshing...' : 'Refresh incidents'}</button></div>{incidents.length ? <div className="incident-list">{incidents.map((incident) => <article className="incident-card" key={incident.id}><div><strong>{incident.severity}</strong><span>{incident.status}</span></div><p>{incident.summary}</p><small>{incident.providerId} · {new Date(incident.created_at).toLocaleString()}</small></article>)}</div> : <p className="muted">No incidents recorded for this merchant.</p>}</section>
      <section className="operations-grid">
        <article className="panel"><p className="eyebrow">RECONCILIATION</p><h2>Compare provider export</h2><p className="muted">Matches simulator captures to successful internal attempts for a bounded period.</p><form onSubmit={startReconciliation}><label htmlFor="period-start">From</label><input id="period-start" type="datetime-local" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} required /><label htmlFor="period-end">To</label><input id="period-end" type="datetime-local" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} required /><button type="submit" disabled={reconciliationLoading || apiStatus !== 'online'}>{reconciliationLoading ? 'Reconciling...' : 'Run reconciliation'}</button></form>{reconciliation && <div className="operation-result"><strong>{reconciliation.status}</strong><span>{reconciliation.cases.length} case{reconciliation.cases.length === 1 ? '' : 's'} · {reconciliation.provider}</span>{reconciliation.cases.length > 0 && <div className="reconciliation-cases">{reconciliation.cases.map((item) => <div className="reconciliation-case" key={item.id}><strong>{item.type.replaceAll('_', ' ')}</strong><span>{item.status}</span>{item.evidence && <code>{JSON.stringify(item.evidence)}</code>}</div>)}</div>}</div>}</article>
        <article className="panel"><p className="eyebrow">ROUTING PROPOSAL</p><h2>Bounded policy change</h2><p className="muted">Creates an expiring proposal. The dashboard uses separate deterministic ops and admin actors.</p><form onSubmit={createProposal}><label htmlFor="proposal-weight">sim-a target weight</label><input id="proposal-weight" type="number" min="0" max="1" step="0.05" value={proposalWeight} onChange={(event) => setProposalWeight(event.target.value)} required /><button type="submit" disabled={proposalLoading || apiStatus !== 'online'}>{proposalLoading ? 'Saving...' : 'Create proposal'}</button></form>{proposal && <div className="operation-result"><strong>{proposal.state}</strong><span>Policy v{proposal.policy_version} · sim-a {proposal.diff.target_weight}</span><small>Expires {new Date(proposal.expires_at).toLocaleTimeString()}</small><div className="proposal-actions"><button className="secondary" type="button" onClick={() => updateProposal('approve')} disabled={proposalLoading || proposal.state !== 'PENDING'}>Approve as admin</button><button className="secondary" type="button" onClick={() => updateProposal('execute')} disabled={proposalLoading || proposal.state !== 'APPROVED'}>Execute once</button></div></div>}</article>
      </section>
    </main>
  );
}
