import React, { useState } from 'react';
import { Activity, Bus, ShieldCheck, SlidersHorizontal, Users, Wallet } from 'lucide-react';
import { profiles } from '../scoring.mjs';
import { computeDynamicProfileWeights, listActivePersonalChecks } from '../personalProfile.mjs';

const channels = [
  { key: 'rent', label: 'Kira', title: 'Maliyet & Kira', Icon: Wallet },
  { key: 'social', label: 'Yaşam', title: 'Sosyal Yaşam', Icon: Users },
  { key: 'news', label: 'Gündem', title: 'Yerel Gündem', Icon: ShieldCheck },
  { key: 'transport', label: 'Ulaşım', title: 'Ulaşım', Icon: Bus },
  { key: 'hazard', label: 'Deprem', title: 'Deprem Verisi', Icon: Activity },
];

export default function ProfileModule({
  profile,
  onProfile,
  personalProfile = null,
  onOpenSurvey,
}) {
  const [selectedChannel, setChannel] = useState(0);
  const isPersonal = profile === 'personal';
  const label = isPersonal
    ? (personalProfile?.label || 'Sana Özel')
    : (profiles[profile]?.label || profiles.general.label);
  const weights = isPersonal
    ? computeDynamicProfileWeights(personalProfile)
    : (profiles[profile]?.weights || profiles.general.weights);
  const activeChecks = isPersonal ? listActivePersonalChecks(personalProfile) : [];
  const { key, title, Icon } = channels[selectedChannel];

  return (
    <div className="device-stage">
      <section className="device" aria-label="Yaşam profili ve ölçüt ağırlıkları">
        <div className="device-rail">
          <b>MahallEN.</b>
          <span>{isPersonal ? 'M5 · Plus modül' : 'Profil modülü'}</span>
        </div>
        <div className="instrument-display" aria-live="polite">
          <div className="display-info">
            <span>{label} profil</span>
            <Icon size={30} aria-hidden="true" />
            <b>{title}</b>
            <small>Puan ağırlığı</small>
          </div>
          <div className="readout" key={profile + key}><small>%</small>{weights[key]}</div>
        </div>
        <div className="channels" role="group" aria-label="Ölçüt seçimi">
          {channels.map((channel, index) => (
            <button
              key={channel.key}
              type="button"
              className="channel"
              aria-pressed={selectedChannel === index}
              onClick={() => setChannel(index)}
            >
              <span className="dial" aria-hidden="true" style={{ '--turn': `${-112 + weights[channel.key] * 6}deg` }} />
              <span>{channel.label}</span>
            </button>
          ))}
        </div>
        {isPersonal && activeChecks.length > 0 && (
          <div className="mode-plus-scans" aria-label="Aktif kişisel taramalar">
            <span>Taranacaklar</span>
            <p>{activeChecks.slice(0, 5).join(' · ')}</p>
          </div>
        )}
        <div className="mode-row" role="group" aria-label="Yaşam profili">
          {Object.entries(profiles).map(([modeKey, item]) => (
            <button type="button" key={modeKey} aria-pressed={profile === modeKey} onClick={() => onProfile(modeKey)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="mode-plus-row">
          <button
            type="button"
            className="mode-plus-key"
            aria-pressed={isPersonal}
            onClick={() => {
              if (personalProfile) {
                onProfile('personal');
              } else {
                onOpenSurvey?.();
              }
            }}
          >
            <span className="mode-plus-title">Sana Özel</span>
            <span className="mode-plus-meta">
              {personalProfile ? personalProfile.label : 'Profili oluştur'} · Plus
            </span>
          </button>
          {personalProfile && onOpenSurvey && (
            <button
              type="button"
              className="mode-plus-edit"
              onClick={onOpenSurvey}
              title="Kişisel profili düzenle"
              aria-label="Kişisel profili düzenle"
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
