import React, { useState } from 'react';
import { DIFFICULTY_DEFS, SCENE_ASSETS } from '../data/worldData';
import { DifficultyId } from '../types/game';
import {
  formatSavedTime,
  SaveSlotId,
  SaveSlotSummary,
} from '../engine/saveManager';
import { sound } from '../engine/sound';
import { APP_VERSION, forceFreshReload } from '../version';
import {
  Play,
  Plus,
  Save,
  Trash2,
  X,
  Home,
  PictureInPicture2,
  Volume2,
  VolumeX,
  Check,
  RefreshCw,
} from 'lucide-react';

interface MainMenuScreenProps {
  slots: Record<SaveSlotId, SaveSlotSummary | null>;
  lastSlotId: SaveSlotId | null;
  muted: boolean;
  onToggleMute: () => void;
  onContinue: (slotId: SaveSlotId) => void;
  onStartNew: (slotId: SaveSlotId, playerName: string, difficulty: DifficultyId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
}

export const MainMenuScreen: React.FC<MainMenuScreenProps> = ({
  slots,
  lastSlotId,
  muted,
  onToggleMute,
  onContinue,
  onStartNew,
  onDeleteSlot,
}) => {
  const [creatingSlot, setCreatingSlot] = useState<SaveSlotId | null>(null);
  const [nameInput, setNameInput] = useState('Alptekin');
  const [difficultyInput, setDifficultyInput] = useState<DifficultyId>('normal');
  const [confirmDelete, setConfirmDelete] = useState<SaveSlotId | null>(null);

  const lastSlot = lastSlotId ? slots[lastSlotId] : null;

  const handleConfirmNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatingSlot) return;
    const cleanName = nameInput.trim() || 'Alptekin';
    sound.playSave();
    onStartNew(creatingSlot, cleanName, difficultyInput);
    setCreatingSlot(null);
  };

  return (
    <div className="app-viewport">
      <div className="phone-shell title-screen">
        <img src={SCENE_ASSETS.obaScene} alt="Anadolu Sınır Boyu" className="title-bg" />
        <div className="title-gradient" />

        <div className="menu-shell">
          <button
            className={`icon-pill menu-sound-btn ${muted ? 'muted' : ''}`}
            title={muted ? 'Sesi Aç' : 'Sessiz'}
            onClick={onToggleMute}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <div className="menu-hero">
            <div className="title-badge">13. YÜZYIL ANADOLU SINIR BOYU</div>
            <h1 className="title-logo">UÇ BEYİ</h1>
            <p className="menu-tagline">
              Atalarının kadim vasiyetini omuzla: obanı dirilt, Anadolu boylarını birleştir ve kendi Uç Beyliğini ilan et.
            </p>
          </div>

          {/* Quick Continue for last played slot */}
          {lastSlot && (
            <button
              className="btn-primary continue-btn"
              onClick={() => {
                sound.playSave();
                onContinue(lastSlot.slotId);
              }}
            >
              <Play size={17} />
              <div className="cont-text">
                <strong>Devam Et — {lastSlot.playerName}</strong>
                <small>
                  Yuva {lastSlot.slotId} • Gün {lastSlot.day} • {lastSlot.locationName}
                </small>
              </div>
            </button>
          )}

          {/* 3 Save Slots List */}
          <div className="slots-section">
            <div className="slots-heading">
              <span>KAYIT YUVALARI (3 YUVA)</span>
              <small>v{APP_VERSION} • Otomatik Kayıt</small>
            </div>

            {([1, 2, 3] as SaveSlotId[]).map((slotId) => {
              const info = slots[slotId];
              const isCreating = creatingSlot === slotId;
              const isConfirmingDel = confirmDelete === slotId;

              if (isCreating) {
                return (
                  <form key={slotId} className="slot-card creating" onSubmit={handleConfirmNew}>
                    <div className="slot-top">
                      <strong>Yuva {slotId} — Yeni Sefer</strong>
                      <button
                        type="button"
                        className="icon-btn-xs"
                        onClick={() => setCreatingSlot(null)}
                      >
                        ✕
                      </button>
                    </div>
                    <label className="name-label">
                      Beyinin Adı:
                      <input
                        type="text"
                        maxLength={18}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        className="name-input"
                        placeholder="Alptekin"
                        autoFocus
                      />
                    </label>
                    <div className="diff-picker">
                      <span className="diff-label">Zorluk Seçimi:</span>
                      <div className="diff-chips">
                        {(['easy', 'normal', 'hard'] as DifficultyId[]).map((did) => {
                          const d = DIFFICULTY_DEFS[did];
                          return (
                            <button
                              key={did}
                              type="button"
                              className={`wager-chip ${difficultyInput === did ? 'active' : ''}`}
                              onClick={() => {
                                sound.playClick();
                                setDifficultyInput(did);
                              }}
                            >
                              {d.icon} {d.label}
                            </button>
                          );
                        })}
                      </div>
                      <small className="diff-hint">{DIFFICULTY_DEFS[difficultyInput].summary}</small>
                    </div>
                    <button type="submit" className="btn-primary full">
                      Sefere Başla
                    </button>
                  </form>
                );
              }

              if (!info) {
                return (
                  <button
                    key={slotId}
                    className="slot-card empty"
                    onClick={() => {
                      sound.playClick();
                      setConfirmDelete(null);
                      setNameInput(slotId === 1 ? 'Alptekin' : slotId === 2 ? 'Tuğrul' : 'Baybars');
                      setDifficultyInput('normal');
                      setCreatingSlot(slotId);
                    }}
                  >
                    <div className="slot-empty-inner">
                      <Plus size={18} />
                      <div>
                        <strong>Yuva {slotId} — Boş Kayıt Alanı</strong>
                        <small>Dokunarak yeni bir sefer başlat</small>
                      </div>
                    </div>
                  </button>
                );
              }

              return (
                <div key={slotId} className="slot-card filled">
                  <div className="slot-top">
                    <div>
                      <div className="slot-title-row">
                        <span className="slot-num">YUVA {slotId}</span>
                        <strong>{info.playerName}</strong>
                        <span className="slot-rank">{info.rankTitle}</span>
                        {info.difficulty && info.difficulty !== 'normal' && (
                          <span className="slot-rank">
                            {DIFFICULTY_DEFS[info.difficulty].icon} {DIFFICULTY_DEFS[info.difficulty].label}
                          </span>
                        )}
                      </div>
                      <small className="slot-meta">
                        Gün {info.day} {info.seasonIcon} • {info.locationName} • 🪙 {info.akce} • ⚔️ {info.soldierCount}
                      </small>
                    </div>
                    <span className="slot-time">
                      {info.autoSaved ? 'Oto' : 'Kayıt'} • {formatSavedTime(info.savedAt)}
                    </span>
                  </div>

                  <div className="slot-actions">
                    <button
                      className="btn-sm primary slot-play"
                      onClick={() => {
                        sound.playClick();
                        onContinue(slotId);
                      }}
                    >
                      <Play size={13} /> Oyna
                    </button>

                    {isConfirmingDel ? (
                      <div className="del-confirm-row">
                        <button
                          className="btn-sm danger-solid"
                          onClick={() => {
                            sound.playClick();
                            onDeleteSlot(slotId);
                            setConfirmDelete(null);
                          }}
                        >
                          Silmeyi Onayla
                        </button>
                        <button
                          className="btn-sm secondary"
                          onClick={() => setConfirmDelete(null)}
                        >
                          İptal
                        </button>
                      </div>
                    ) : (
                      <button
                        className="btn-sm secondary"
                        onClick={() => {
                          sound.playClick();
                          setConfirmDelete(slotId);
                        }}
                        title="Bu kaydı sil"
                      >
                        <Trash2 size={13} /> Sil
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface InGameMenuModalProps {
  activeSlot: SaveSlotId;
  slots: Record<SaveSlotId, SaveSlotSummary | null>;
  muted: boolean;
  pipMode: boolean;
  onManualSave: (slotId: SaveSlotId) => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onToggleMute: () => void;
  onTogglePip: () => void;
  onSaveAndExit: () => void;
  onClose: () => void;
}

export const InGameMenuModal: React.FC<InGameMenuModalProps> = ({
  activeSlot,
  slots,
  muted,
  pipMode,
  onManualSave,
  onLoadSlot,
  onDeleteSlot,
  onToggleMute,
  onTogglePip,
  onSaveAndExit,
  onClose,
}) => {
  const [justSavedSlot, setJustSavedSlot] = useState<SaveSlotId | null>(null);
  const [confirmDel, setConfirmDel] = useState<SaveSlotId | null>(null);

  const triggerSave = (slotId: SaveSlotId) => {
    sound.playSave();
    onManualSave(slotId);
    setJustSavedSlot(slotId);
    setTimeout(() => setJustSavedSlot(null), 1600);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">OYUN MENÜSÜ • YUVA {activeSlot} • v{APP_VERSION}</div>
            <h2>Kayıt & Ayarlar</h2>
          </div>
          <button className="icon-btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Instant Manual Save + Quick Settings */}
        <button className="btn-primary full" onClick={() => triggerSave(activeSlot)}>
          {justSavedSlot === activeSlot ? (
            <>
              <Check size={16} /> Yuva {activeSlot}’e Kaydedildi!
            </>
          ) : (
            <>
              <Save size={16} /> Şimdi Kaydet (Yuva {activeSlot})
            </>
          )}
        </button>

        <div className="menu-toggles-row">
          <button className={`toggle-tile ${pipMode ? 'active' : ''}`} onClick={onTogglePip}>
            <PictureInPicture2 size={15} />
            <span>PiP Modu: {pipMode ? 'Açık' : 'Kapalı'}</span>
          </button>
          <button className={`toggle-tile ${!muted ? 'active' : ''}`} onClick={onToggleMute}>
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            <span>Ses: {muted ? 'Kapalı' : 'Açık'}</span>
          </button>
        </div>

        <div className="section-label">Tüm Kayıt Yuvaları (Farklı Yuvaya Kaydet / Yükle / Sil)</div>
        <div className="scroll-list">
          {([1, 2, 3] as SaveSlotId[]).map((sid) => {
            const info = slots[sid];
            const isActive = sid === activeSlot;
            return (
              <div key={sid} className={`item-card ${isActive ? 'hero-card' : ''}`}>
                <div className="item-head">
                  <div>
                    <strong>
                      Yuva {sid} {isActive ? '(Aktif)' : ''}
                    </strong>
                    <small>
                      {info
                        ? `${info.playerName} • Gün ${info.day} ${info.seasonIcon} • ${info.locationName}`
                        : 'Boş kayıt yuvası'}
                    </small>
                  </div>
                  {info && <span className="slot-time">{formatSavedTime(info.savedAt)}</span>}
                </div>

                <div className="promo-row">
                  <button className="btn-sm primary" onClick={() => triggerSave(sid)}>
                    <Save size={12} /> {justSavedSlot === sid ? 'Kaydedildi ✓' : 'Buraya Kaydet'}
                  </button>

                  {info && !isActive && (
                    <button
                      className="btn-sm secondary"
                      onClick={() => {
                        sound.playClick();
                        onLoadSlot(sid);
                      }}
                    >
                      <Play size={12} /> Yükle
                    </button>
                  )}

                  {info && (
                    confirmDel === sid ? (
                      <button
                        className="btn-sm danger-solid"
                        onClick={() => {
                          sound.playClick();
                          onDeleteSlot(sid);
                          setConfirmDel(null);
                        }}
                      >
                        Onayla Sil
                      </button>
                    ) : (
                      <button
                        className="btn-sm secondary"
                        onClick={() => {
                          sound.playClick();
                          setConfirmDel(sid);
                        }}
                      >
                        <Trash2 size={12} /> Sil
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="menu-toggles-row">
          <button
            className="btn-secondary"
            onClick={() => {
              onManualSave(activeSlot);
              forceFreshReload();
            }}
          >
            <RefreshCw size={14} /> Güncelle
          </button>
          <button className="btn-secondary" onClick={onSaveAndExit}>
            <Home size={14} /> Ana Ekran
          </button>
        </div>
      </div>
    </div>
  );
};
