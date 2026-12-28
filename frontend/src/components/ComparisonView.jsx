import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRightLeft, FileText, Info, RefreshCw } from 'lucide-react';
import './comparison/comparison.css';
import ScoreChannel from './comparison/ScoreChannel';
import AppShell from './AppShell';
import { navigate } from '../navigation.mjs';
import CompareOverview from './comparison/CompareOverview';
import ComparePersonal from './comparison/ComparePersonal';
import CategoryComparison from './comparison/CategoryComparison';
import CompareMeasurements from './comparison/CompareMeasurements';
import PlaceCombobox from './comparison/PlaceCombobox';
import PersonalSurveyModal from './PersonalSurveyModal';
import { useAuth } from '../AuthContext';
import { PHASE_LABELS, selectionFromParam, useComparisonSlot } from './comparison/comparisonData';
import { profilePayloadForApi } from '../personalProfile.mjs';
import { fetchPersonalizedReport } from '../services/places';

export default function ComparisonView({
  initialSlug1 = 'kotekli',
  initialSlug2 = 'emirbeyazit',
  searchParams = '',
}) {
  const initialSelections = useMemo(() => {
    const params = new URLSearchParams(searchParams || window.location.search);
    const paramA = params.get('a');
    const paramB = params.get('b');
    const sel1 = selectionFromParam(paramA, initialSlug1);
    const fallbackB =
      sel1.kind === 'pilot' && sel1.slug === initialSlug2 ? 'kotekli' : initialSlug2;
    const sel2 = selectionFromParam(paramB, fallbackB);
    return [sel1, sel2];
  }, [searchParams, initialSlug1, initialSlug2]);

  const [sel1, setSel1] = useState(initialSelections[0]);
  const [sel2, setSel2] = useState(initialSelections[1]);

  useEffect(() => {
    setSel1(initialSelections[0]);
    setSel2(initialSelections[1]);
  }, [initialSelections]);

  const { state: slot1, startLivePrepare: prepareSlot1 } = useComparisonSlot(sel1);
  const { state: slot2, startLivePrepare: prepareSlot2 } = useComparisonSlot(sel2);

  const data1 = slot1.data;
  const data2 = slot2.data;

  const auth = useAuth();
  const personalProfile = auth?.personalProfile || null;
  const userId = auth?.user?.id || null;
  const userPlan = auth?.user?.plan || null;
  const [compareMode, setCompareMode] = useState('general');
  const [personal1, setPersonal1] = useState(null);
  const [personal2, setPersonal2] = useState(null);
  const [personalLoading, setPersonalLoading] = useState(false);
  const [personalGateCode, setPersonalGateCode] = useState(null);
  const [personalGateMessage, setPersonalGateMessage] = useState('');
  const [surveyOpen, setSurveyOpen] = useState(false);

  const COMPARE_MODES = [
    { key: 'general', label: 'Genel' },
    { key: 'student', label: 'Öğrenci' },
    { key: 'family', label: 'Aile' },
    { key: 'professional', label: 'Çalışan' },
    { key: 'personal', label: 'Sana Özel' },
  ];

  const id1 = data1?.placeId || (sel1.kind === 'place' ? sel1.id : null);
  const id2 = data2?.placeId || (sel2.kind === 'place' ? sel2.id : null);

  const shouldFetchComparePersonal = Boolean(
    personalProfile && (id1 || id2) && (compareMode === 'personal' || userPlan === 'plus')
  );

  useEffect(() => {
    if (!shouldFetchComparePersonal) {
      if (!personalProfile) {
        setPersonal1(null);
        setPersonal2(null);
      }
      setPersonalGateCode(null);
      setPersonalGateMessage('');
      setPersonalLoading(false);
      return undefined;
    }
    if (!userId) {
      setPersonal1(null);
      setPersonal2(null);
      setPersonalLoading(false);
      setPersonalGateCode('auth_required');
      setPersonalGateMessage('İki mahalleyi kişisel profiline göre kıyaslamak için giriş yap veya Demo Plus ile aç.');
      return undefined;
    }
    const controller = new AbortController();
    const payload = profilePayloadForApi(personalProfile);
    setPersonalLoading(true);
    setPersonalGateCode(null);
    setPersonalGateMessage('');

    const runOne = (placeId, readyData) => {
      if (!placeId || !readyData) return Promise.resolve({ ok: true, data: null });
      return fetchPersonalizedReport(placeId, payload, { signal: controller.signal })
        .then((res) => ({ ok: true, data: res }))
        .catch((err) => ({ ok: false, error: err }));
    };

    Promise.all([runOne(id1, data1), runOne(id2, data2)]).then(([r1, r2]) => {
      if (controller.signal.aborted) return;
      setPersonal1(r1.ok ? r1.data : null);
      setPersonal2(r2.ok ? r2.data : null);
      const blocked = [r1, r2].find((r) => !r.ok && (r.error?.code === 'plus_required' || r.error?.code === 'auth_required'));
      if (blocked) {
        setPersonalGateCode(blocked.error.code);
        setPersonalGateMessage(blocked.error.message || '');
      }
      if ((r1.ok && r1.data?.access?.mode === 'trial') || (r2.ok && r2.data?.access?.mode === 'trial')) {
        auth?.refreshMe?.();
      }
      setPersonalLoading(false);
    });
    return () => controller.abort();
  }, [shouldFetchComparePersonal, personalProfile, id1, id2, data1, data2, userId, userPlan]);

  const swapNeighborhoods = () => {
    setSel1(sel2);
    setSel2(sel1);
  };

  const getEvidenceCount = (data, categoryKey) => {
    const fromEvidenceReport = data?.evidence_report?.categories?.find(
      (c) => c.id === categoryKey
    )?.items?.length;
    if (typeof fromEvidenceReport === 'number') {
      return fromEvidenceReport;
    }
    return data?.pilot_evidence?.categories?.[categoryKey]?.observations?.length || 0;
  };

  const renderSlotHeaderCard = (slotState, selection, onPrepare, accent, testPrefix, personalScore = null) => {
    const isEmerald = accent === 'emerald';
    const accentBar = isEmerald ? 'bg-emerald-600' : 'bg-blue-600';

    if (slotState.loading) {
      return (
        <div
          className="flex min-h-[200px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
          data-testid={`comp-card-${testPrefix}`}
        >
          <div className={`h-1 w-full ${accentBar}`} aria-hidden="true" />
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="flex items-center gap-2.5 text-sm text-slate-500" role="status">
              <RefreshCw size={16} className="animate-spin text-blue-600" />
              <span>Mahalle verileri yükleniyor…</span>
            </div>
          </div>
        </div>
      );
    }

    if (slotState.status === 'needs-prepare') {
      const placeInfo = slotState.place || selection;
      return (
        <div
          className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
          data-testid={`comp-card-${testPrefix}`}
        >
          <div className={`h-1 w-full ${accentBar}`} aria-hidden="true" />
          <div className="flex flex-1 flex-col justify-between p-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                Önbellekte hazır rapor yok
              </span>
              <h3 className="mt-3 text-xl font-semibold text-slate-900">{placeInfo.name}</h3>
              <p className="text-xs text-slate-500">
                {[placeInfo.district, placeInfo.city].filter(Boolean).join(' / ')}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Bu mahallenin raporu henüz önbellekte bulunmuyor. Canlı kaynak araştırması ve rapor
                üretimi yaklaşık 15–40 saniye sürebilir.
              </p>
              {slotState.error && (
                <p className="mt-2 text-xs font-medium text-rose-600" role="alert">
                  {slotState.error}
                </p>
              )}
            </div>

            <div className="mt-5">
              <button
                type="button"
                disabled={slotState.preparing}
                onClick={onPrepare}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
              >
                {slotState.preparing ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>{PHASE_LABELS[slotState.phase] || 'Hazırlanıyor…'}</span>
                  </>
                ) : (
                  <>
                    <FileText size={13} />
                    <span>Raporu şimdi hazırla</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!slotState.data) {
      return (
        <div
          className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-card"
          data-testid={`comp-card-${testPrefix}`}
          role="alert"
        >
          <div className={`h-1 w-full ${accentBar}`} aria-hidden="true" />
          <div className="p-6 text-sm text-rose-700">Mahalle verisi alınamadı.</div>
        </div>
      );
    }

    return (
      <ScoreChannel
        report={slotState.data}
        side={testPrefix}
        activeMode={compareMode}
        personalScore={personalScore}
      />
    );
  };

  const bothReady = Boolean(data1 && data2);

  return (
    <AppShell activeRoute="compare">
      <main className="comparison-station">
        <div className="comparison-deck">
        <header className="comparison-heading">
          <a href="/" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate('/');
          }}><ArrowLeft size={15} /> Aramaya dön</a>
          <h1>Yan <br />yana<span>.</span></h1>
          <p>İki mahalleyi seç, puanlarını ve bu puanların dayandığı kaynakları karşılaştır.</p>
        </header>
        <section aria-label="Karşılaştırılacak mahalle seçimi" className="comparison-console">
          <PlaceCombobox
            id="select-m1"
            label="1. Mahalle"
            accent="emerald"
            value={sel1}
            oppositeValue={sel2}
            resolvedData={data1 || slot1.place}
            onChange={setSel1}
          />

          <div className="comparison-swap">
            <button
              type="button"
              onClick={swapNeighborhoods}
              title="Mahallelerin yerini değiştir"
              aria-label="Mahallelerin yerini değiştir"
              className="swap-control"
            >
              <ArrowRightLeft size={16} />
            </button>
          </div>

          <PlaceCombobox
            id="select-m2"
            label="2. Mahalle"
            accent="blue"
            value={sel2}
            oppositeValue={sel1}
            resolvedData={data2 || slot2.place}
            onChange={setSel2}
          />

          <div className="comparison-mode-bar" role="group" aria-label="Karşılaştırma profili">
            {COMPARE_MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={compareMode === m.key}
                onClick={() => {
                  if (m.key === 'personal' && !personalProfile) {
                    setSurveyOpen(true);
                  } else {
                    setCompareMode(m.key);
                  }
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </section>

        <section className="channel-pair" aria-label="Mahalle puanları">
          {renderSlotHeaderCard(slot1, sel1, prepareSlot1, 'emerald', 'left', personal1?.overall_score ?? null)}
          {renderSlotHeaderCard(slot2, sel2, prepareSlot2, 'blue', 'right', personal2?.overall_score ?? null)}
        </section>

        </div>
        <div className="comparison-panels">
        {(data1 || data2) && (
          <>
            <ComparePersonal
              data1={data1}
              data2={data2}
              personalProfile={personalProfile}
              personal1={personal1}
              personal2={personal2}
              loading={personalLoading}
              gateCode={personalGateCode}
              gateMessage={personalGateMessage}
              onOpenSurvey={() => setSurveyOpen(true)}
              onOpenAuth={() => auth?.openAuthModal('login')}
              onDemoSignIn={(tier) => auth?.demoSignIn(tier, { resetTrial: tier === 'free' })}
              onOpenUpgrade={() => auth?.openUpgradeModal()}
            />
            <CategoryComparison data1={data1} data2={data2} />
            <CompareOverview data1={data1} data2={data2} personal1={personal1} personal2={personal2} />
          </>
        )}

        {/* Hard Data Points & Transport Matrix */}
        {bothReady && (
          <CompareMeasurements data1={data1} data2={data2} getEvidenceCount={getEvidenceCount} />
        )}

        {/* Side-by-Side AI Synthesis */}
        {bothReady && (
          <section className="grid gap-5 md:grid-cols-2">
            {[data1, data2].map((d, idx) => (
              <article
                key={idx}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <FileText size={15} className="text-slate-500" />
                  <span>{d.name} · Sentez Özeti</span>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-700">
                  {d.ai_report?.executive_summary || 'Özet bulunmuyor.'}
                </p>
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
                  <Info size={13} className="mt-0.5 shrink-0" />
                  <span>{d.ai_report?.disclaimer || d.scoring_methodology?.note}</span>
                </div>
              </article>
            ))}
          </section>
        )}
        </div>
      </main>
      <PersonalSurveyModal
        open={surveyOpen}
        initialProfile={personalProfile}
        onClose={() => setSurveyOpen(false)}
        onSave={async (nextProfile) => {
          const saved = await auth?.saveProfile(nextProfile);
          if (saved) {
            setCompareMode('personal');
            setSurveyOpen(false);
          }
        }}
      />
    </AppShell>
  );
}
