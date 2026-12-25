import React from 'react';
import { BookOpen, ChevronLeft, ChevronRight, CheckCircle2, X } from 'lucide-react';
import { sound } from '../engine/sound';

export interface GuideStepDef {
  id: string;
  badge: string;
  title: string;
  body: string;
  tip: string;
}

export const ONBOARDING_STEPS: GuideStepDef[] = [
  {
    id: 'map_move',
    badge: 'HARİTA & SEYAHAT',
    title: 'Yerleşkelere Yürü ve İncele',
    body: 'Haritada gitmek istediğin yerleşkeye dokun, açılan karttan «Yürü» de ve şehre/obaya «İçeri Gir». İlk hedefin Söğüt Şehrinde Subaşı Hasan Bey ile görüşmek.',
    tip: 'Düşman birliklerine dokununca önce «Buraya Yönel» onayı çıkar; güçlü düşmanlar seni kovalar, zayıflar kaçar.',
  },
  {
    id: 'oba_recruit',
    badge: 'OBA & BİRLİK',
    title: 'Asker Topla ve Obanı Büyüt',
    body: 'Kendi obandaki veya şehirlerdeki Asker Ocağı’ndan yiğit topla. Oba Mimarı’ndan Kışla, Demirci ve Ahır kurarak hem birlik kapasiteni hem askerlerinin gücünü artır.',
    tip: 'En sadık ve güçlü erler kendi obandan çıkar. Askerlerin tecrübe dolunca Birlik sekmesinden terfi ettirebilirsin.',
  },
  {
    id: 'battle_basics',
    badge: 'SAVAŞ & KOMUTA',
    title: 'Taktik Seç ve KP Emirlerini Kullan',
    body: 'Savaşa girmeden önce Rütbe Düzeni ve (kitap okuduysan) Özel Hüner seçebilirsin. Çarpışmada Komutan Puanı (KP) doldukça Kalkan Duvarı, Ok Yağmuru ve Hücum emirlerini ver.',
    tip: 'Kalkanın dayanıklılığı darbe aldıkça azalır — zamanlamayı düşmanın hücumuna göre ayarla!',
  },
  {
    id: 'economy_smithy',
    badge: 'EKONOMİ & DEMİRCİ',
    title: 'Pazarda Ticaret, Demircide Geliştirme',
    body: 'Şehir Pazarından ucuz ticaret malı alıp başka şehirde kârla satabilir, silah, zırh ve at alabilirsin. Eşya satışı sadece Pazar ekranından yapılır.',
    tip: 'Zırh ve silahlara artı (+) basma yalnızca kendi obandaki Demirci Ocağı’nda yapılır; Demirci seviyesi arttıkça tavan yükselir.',
  },
  {
    id: 'progression',
    badge: 'YÜKSELİŞ & 3 BÖLGE',
    title: 'Dirliği Koru, Anadolu’ya Açıl',
    body: 'Üstteki Dirlik (moral) savaş gücünü ve vergi gelirini doğrudan etkiler. Yükseliş sekmesinden sonraki rütbenin şartlarını takip et; güçlendikçe Anadolu haritasından İç Bozkır (Orta) ve Kuzey Sınır (Zor) bölgelerine geç!',
    tip: 'Bu rehberi istediğin zaman sağ üstteki Menü (Kayıt & Ayarlar) içinden tekrar açabilirsin.',
  },
];

interface OnboardingGuideProps {
  step: number;
  onChangeStep: (nextStep: number) => void;
  onDismiss: () => void;
}

export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({
  step,
  onChangeStep,
  onDismiss,
}) => {
  const safeStep = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, step));
  const cur = ONBOARDING_STEPS[safeStep];
  const isLast = safeStep === ONBOARDING_STEPS.length - 1;

  return (
    <div className="onboarding-guide-card" role="region" aria-label="Başlangıç Rehberi">
      <div className="og-head">
        <div className="og-badge-row">
          <BookOpen size={13} />
          <span className="og-badge">
            REHBER {safeStep + 1}/{ONBOARDING_STEPS.length} • {cur.badge}
          </span>
        </div>
        <button
          className="og-skip-btn"
          onClick={() => {
            sound.playClick();
            onDismiss();
          }}
          title="Rehberi kapat (istediğin zaman Menü'den tekrar açabilirsin)"
        >
          <span>Atla</span>
          <X size={13} />
        </button>
      </div>

      <strong className="og-title">{cur.title}</strong>
      <p className="og-body">{cur.body}</p>
      <small className="og-tip">💡 {cur.tip}</small>

      <div className="og-footer">
        <div className="og-dots">
          {ONBOARDING_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              className={`og-dot ${idx === safeStep ? 'active' : idx < safeStep ? 'done' : ''}`}
              onClick={() => {
                sound.playClick();
                onChangeStep(idx);
              }}
              aria-label={`Adım ${idx + 1}`}
            />
          ))}
        </div>

        <div className="og-nav">
          {safeStep > 0 && (
            <button
              type="button"
              className="btn-sm secondary"
              onClick={() => {
                sound.playClick();
                onChangeStep(safeStep - 1);
              }}
            >
              <ChevronLeft size={13} /> Geri
            </button>
          )}
          <button
            type="button"
            className="btn-sm primary"
            onClick={() => {
              if (isLast) {
                sound.playSave();
                onDismiss();
              } else {
                sound.playClick();
                onChangeStep(safeStep + 1);
              }
            }}
          >
            {isLast ? (
              <>
                <CheckCircle2 size={13} /> Hazırım!
              </>
            ) : (
              <>
                Sonraki <ChevronRight size={13} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
