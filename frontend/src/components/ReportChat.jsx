import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Coffee,
  Maximize2,
  MessageCircle,
  Minimize2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { askReport } from '../services/places';
import { profilePayloadForApi } from '../personalProfile.mjs';
import './report-chat.css';

const STARTER_PROMPTS = [
  ['Buralar nasıl, yaşanır mı?', 'Buraların genel havası nasıl, sence burada yaşanır mı?'],
  ['Kiralar ne alemde?', 'Buralarda ev kiraları şu sıralar ne alemde, bütçeyi çok zorluyor mu?'],
  ['Akşam ortamı & mekânlar', 'Akşamları sokaklar hareketli mi, kahve içmeye ya da bir şeyler yemeye nereye gidiyorsun?'],
  ['Ulaşım rahat mı?', 'Sabahları merkeze, okula ya da işe gidip gelmek zor oluyor mu?'],
  ['Gece tekin mi?', 'Gece geç saatte eve dönerken sokaklar tekin mi, mahalle huzurlu mu?'],
  ['En kötü yanı ne?', 'Açık konuşsan, burada yaşamanın en can sıkıcı yanı ne?'],
];

function cleanPlaceName(name) {
  return (name || 'Mahalle').replace(/\s+Mahallesi$/i, '').trim() || 'Mahalle';
}

function cleanMessageText(text) {
  return String(text || '')
    .replace(/\s*\[(?:K\d+|\d+)\]/gi, '')
    .trim();
}

function formatClock(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function loadSavedTurns(storageKey) {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-16) : [];
  } catch {
    return [];
  }
}

