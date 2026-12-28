import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageCircle, Plus } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { budgetScore, normalizeScoreValue } from '../scoring.mjs';
import { profilePayloadForApi } from '../personalProfile.mjs';
import { fetchPersonalizedBriefing, fetchPersonalizedReport } from '../services/places';
import ReportChat from './ReportChat';
import PersonalSurveyModal from './PersonalSurveyModal';
import NeighborhoodGuide from './report/NeighborhoodGuide';
import PersonalizedPanel from './report/PersonalizedPanel';
import ScoreOverview from './report/ScoreOverview';
import ReportNarrative from './report/ReportNarrative';
import AirQualityCard from './report/AirQualityCard';
import ReportMethod from './report/ReportMethod';
import CategoryEvidence from './report/CategoryEvidence';
import { CATEGORIES, currency } from './report/reportDetails';

export default function AssessedReport({ report, onBack, onReloadReport, refreshing }) {
  const [activeCategory, setActiveCategory] = useState(null);
  const [chartMode, setChartMode] = useState('bars');
  const [room, setRoom] = useState('1+1');
  const [personalBudgetInput, setPersonalBudgetInput] = useState('');
  const [venueKind, setVenueKind] = useState('Tümü');
  const [selectedVenue, setSelectedVenue] = useState(null);
  const [showAllFindings, setShowAllFindings] = useState(false);
  const initialMode = (() => {
    const fromSearch = window.history.state?.search?.profileFilter;
    return ['general', 'student', 'family', 'professional', 'personal'].includes(fromSearch) ? fromSearch : 'general';
  })();
  const [activeMode, setActiveMode] = useState(initialMode);
  const [copiedLink, setCopiedLink] = useState(false);
  const auth = useAuth();
  const [chatTrigger, setChatTrigger] = useState(null);
  const [airDetailsOpen, setAirDetailsOpen] = useState(false);
  const personalProfile = auth?.personalProfile || null;
  const userPlan = auth?.user?.plan || null;
  const userId = auth?.user?.id || null;
  const alreadyTrialedHere = Boolean(auth?.user?.trial_place_ids?.includes(report.slug));
  const [personalizedData, setPersonalizedData] = useState(null);
  const [personalBriefing, setPersonalBriefing] = useState(null);
  const [personalBriefingLoading, setPersonalBriefingLoading] = useState(false);
  const [personalLoading, setPersonalLoading] = useState(false);
  const [personalError, setPersonalError] = useState('');
  const [personalGateCode, setPersonalGateCode] = useState(null);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [personalReloadNonce, setPersonalReloadNonce] = useState(0);
  const shortName = (report.name || 'Mahalle').replace(/\s+Mahallesi$/i, '').trim() || 'Mahalle';

  // Plus users prefetch M5 immediately; Free users only spend their 1 trial when opening M5
  const shouldFetchPersonalized = Boolean(
    personalProfile &&
      report.slug &&
      (activeMode === 'personal' || userPlan === 'plus' || alreadyTrialedHere)
  );

  useEffect(() => {
    if (!shouldFetchPersonalized) {
      if (!personalProfile) {
        setPersonalizedData(null);
        setPersonalBriefing(null);
      }
      setPersonalError('');
      setPersonalGateCode(null);
      setPersonalLoading(false);
      return undefined;
    }
    if (!userId) {
      setPersonalizedData(null);
      setPersonalBriefing(null);
      setPersonalLoading(false);
      setPersonalGateCode('auth_required');
      setPersonalError('Sana özel raporu açmak için giriş yap veya tek tıkla Demo hesabıyla dene.');
      return undefined;
    }
    const controller = new AbortController();
    const payload = profilePayloadForApi(personalProfile);
    setPersonalLoading(true);
    setPersonalBriefing(null);
    setPersonalError('');
    setPersonalGateCode(null);
    fetchPersonalizedReport(report.slug, payload, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setPersonalizedData(res);
          setPersonalBriefing(res?.briefing || null);
          setPersonalLoading(false);
          if (res?.access?.mode === 'trial') {
            auth?.refreshMe?.();
          }
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setPersonalizedData(null);
        setPersonalGateCode(err?.code || null);
        setPersonalError(err?.message || 'Kişisel analiz şu anda alınamadı.');
        setPersonalLoading(false);
      });
    return () => controller.abort();
  }, [shouldFetchPersonalized, report.slug, personalProfile, userId, userPlan, personalReloadNonce]);

  useEffect(() => {
    if (activeMode !== 'personal' || !personalProfile || !report.slug || !personalizedData || !userId) {
      setPersonalBriefingLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    const payload = profilePayloadForApi(personalProfile);
    setPersonalBriefingLoading(true);
    fetchPersonalizedBriefing(report.slug, payload, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted && res?.decision_summary) {
          setPersonalBriefing(res);
          setPersonalBriefingLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPersonalBriefingLoading(false);
        }
      });
    return () => controller.abort();
  }, [activeMode, report.slug, personalProfile, personalizedData, userId]);

  const handleSavePersonalProfile = useCallback(async (nextProfile) => {
    const saved = await auth?.saveProfile(nextProfile);
    if (saved) {
      setSurveyOpen(false);
      setActiveMode('personal');
    }
  }, [auth]);

  const handleClearPersonalProfile = useCallback(async () => {
    await auth?.clearProfile();
    setPersonalizedData(null);
    setPersonalBriefing(null);
    setPersonalError('');
    setPersonalGateCode(null);
  }, [auth]);

  const handleSelectPersonalMode = useCallback(() => {
    setActiveMode('personal');
  }, []);

  function openAirDetails() {
    setAirDetailsOpen(true);
    requestAnimationFrame(() => {
      document.getElementById('air-quality-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }

  function openLocalChat(prompt = '') {
    setChatTrigger({ id: Date.now() + Math.random(), prompt });
  }

  const assessment = report.assessment;
  const calculation = assessment.calculation || {};
  const briefing = assessment.briefing || {};
  const roomGroups = briefing.rent_types || [];
  const roomGroup = roomGroups.find((group) => group.rooms === room) || roomGroups[0];
  const venues = useMemo(
    () => (briefing.venues || []).filter((venue) => venueKind === 'Tümü' || venue.kind === venueKind),
    [briefing.venues, venueKind]
  );
  const counts = calculation.counts || {};
  const evidence = report.evidence_report;
  const narrative = report.ai_report || {};
  const paragraphs = (narrative.executive_summary || '').split(/\n+/).filter(Boolean);
  const selectedCategoryDef = CATEGORIES.find((c) => c.key === activeCategory);
  const findings = evidence.categories.find((c) => c.id === activeCategory)?.items || [];
  const archivedNews =
    evidence.categories.find((c) => c.id === 'safety_news')?.historical_items || [];
  const rationale = (key) => assessment.categories.find((c) => c.category === key)?.rationale;
  const date = new Date(`${evidence.reference_date}T12:00:00`).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // Personal budget check (client-side helper using scoring.mjs without altering backend scores)
  const parsedBudget = Number(personalBudgetInput);
  const validBudget =
    personalBudgetInput.trim() !== '' &&
    Number.isFinite(parsedBudget) &&
    parsedBudget >= 1000 &&
    parsedBudget <= 1000000
      ? parsedBudget
      : null;

  const activeRoomMedian = useMemo(() => {
    if (!roomGroup) return null;
    if (Number.isFinite(roomGroup.median) && roomGroup.median > 0) return roomGroup.median;
    const amounts = (roomGroup.listings || [])
      .map((l) => l.amount)
      .filter((a) => Number.isFinite(a) && a > 0)
      .sort((a, b) => a - b);
    if (!amounts.length) return null;
    const mid = Math.floor(amounts.length / 2);
    return amounts.length % 2 ? amounts[mid] : (amounts[mid - 1] + amounts[mid]) / 2;
  }, [roomGroup]);

  const personalFitScore =
    validBudget && activeRoomMedian ? budgetScore(activeRoomMedian, validBudget) : null;

  const roomPriceExtents = useMemo(() => {
    const amounts = (roomGroup?.listings || [])
      .map((item) => item.amount)
      .filter((a) => Number.isFinite(a) && a > 0);
    if (!amounts.length) return null;
    return {
      min: roomGroup.min ?? Math.min(...amounts),
      median: activeRoomMedian,
      max: roomGroup.max ?? Math.max(...amounts),
    };
  }, [roomGroup, activeRoomMedian]);

  function openCategory(key) {
    setActiveCategory(key);
    setShowAllFindings(false);
  }

  async function handleShareLink() {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement('input');
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }

  const profileOptions = [
    { key: 'students', label: 'Öğrenci', verdictKey: 'student_verdict' },
    { key: 'families', label: 'Aile', verdictKey: 'family_verdict' },
    { key: 'professionals', label: 'Çalışan', verdictKey: 'professional_verdict' },
  ];

  const activeCategoryScore = selectedCategoryDef
    ? normalizeScoreValue(report.scores?.[selectedCategoryDef.score])
    : null;
  const activeCategoryMeta = selectedCategoryDef
    ? report.category_meta?.[selectedCategoryDef.score]
    : null;

  return (
    <div className="station-report" data-testid="report-dashboard">
      {report.evidence_report?.refresh_status === 'previous_report' ? (
        <p role="status" className="border-b border-[#c9b487] bg-[#f6eedb] px-6 py-3 text-sm text-[#4f3610]">
          Güncelleme tamamlanamadı. {date} tarihli kayıtlı raporu görüyorsun. Puanlar ve kaynaklar o tarihe ait.
        </p>
      ) : report.evidence_report?.assessment_mode === 'source_summary' && (
        <p role="status" className="border-b border-[#c9b487] bg-[#f6eedb] px-6 py-3 text-sm text-[#4f3610]">
          Araştırmanın bazı adımları geçici olarak tamamlanamadı. Burada kaynaklardan hesaplanan puanlar ve eldeki bulgular gösteriliyor. Beş dakika sonra tam raporu yeniden açabilirsin.
        </p>
      )}

      <NeighborhoodGuide
        report={report}
        date={date}
        activeMode={activeMode}
        setActiveMode={setActiveMode}
        onBack={onBack}
        openCategory={openCategory}
        handleShareLink={handleShareLink}
        copiedLink={copiedLink}
        onReloadReport={onReloadReport}
        refreshing={refreshing}
        onOpenAirQuality={openAirDetails}
        personalProfile={personalProfile}
        personalizedData={personalizedData}
        onSelectPersonalMode={handleSelectPersonalMode}
      />

      {activeMode === 'personal' && (
        <PersonalizedPanel
          placeName={shortName}
          profile={personalProfile}
          data={personalizedData}
          briefing={personalBriefing}
          briefingLoading={personalBriefingLoading}
          loading={personalLoading}
          error={personalError}
          gateCode={personalGateCode}
          user={auth?.user || null}
          onOpenSurvey={() => setSurveyOpen(true)}
          onSelectPreset={handleSavePersonalProfile}
          onClearProfile={handleClearPersonalProfile}
          onRetry={() => setPersonalReloadNonce((n) => n + 1)}
          onOpenAuth={() => auth?.openAuthModal('login')}
          onDemoSignIn={(tier) => auth?.demoSignIn(tier, { resetTrial: tier === 'free' })}
          onOpenUpgrade={() => auth?.openUpgradeModal()}
        />
      )}

      <ReportNarrative
        report={report}
        paragraphs={paragraphs}
        narrative={narrative}
        routes={briefing.routes || []}
        openCategory={openCategory}
      />

      <AirQualityCard
        airQuality={briefing.air_quality?.eaqi_avg != null ? briefing.air_quality : report.air_quality}
        impact={assessment.air_quality_impact || report.air_quality_impact}
        personalImpact={personalizedData?.air_quality_impact || null}
        activeMode={activeMode}
        expanded={airDetailsOpen}
        onToggle={() => setAirDetailsOpen((prev) => !prev)}
      />

      <section className="local-chat-invite" aria-label="Mahalle yerlisiyle sohbet daveti">
        <div className="local-chat-invite-copy">
          <span className="local-chat-invite-eyebrow">
            <MessageCircle size={13} aria-hidden="true" />
            DURAK İNTERKOM // MAHALLE SOHBETİ
          </span>
          <h3>{shortName} yerlisiyle mesajlaş.</h3>
          <p>
            Sıkıcı rakamlar ya da kaynak linkleri olmadan; sokakların akşam havasını, kiraları,
            ulaşımı veya burada yaşamanın nasıl hissettirdiğini bir mahalle sakinine sor.
          </p>
        </div>
        <div className="local-chat-invite-actions">
          <button
            type="button"
            className="local-chat-chip"
            onClick={() => openLocalChat('Buraların genel havası nasıl, sence burada yaşanır mı?')}
          >
            Buralar nasıl, yaşanır mı?
          </button>
          <button
            type="button"
            className="local-chat-chip"
            onClick={() => openLocalChat('Akşamları sokaklar hareketli mi, nerelere takılıyorsunuz?')}
          >
            Akşamları ortam nasıl?
          </button>
          <button type="button" className="local-chat-cta" onClick={() => openLocalChat('')}>
            <MessageCircle size={15} aria-hidden="true" />
            <span>Muhabbeti aç</span>
          </button>
        </div>
      </section>

      {/* PRINT-ONLY EXECUTIVE APPENDIX */}
      <section className="print-only border-t border-slate-300 p-4">
        <h3 className="text-sm font-semibold text-slate-900">Özet Ölçüm ve Kayıt Notları</h3>
        <div className="mt-2 grid grid-cols-2 gap-3 text-xs text-slate-700">
          <div>
            <strong>Kira Özeti:</strong> {report.rent_analysis?.rent_range_tl || 'İlan kaydı sınırlı'}{' '}
            {report.rent_analysis?.average_rent_tl != null
              ? `· Medyan: ${currency(report.rent_analysis.average_rent_tl)}`
              : ''}
          </div>
          <div>
            <strong>Deprem (PGA):</strong>{' '}
            {briefing.hazard?.value != null ? `${briefing.hazard.value} g` : 'Grid kaydı yok'}
          </div>
          <div>
            <strong>Ulaşım Hatları:</strong>{' '}
            {briefing.routes?.map((r) => r.code || r.route).join(', ') || 'Hat kaydı yok'}
          </div>
          <div>
            <strong>Örnek Mekân Sayısı:</strong> {briefing.venues?.length || 0}
          </div>
          {(briefing.air_quality?.eaqi_avg != null || report.air_quality?.eaqi_avg != null) && (
            <div className="col-span-2">
              <strong>Hava Kalitesi (30g ort.):</strong> EAQI{' '}
              {(briefing.air_quality?.eaqi_avg ?? report.air_quality?.eaqi_avg)} (
              {briefing.air_quality?.status_label || report.air_quality?.status_label})
              {(briefing.air_quality?.pm2_5_avg ?? report.air_quality?.pm2_5_avg) != null
                ? ` · PM2.5: ${briefing.air_quality?.pm2_5_avg ?? report.air_quality?.pm2_5_avg} µg/m³`
                : ''}
              {assessment.air_quality_impact
                ? ` · Genel etki: ${assessment.air_quality_impact.general_pct_label}`
                : ''}
            </div>
          )}
        </div>
      </section>

      <section className="report-accordions" aria-label="Teknik grafikler ve yöntem">
        <div className="report-accordions-head">
          <small>Yöntem & grafikler</small>
          <h2>Teknik döküm.</h2>
        </div>

        <div className="report-accordion-list">
          <details className="report-fold">
            <summary>
              <span>Kategori grafikleri ve güven kapsamı (Çubuklar / Radar)</span>
              <Plus size={16} aria-hidden="true" />
            </summary>
            <div className="report-fold-body">
              <ScoreOverview
                report={report}
                assessment={assessment}
                chartMode={chartMode}
                setChartMode={setChartMode}
                openCategory={openCategory}
              />
            </div>
          </details>

          <ReportMethod
            assessment={assessment}
            date={date}
            openCategory={openCategory}
            rationale={rationale}
            report={report}
            evidence={evidence}
          />
        </div>
      </section>

      <p className="report-footnote">
        Puanlar kaynaklı proje göstergeleridir. Ev seçerken kaynağın tarihini ve binanın kendi koşullarını birlikte değerlendir.
      </p>

      <ReportChat
        key={report.slug}
        slug={report.slug}
        name={report.name}
        district={report.district}
        city={report.city}
        personalProfile={personalProfile}
        externalTrigger={chatTrigger}
      />

      <PersonalSurveyModal
        open={surveyOpen}
        initialProfile={personalProfile}
        onClose={() => setSurveyOpen(false)}
        onSave={handleSavePersonalProfile}
      />

      <CategoryEvidence
        selectedCategoryDef={selectedCategoryDef}
        report={report}
        setActiveCategory={setActiveCategory}
        activeCategoryScore={activeCategoryScore}
        activeCategoryMeta={activeCategoryMeta}
        assessment={assessment}
        activeCategory={activeCategory}
        openCategory={openCategory}
        roomGroups={roomGroups}
        briefing={briefing}
        setRoom={setRoom}
        roomGroup={roomGroup}
        roomPriceExtents={roomPriceExtents}
        validBudget={validBudget}
        activeRoomMedian={activeRoomMedian}
        personalBudgetInput={personalBudgetInput}
        setPersonalBudgetInput={setPersonalBudgetInput}
        personalFitScore={personalFitScore}
        setVenueKind={setVenueKind}
        setSelectedVenue={setSelectedVenue}
        setShowAllFindings={setShowAllFindings}
        venueKind={venueKind}
        venues={venues}
        selectedVenue={selectedVenue}
        showAllFindings={showAllFindings}
        findings={findings}
        archivedNews={archivedNews}
        rationale={rationale}
      />
    </div>
  );
}
