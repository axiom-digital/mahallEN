import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import AppShell from './AppShell';
import ReportDashboard from './ReportDashboard';
import { fetchNeighborhoodReport } from '../services/api';
import { getPlace } from '../services/places';
import { navigate } from '../navigation.mjs';

export default function ReportPage({ id }) {
  const [place, setPlace] = useState(window.history.state?.place || null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState('checking');
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const [forceRefresh, setForceRefresh] = useState(false);

  useEffect(() => {
    setForceRefresh(false);
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setPhase(forceRefresh ? 'research' : 'checking');

    getPlace(id, controller.signal)
      .then((metadata) => {
        if (controller.signal.aborted) return;
        setPlace(metadata);
        return fetchNeighborhoodReport(id, {
          signal: controller.signal,
          forceRefresh,
          onProgress: (value) => {
            if (!controller.signal.aborted) setPhase(value);
          },
        });
      })
      .then((data) => {
        if (data && !controller.signal.aborted) {
          setReport(data);
          setForceRefresh(false);
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setError(reason.message || 'Rapor açılamadı.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id, retry]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${place?.name || 'Mahalle'} raporu · MahallEN`;
    return () => {
      document.title = previous;
    };
  }, [place?.name]);

  const goHome = (event) => {
    event.preventDefault();
    if (window.history.state?.returnTo === '/') window.history.back();
    else navigate('/');
  };

  return (
    <AppShell activeRoute="home">
      <main
        className="station-report-main [overflow-wrap:anywhere]"
        aria-label="Mahalle raporu"
      >
        <ReportDashboard
          report={report}
          selectedSlug={id}
          loading={loading}
          loadingPhase={phase}
          loadingPlace={place}
          error={error}
          onBack={goHome}
          onRetry={() => {
            setForceRefresh(false);
            setRetry((value) => value + 1);
          }}
          onReloadReport={() => {
            setForceRefresh(true);
            setRetry((value) => value + 1);
          }}
        />
      </main>
    </AppShell>
  );
}