export default function ReportChat({
  slug,
  name,
  district,
  city,
  personalProfile = null,
  externalTrigger,
}) {
  const panelId = useId();
  const shortName = useMemo(() => cleanPlaceName(name), [name]);
  const storageKey = `mahallen_local_chat_v2_${slug}`;
  const locationLabel = [district, city].filter(Boolean).join(', ') || 'Mahalle sakini';
  const starterPrompts = useMemo(() => {
    if (!personalProfile) return STARTER_PROMPTS;
    return [
      [
        'Benim profilime uygun mu?',
        'Benim yaşam düzenime ve kriterlerime göre buralar nasıl, neye dikkat etmeliyim?',
      ],
      ...STARTER_PROMPTS.slice(0, 5),
    ];
  }, [personalProfile]);

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState(() => loadSavedTurns(storageKey));
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');

  const request = useRef(null);
  const conversation = useRef(null);
  const launcher = useRef(null);
  const inputRef = useRef(null);
  const handledTriggerId = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    setTurns(loadSavedTurns(storageKey));
  }, [storageKey]);

  useEffect(() => {
    try {
      if (turns.length) {
        sessionStorage.setItem(storageKey, JSON.stringify(turns.slice(-16)));
      } else {
        sessionStorage.removeItem(storageKey);
      }
    } catch {
      /* Ignore sessionStorage quota issues */
    }
  }, [storageKey, turns]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 60);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    const log = conversation.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [open, turns, pending, error]);

  function resizeInput(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }

  function closeChat() {
    setOpen(false);
    launcher.current?.focus();
  }

  function resetChat() {
    request.current?.abort();
    request.current = null;
    setPending('');
    setError('');
    setTurns([]);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      /* noop */
    }
    inputRef.current?.focus();
  }

  async function send(value) {
    const question = value.trim();
    if (!question || request.current) return;

    const controller = new AbortController();
    request.current = controller;
    setDraft('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    setError('');
    setPending(question);
    const sentAt = Date.now();

    try {
      const history = turns.slice(-14).map((t) => ({
        question: t.question,
        answer: cleanMessageText(t.answer).slice(0, 1200),
      }));
      const reply = await askReport(slug, question, history, {
        signal: controller.signal,
        personalProfile: personalProfile ? profilePayloadForApi(personalProfile) : null,
      });
      if (!controller.signal.aborted) {
        setTurns((current) => [
          ...current,
          {
            question,
            answer: cleanMessageText(reply.answer),
            suggestions: Array.isArray(reply.suggestions) ? reply.suggestions : [],
            at: sentAt,
          },
        ]);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setDraft(question);
      setError(
        err instanceof TypeError
          ? 'Şu an bağlantı koptu gibi, tekrar yazar mısın?'
          : err.message
      );
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        setPending('');
        setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);
      }
    }
  }

  useEffect(() => {
    if (!externalTrigger || externalTrigger.id === handledTriggerId.current) return;
    handledTriggerId.current = externalTrigger.id;
    setOpen(true);
    if (externalTrigger.prompt) {
      send(externalTrigger.prompt);
    }
  }, [externalTrigger]);

  const lastSuggestions = turns.length > 0 ? turns[turns.length - 1].suggestions || [] : [];
  const showFollowUps = turns.length > 0 && !pending && !error && !draft.trim() && lastSuggestions.length > 0;

  return (
    <section
      className={`report-chat ${open ? 'is-open' : ''} ${expanded ? 'is-expanded' : ''}`}
      aria-label={`${shortName} yerlisiyle sohbet`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) closeChat();
      }}
    >
      <button
        className="report-chat-toggle"
        type="button"
        ref={launcher}
        aria-label={open ? 'Sohbeti kapat' : `${shortName} yerlisiyle mesajlaş`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? (
          <X size={22} aria-hidden="true" />
        ) : (
          <>
            <span className="report-chat-toggle-badge" aria-hidden="true">
              <MessageCircle size={19} />
              <i className="report-chat-live-dot" />
            </span>
            <span className="report-chat-toggle-text">
              <strong>{shortName} yerlisine sor</strong>
              <small>DURAK HATTI // ÇEVRİMİÇİ</small>
            </span>
          </>
        )}
      </button>

      <div id={panelId} className="report-chat-window" hidden={!open}>
        {open && (
          <div className="report-chat-panel">
            <header className="report-chat-header">
              <span className="report-chat-avatar" aria-hidden="true">
                <Coffee size={18} />
                <i className="report-chat-avatar-dot" />
              </span>
              <div className="report-chat-identity">
                <h2>{shortName} Yerlisi</h2>
                <p>
                  {locationLabel}
                  {personalProfile ? ` · ${personalProfile.label || 'Kişisel profil'}` : ' // DURAK SOHBETİ'}
                </p>
              </div>
              <div className="report-chat-actions">
                {turns.length > 0 && (
                  <button
                    className="report-chat-icon-btn"
                    type="button"
                    title="Sohbeti baştan başlat"
                    aria-label="Sohbeti sıfırla"
                    onClick={resetChat}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                  </button>
                )}
                <button
                  className="report-chat-icon-btn report-chat-expand-btn"
                  type="button"
                  title={expanded ? 'Pencereyi küçült' : 'Pencereyi genişlet'}
                  aria-label={expanded ? 'Pencereyi küçült' : 'Pencereyi genişlet'}
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
                </button>
                <button
                  className="report-chat-icon-btn"
                  type="button"
                  title="Sohbeti kapat"
                  aria-label="Sohbet penceresini kapat"
                  onClick={closeChat}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="report-chat-log" ref={conversation} role="log" aria-label="Mahalle sohbeti">
              <div className="report-chat-day-note">
                <Sparkles size={12} aria-hidden="true" />
                <span>REFERANSSIZ · KOMŞUNLA MESAJLAŞIR GİBİ SOR</span>
              </div>

              <div className="report-chat-answer">
                <p>
                  Selam! Ben yıllardır {shortName} tarafındayım. Buralara taşınmayı mı düşünüyorsun, yoksa mahallenin havasını mı merak ettin?
                </p>
                <p>
                  Kiralar, sokakların akşam hali, ulaşım, nerede ne yenir… Aklına ne gelirse çekinmeden yaz, muhabbet edelim.
                </p>
              </div>

              {turns.map((turn, index) => {
                const paragraphs = cleanMessageText(turn.answer)
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean);
                const timeLabel = formatClock(turn.at);
                return (
                  <React.Fragment key={index}>
                    <div className="report-chat-question">
                      <span className="sr-only">Sen: </span>
                      <p>{turn.question}</p>
                      {timeLabel && <time>{timeLabel}</time>}
                    </div>
                    <div className="report-chat-answer">
                      <span className="sr-only">{shortName} yerlisi: </span>
                      {paragraphs.map((para, pIdx) => (
                        <p key={pIdx}>{para}</p>
                      ))}
                      {timeLabel && <time>{timeLabel}</time>}
                    </div>
                  </React.Fragment>
                );
              })}

              {pending && (
                <>
                  <div className="report-chat-question">
                    <span className="sr-only">Sen: </span>
                    <p>{pending}</p>
                  </div>
                  <div className="report-chat-answer report-chat-pending" role="status">
                    <span className="report-chat-typing-label">{shortName} yerlisi yazıyor</span>
                    <span className="report-chat-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="report-chat-composer">
              {!turns.length && !pending && !error && !draft.trim() && (
                <div className="report-chat-prompts" role="group" aria-label="Sohbet başlangıçları">
                  {starterPrompts.map(([label, promptText]) => (
                    <button key={label} type="button" onClick={() => send(promptText)}>
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {showFollowUps && (
                <div className="report-chat-prompts is-followup" role="group" aria-label="Devam soruları">
                  {lastSuggestions.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => send(suggestion)}>
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}

              {error && (
                <div className="report-chat-retry">
                  <p className="report-chat-error" role="alert">
                    {error}
                  </p>
                  <button type="button" onClick={() => send(draft)}>
                    Tekrar gönder
                  </button>
                </div>
              )}

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  send(draft);
                }}
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  aria-label={`${shortName} yerlisine mesajın`}
                  placeholder={`${shortName} yerlisine bir şey sor…`}
                  maxLength={600}
                  readOnly={Boolean(pending)}
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setError('');
                    resizeInput(event.target);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      send(draft);
                    }
                  }}
                />
                <button type="submit" aria-label="Gönder" disabled={!draft.trim() || Boolean(pending)}>
                  <ArrowUp size={19} aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
