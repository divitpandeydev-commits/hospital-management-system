import { useEffect, useState } from 'react';
import { api } from '../services/api';

// Day 1 landing page: proves the client can reach the API health endpoint.
export default function Home() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/health').then(setHealth).catch((e) => setError(e.message));
  }, []);

  return (
    <main className="page">
      <h1>Hospital Management System</h1>
      <p>
        Appointments, patient records, prescriptions, billing, pharmacy and beds —
        one system for admins, doctors, receptionists and patients.
      </p>
      {health && <p className="status ok">API status: {health.status} ({health.service})</p>}
      {error && <p className="status err">API unreachable: {error}</p>}
      {!health && !error && <p className="status">Checking API…</p>}
    </main>
  );
}
