import React, { useEffect, useState } from 'react';
import { DIFFICULTY_DEFS, SCENE_ASSETS } from '../data/worldData';
import { DifficultyId, GameState } from '../types/game';
import {
  exportSlotBackupCode,
  exportStateBackupCode,
  formatSavedTime,
  importBackupCodeToSlot,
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
  BookOpen,
  Copy,
  Download,
  Upload,
  Music,
  Swords,
  SlidersHorizontal,
  FolderOpen,
  Cloud,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { AkceIcon, SwordIcon } from './MedievalIcons';
import { CloudSyncPanel } from './CloudSyncPanel';

interface MainMenuScreenProps {
  slots: Record<SaveSlotId, SaveSlotSummary | null>;
  lastSlotId: SaveSlotId | null;
  muted: boolean;
  cloudUser: User | null;
  cloudSyncing: boolean;
  onToggleMute: () => void;
  onContinue: (slotId: SaveSlotId) => void;
  onStartNew: (
    slotId: SaveSlotId,
    playerName: string,
    difficulty: DifficultyId,
    withTutorial: boolean
  ) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onImportComplete: (slotId: SaveSlotId, summary: SaveSlotSummary) => void;
  onCloudSynced: (slots: Record<SaveSlotId, SaveSlotSummary | null>, message: string) => void;
}

export const MainMenuScreen: React.FC<MainMenuScreenProps> = ({
  slots,
  lastSlotId,
  muted,
  cloudUser,
  cloudSyncing,
  onToggleMute,
  onContinue,
  onStartNew,
  onDeleteSlot,
  onImportComplete,
  onCloudSynced,
}) => {
  const [creatingSlot, setCreatingSlot] = useState<SaveSlotId | null>(null);
  const [nameInput, setNameInput] = useState('Alptekin');
  const [difficultyInput, setDifficultyInput] = useState<DifficultyId>('normal');
  const [withTutorialInput, setWithTutorialInput] = useState<boolean>(true);
  const [confirmDelete, setConfirmDelete] = useState<SaveSlotId | null>(null);
  const [slotsModalOpen, setSlotsModalOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [importSlot, setImportSlot] = useState<SaveSlotId>(1);
  const [importText, setImportText] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(sound.autoplayBlocked);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [musicVolPct, setMusicVolPct] = useState(() => Math.round(sound.musicVolume * 100));
  const [sfxVolPct, setSfxVolPct] = useState(() => Math.round(sound.sfxVolume * 100));

  useEffect(() => {
    setAutoplayBlocked(sound.autoplayBlocked);
    return sound.onAutoplayChange(() => setAutoplayBlocked(sound.autoplayBlocked));
  }, []);

  useEffect(() => {
    return sound.onVolumeChange(() => {
      setMusicVolPct(Math.round(sound.musicVolume * 100));
      setSfxVolPct(Math.round(sound.sfxVolume * 100));
    });
  }, []);

  const lastSlot = lastSlotId ? slots[lastSlotId] : null;
  const filledSlotCount = ([1, 2, 3] as SaveSlotId[]).filter((sid) => Boolean(slots[sid])).length;

  const openNewCampaignInSlot = (slotId: SaveSlotId) => {
    sound.playClick();
    setConfirmDelete(null);
    setNameInput(slotId === 1 ? 'Alptekin' : slotId === 2 ? 'Tuğrul' : 'Baybars');
    setDifficultyInput('normal');
    setCreatingSlot(slotId);
    setSlotsModalOpen(true);
  };

  const handleConfirmNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatingSlot) return;
    const cleanName = nameInput.trim() || 'Alptekin';
    sound.playSave();
    onStartNew(creatingSlot, cleanName, difficultyInput, withTutorialInput);
    setCreatingSlot(null);
    setSlotsModalOpen(false);
  };

  const handleImportCode = () => {
    const res = importBackupCodeToSlot(importSlot, importText);
    if (!res.ok) {
      sound.playClick();
      setBackupMsg({ text: res.error, tone: 'err' });
      return;
    }
    sound.playSave();
    setImportText('');
    setBackupMsg({
      text: `✓ ${res.summary.playerName} (Gün ${res.summary.day}) Yuva ${importSlot}’e aktarıldı!`,
      tone: 'ok',
    });
    onImportComplete(importSlot, res.summary);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const res = importBackupCodeToSlot(importSlot, content);
      if (!res.ok) {
        setBackupMsg({ text: res.error, tone: 'err' });
      } else {
        sound.playSave();
        setBackupMsg({
          text: `✓ Dosyadan ${res.summary.playerName} (Gün ${res.summary.day}) Yuva ${importSlot}’e yüklendi!`,
          tone: 'ok',
        });
        onImportComplete(importSlot, res.summary);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="app-viewport">
      <div className="phone-shell title-screen">
        <img src={SCENE_ASSETS.obaScene} alt="Anadolu Sınır Boyu" className="title-bg" />
        <div className="title-gradient" />

        <div className="menu-shell">
          {!muted && autoplayBlocked && (
            <button
              type="button"
              className="menu-unlock-music-pill"
              onClick={() => {
                sound.unlockAndPlay();
              }}
            >
              <Music size={13} /> Müziği Başlat
            </button>
          )}
          <button
            type="button"
            className={`icon-pill menu-mixer-btn ${mixerOpen ? 'active' : ''}`}
            title="Ses Seviyesi Ayarları"
            onClick={() => {
              sound.playClick();
              setMixerOpen((v) => !v);
            }}
          >
            <SlidersHorizontal size={15} />
          </button>
          <button
            className={`icon-pill menu-sound-btn ${muted ? 'muted' : ''}`}
            title={muted ? 'Sesi Aç' : 'Sessiz'}
            onClick={onToggleMute}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          {mixerOpen && (
            <div className="menu-audio-popover" onClick={(e) => e.stopPropagation()}>
              <div className="menu-audio-popover-head">
                <span>🎵 Ses Seviyeleri</span>
                <button
                  type="button"
                  className="icon-btn-xs"
                  onClick={() => setMixerOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="audio-slider-row">
                <div className="audio-slider-label">
                  <span><Music size={13} /> Müzik</span>
                  <strong>{muted ? '0%' : `${musicVolPct}%`}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={muted ? 0 : musicVolPct}
                  className="audio-range"
                  style={{ '--pct': `${muted ? 0 : musicVolPct}%` } as React.CSSProperties}
                  onChange={(e) => {
                    const nextPct = Number(e.target.value);
                    if (muted && nextPct > 0) onToggleMute();
                    sound.setMusicVolume(nextPct / 100);
                    setMusicVolPct(nextPct);
                  }}
                />
              </div>
              <div className="audio-slider-row">
                <div className="audio-slider-label">
                  <span><Swords size={13} /> Efekt</span>
                  <strong>{muted ? '0%' : `${sfxVolPct}%`}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={muted ? 0 : sfxVolPct}
                  className="audio-range"
                  style={{ '--pct': `${muted ? 0 : sfxVolPct}%` } as React.CSSProperties}
                  onChange={(e) => {
                    const nextPct = Number(e.target.value);
                    if (muted && nextPct > 0) onToggleMute();
                    sound.setSfxVolume(nextPct / 100);
                    setSfxVolPct(nextPct);
                  }}
                  onPointerUp={() => {
                    if (!muted && sound.sfxVolume > 0.02) sound.playClick();
                  }}
                />
              </div>
            </div>
          )}
          <div className="menu-hero cover-hero">
            <div className="title-badge">13. YÜZYIL ANADOLU</div>
            <h1 className="title-logo cover-logo">SANCAK BEYİ</h1>
            <div className="cover-divider" aria-hidden="true">
              <span className="cover-divider-line" />
              <span className="cover-divider-diamond" />
              <span className="cover-divider-line" />
            </div>
            <p className="menu-tagline cover-tagline">
              Obanı dirilt, Anadolu’yu birleştir, sancağını dik.
            </p>
          </div>

          <div className="cover-bottom-dock">
            {lastSlot ? (
              <button
                className="btn-primary continue-btn cover-primary-btn"
                onClick={() => {
                  sound.playSave();
                  onContinue(lastSlot.slotId);
                }}
              >
                <span className="cover-play-badge">
                  <Play size={16} fill="currentColor" />
                </span>
                <div className="cont-text">
                  <strong>Devam Et — {lastSlot.playerName}</strong>
                  <small>
                    {lastSlot.rankTitle} • Gün {lastSlot.day} {lastSlot.seasonIcon} • {lastSlot.locationName}
                  </small>
                </div>
              </button>
            ) : (
              <button
                className="btn-primary continue-btn cover-primary-btn"
                onClick={() => openNewCampaignInSlot(1)}
              >
                <span className="cover-play-badge">
                  <Swords size={17} />
                </span>
                <div className="cont-text">
                  <strong>Yeni Sefer Başlat</strong>
                  <small>Anadolu sınır boyunda kendi destanını yaz</small>
                </div>
              </button>
            )}

            <button
              type="button"
              className="cover-secondary-btn"
              onClick={() => {
                sound.playClick();
                setCreatingSlot(null);
                setConfirmDelete(null);
                setSlotsModalOpen(true);
              }}
            >
              <FolderOpen size={16} />
              <span>Kayıt Yuvaları &amp; Yeni Sefer</span>
              <small className="cover-pill-count">{filledSlotCount}/3</small>
            </button>

            <div className="cover-utility-row">
              <button
                type="button"
                className={`cover-utility-btn ${cloudUser ? 'connected' : ''}`}
                onClick={() => {
                  sound.playClick();
                  setBackupMsg(null);
                  setCloudModalOpen(true);
                }}
              >
                {cloudUser ? <span className="cloud-status-dot" /> : <Cloud size={14} />}
                <span>{cloudUser ? 'Bulut Bağlı' : 'Bulut & Yedek'}</span>
              </button>
              <button
                type="button"
                className="cover-utility-btn"
                onClick={() => {
                  sound.playClick();
                  setMixerOpen((v) => !v);
                }}
              >
                <SlidersHorizontal size={14} />
                <span>Ses Ayarları</span>
              </button>
            </div>

            <div className="legal-footer-links cover-legal-footer">
              <span>v{APP_VERSION}</span>
              <span>•</span>
              <a href="./privacy.html" target="_blank" rel="noopener noreferrer">
                Gizlilik Politikası
              </a>
              <span>•</span>
              <a href="./account-deletion.html" target="_blank" rel="noopener noreferrer">
                Hesap &amp; Veri Silme
              </a>
            </div>
          </div>
        </div>

        {/* Clean Save Slots & New Campaign Modal */}
        {slotsModalOpen && (
          <div className="modal-backdrop" onClick={() => setSlotsModalOpen(false)}>
            <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-header">
                <div>
                  <div className="eyebrow">SEFER KAYITLARI • OTOMATİK KAYIT</div>
                  <h2>Kayıt Yuvaları (3 Yuva)</h2>
                </div>
                <button
                  type="button"
                  className="icon-btn-sm"
                  onClick={() => {
                    sound.playClick();
                    setSlotsModalOpen(false);
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="slots-section">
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
                        <div className="diff-picker">
                          <span className="diff-label">Başlangıç Rehberi (Opsiyonel):</span>
                          <div className="diff-chips">
                            <button
                              type="button"
                              className={`wager-chip ${withTutorialInput ? 'active' : ''}`}
                              onClick={() => {
                                sound.playClick();
                                setWithTutorialInput(true);
                              }}
                            >
                              📖 Rehber Açık
                            </button>
                            <button
                              type="button"
                              className={`wager-chip ${!withTutorialInput ? 'active' : ''}`}
                              onClick={() => {
                                sound.playClick();
                                setWithTutorialInput(false);
                              }}
                            >
                              ⚡ Direkt Başla
                            </button>
                          </div>
                          <small className="diff-hint">
                            {withTutorialInput
                              ? '5 adımlı kısa ipucu kartı çıkar; istediğin an kapatabilirsin.'
                              : 'Rehber olmadan direkt oyuna girersin (Menü’den istediğin zaman açılabilir).'}
                          </small>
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
                        type="button"
                        className="slot-card empty"
                        onClick={() => openNewCampaignInSlot(slotId)}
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
                            Gün {info.day} {info.seasonIcon} • {info.locationName} • <AkceIcon size={12} /> {info.akce} • <SwordIcon size={12} /> {info.soldierCount}
                          </small>
                        </div>
                        <span className="slot-time">
                          {info.autoSaved ? 'Oto' : 'Kayıt'} • {formatSavedTime(info.savedAt)}
                        </span>
                      </div>

                      <div className="slot-actions">
                        <button
                          type="button"
                          className="btn-sm primary slot-play"
                          onClick={() => {
                            sound.playClick();
                            setSlotsModalOpen(false);
                            onContinue(slotId);
                          }}
                        >
                          <Play size={13} /> Oyna
                        </button>

                        {isConfirmingDel ? (
                          <div className="del-confirm-row">
                            <button
                              type="button"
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
                              type="button"
                              className="btn-sm secondary"
                              onClick={() => setConfirmDelete(null)}
                            >
                              İptal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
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
        )}

        {/* Clean Cloud Sync & Portable Backup Modal */}
        {cloudModalOpen && (
          <div className="modal-backdrop" onClick={() => setCloudModalOpen(false)}>
            <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-header">
                <div>
                  <div className="eyebrow">CİHAZLAR ARASI EŞİTLEME</div>
                  <h2>Bulut Kayıt &amp; Yedek</h2>
                </div>
                <button
                  type="button"
                  className="icon-btn-sm"
                  onClick={() => {
                    sound.playClick();
                    setCloudModalOpen(false);
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              <CloudSyncPanel
                user={cloudUser}
                syncing={cloudSyncing}
                defaultOpen
                onSyncComplete={onCloudSynced}
              />

              <div className="backup-panel">
                <button
                  type="button"
                  className="backup-toggle-btn"
                  onClick={() => {
                    sound.playClick();
                    setBackupOpen((v) => !v);
                    setBackupMsg(null);
                  }}
                >
                  <Upload size={14} />
                  <span>Yedek Kodu / Dosya ile Kayıt Aktar</span>
                  <small>{backupOpen ? '▲' : '▼'}</small>
                </button>

                {backupOpen && (
                  <div className="backup-body">
                    <div className="backup-slot-row">
                      <span>Hedef Yuva:</span>
                      {([1, 2, 3] as SaveSlotId[]).map((sid) => (
                        <button
                          key={sid}
                          type="button"
                          className={`wager-chip ${importSlot === sid ? 'active' : ''}`}
                          onClick={() => {
                            sound.playClick();
                            setImportSlot(sid);
                          }}
                        >
                          Yuva {sid}
                        </button>
                      ))}
                    </div>
                    <textarea
                      className="backup-textarea"
                      rows={2}
                      placeholder="UCBEYI1:... yedek kodunu buraya yapıştır"
                      value={importText}
                      onChange={(e) => setImportText(e.target.value)}
                    />
                    <div className="promo-row">
                      <button type="button" className="btn-sm primary" onClick={handleImportCode}>
                        <Upload size={12} /> Kodu Yükle
                      </button>
                      <label className="btn-sm secondary file-upload-label">
                        <Download size={12} /> Dosyadan Seç
                        <input type="file" accept=".json,.txt" onChange={handleImportFile} hidden />
                      </label>
                    </div>
                    {backupMsg && (
                      <small className={`backup-msg ${backupMsg.tone}`}>{backupMsg.text}</small>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface InGameMenuModalProps {
  activeSlot: SaveSlotId;
  slots: Record<SaveSlotId, SaveSlotSummary | null>;
  currentState: GameState;
  muted: boolean;
  musicMuted: boolean;
  sfxMuted: boolean;
  pipMode: boolean;
  tutorialActive: boolean;
  cloudUser: User | null;
  cloudSyncing: boolean;
  onManualSave: (slotId: SaveSlotId) => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onImportComplete: (slotId: SaveSlotId, summary: SaveSlotSummary) => void;
  onCloudSynced: (slots: Record<SaveSlotId, SaveSlotSummary | null>, message: string) => void;
  onToggleTutorial: () => void;
  onToggleMute: () => void;
  onToggleMusicMute: () => void;
  onToggleSfxMute: () => void;
  onTogglePip: () => void;
  onSaveAndExit: () => void;
  onClose: () => void;
}

export const InGameMenuModal: React.FC<InGameMenuModalProps> = ({
  activeSlot,
  slots,
  currentState,
  muted,
  musicMuted,
  sfxMuted,
  pipMode,
  tutorialActive,
  cloudUser,
  cloudSyncing,
  onManualSave,
  onLoadSlot,
  onDeleteSlot,
  onImportComplete,
  onCloudSynced,
  onToggleTutorial,
  onToggleMute,
  onToggleMusicMute,
  onToggleSfxMute,
  onTogglePip,
  onSaveAndExit,
  onClose,
}) => {
  const [justSavedSlot, setJustSavedSlot] = useState<SaveSlotId | null>(null);
  const [confirmDel, setConfirmDel] = useState<SaveSlotId | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [importSlot, setImportSlot] = useState<SaveSlotId>(activeSlot);
  const [importText, setImportText] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(sound.autoplayBlocked);
  const [musicVolPct, setMusicVolPct] = useState(() => Math.round(sound.musicVolume * 100));
  const [sfxVolPct, setSfxVolPct] = useState(() => Math.round(sound.sfxVolume * 100));

  useEffect(() => {
    setAutoplayBlocked(sound.autoplayBlocked);
    return sound.onAutoplayChange(() => setAutoplayBlocked(sound.autoplayBlocked));
  }, []);

  useEffect(() => {
    return sound.onVolumeChange(() => {
      setMusicVolPct(Math.round(sound.musicVolume * 100));
      setSfxVolPct(Math.round(sound.sfxVolume * 100));
    });
  }, []);

  const triggerSave = (slotId: SaveSlotId) => {
    sound.playSave();
    onManualSave(slotId);
    setJustSavedSlot(slotId);
    setTimeout(() => setJustSavedSlot(null), 1600);
  };

  const handleCopyBackup = async () => {
    try {
      const code = exportStateBackupCode(currentState);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement('textarea');
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      sound.playSave();
      setBackupMsg({
        text: `✓ Yuva ${activeSlot} yedek kodu kopyalandı! Notlarına veya başka cihaza yapıştırıp saklayabilirsin.`,
        tone: 'ok',
      });
    } catch {
      setBackupMsg({
        text: 'Panoya kopyalanamadı — «Dosya İndir» seçeneğini kullanabilirsin.',
        tone: 'err',
      });
    }
  };

  const handleDownloadBackup = () => {
    try {
      const code = exportSlotBackupCode(activeSlot) || exportStateBackupCode(currentState);
      const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sancak-beyi-yuva${activeSlot}-gun${currentState.day}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      sound.playSave();
      setBackupMsg({
        text: `✓ Yedek dosyası indirildi (sancak-beyi-yuva${activeSlot}-gun${currentState.day}.txt).`,
        tone: 'ok',
      });
    } catch {
      setBackupMsg({ text: 'Dosya indirilemedi.', tone: 'err' });
    }
  };

  const handleRestoreCode = () => {
    const res = importBackupCodeToSlot(importSlot, importText);
    if (!res.ok) {
      sound.playClick();
      setBackupMsg({ text: res.error, tone: 'err' });
      return;
    }
    sound.playSave();
    setImportText('');
    setBackupMsg({
      text: `✓ ${res.summary.playerName} (Gün ${res.summary.day}) Yuva ${importSlot}’e yüklendi!`,
      tone: 'ok',
    });
    onImportComplete(importSlot, res.summary);
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupCodeToSlot(importSlot, String(reader.result || ''));
      if (!res.ok) {
        setBackupMsg({ text: res.error, tone: 'err' });
      } else {
        sound.playSave();
        setBackupMsg({
          text: `✓ Dosyadan ${res.summary.playerName} Yuva ${importSlot}’e aktarıldı!`,
          tone: 'ok',
        });
        onImportComplete(importSlot, res.summary);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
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
          <button
            className={`toggle-tile ${!muted && !musicMuted ? 'active' : ''}`}
            onClick={() => {
              sound.playClick();
              onToggleMusicMute();
            }}
          >
            <Music size={15} />
            <span>Müzik: {!muted && !musicMuted ? 'Açık' : 'Kapalı'}</span>
          </button>
          <button
            className={`toggle-tile ${!muted && !sfxMuted ? 'active' : ''}`}
            onClick={() => {
              onToggleSfxMute();
            }}
          >
            <Swords size={15} />
            <span>Efekt: {!muted && !sfxMuted ? 'Açık' : 'Kapalı'}</span>
          </button>
        </div>

        {/* Real-Time Music & SFX Volume Sliders */}
        <div className="audio-mixer-card">
          <div className="audio-slider-row">
            <div className="audio-slider-label">
              <span><Music size={13} /> Müzik Sesi</span>
              <strong>{muted || musicMuted ? '0%' : `${musicVolPct}%`}</strong>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={muted || musicMuted ? 0 : musicVolPct}
              className="audio-range"
              style={{ '--pct': `${muted || musicMuted ? 0 : musicVolPct}%` } as React.CSSProperties}
              onChange={(e) => {
                const nextPct = Number(e.target.value);
                if ((muted || musicMuted) && nextPct > 0) {
                  onToggleMusicMute();
                }
                sound.setMusicVolume(nextPct / 100);
                setMusicVolPct(nextPct);
              }}
            />
          </div>
          <div className="audio-slider-row">
            <div className="audio-slider-label">
              <span><Swords size={13} /> Efekt Sesi</span>
              <strong>{muted || sfxMuted ? '0%' : `${sfxVolPct}%`}</strong>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={muted || sfxMuted ? 0 : sfxVolPct}
              className="audio-range"
              style={{ '--pct': `${muted || sfxMuted ? 0 : sfxVolPct}%` } as React.CSSProperties}
              onChange={(e) => {
                const nextPct = Number(e.target.value);
                if ((muted || sfxMuted) && nextPct > 0) {
                  onToggleSfxMute();
                }
                sound.setSfxVolume(nextPct / 100);
                setSfxVolPct(nextPct);
              }}
              onPointerUp={() => {
                if (!muted && !sfxMuted && sound.sfxVolume > 0.02) sound.playClick();
              }}
            />
          </div>
        </div>

        <div className="menu-toggles-row">
          <button className={`toggle-tile ${pipMode ? 'active' : ''}`} onClick={onTogglePip}>
            <PictureInPicture2 size={15} />
            <span>PiP: {pipMode ? 'Açık' : 'Kapalı'}</span>
          </button>
          <button className={`toggle-tile ${!muted ? 'active' : ''}`} onClick={onToggleMute}>
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            <span>Tüm Ses: {muted ? 'Kapalı' : 'Açık'}</span>
          </button>
          <button
            className={`toggle-tile ${tutorialActive ? 'active' : ''}`}
            onClick={() => {
              sound.playClick();
              onToggleTutorial();
            }}
          >
            <BookOpen size={15} />
            <span>Rehber: {tutorialActive ? 'Açık' : 'Kapalı'}</span>
          </button>
        </div>

        {/* Optional Cloud Save & Account Sync */}
        <CloudSyncPanel
          user={cloudUser}
          syncing={cloudSyncing}
          compact
          onSyncComplete={onCloudSynced}
        />

        {/* Portable Save Backup & Restore */}
        <div className="backup-panel in-game">
          <button
            type="button"
            className="backup-toggle-btn"
            onClick={() => {
              sound.playClick();
              setBackupOpen((v) => !v);
              setBackupMsg(null);
            }}
          >
            <Copy size={14} />
            <span>Kayıt Yedekle / Başka Cihaza Aktar</span>
            <small>{backupOpen ? '▲' : '▼'}</small>
          </button>
          {backupOpen && (
            <div className="backup-body">
              <div className="promo-row">
                <button type="button" className="btn-sm primary" onClick={handleCopyBackup}>
                  <Copy size={12} /> Kodu Kopyala
                </button>
                <button type="button" className="btn-sm secondary" onClick={handleDownloadBackup}>
                  <Download size={12} /> Dosya İndir
                </button>
              </div>
              <div className="backup-divider" />
              <div className="backup-slot-row">
                <span>Yedekten Yükle →</span>
                {([1, 2, 3] as SaveSlotId[]).map((sid) => (
                  <button
                    key={sid}
                    type="button"
                    className={`wager-chip ${importSlot === sid ? 'active' : ''}`}
                    onClick={() => {
                      sound.playClick();
                      setImportSlot(sid);
                    }}
                  >
                    Yuva {sid}
                  </button>
                ))}
              </div>
              <textarea
                className="backup-textarea"
                rows={2}
                placeholder="UCBEYI1:... yedek kodunu yapıştır"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
              <div className="promo-row">
                <button type="button" className="btn-sm primary" onClick={handleRestoreCode}>
                  <Upload size={12} /> Kodu Yükle
                </button>
                <label className="btn-sm secondary file-upload-label">
                  <Upload size={12} /> Dosyadan Yükle
                  <input type="file" accept=".json,.txt" onChange={handleRestoreFile} hidden />
                </label>
              </div>
              {backupMsg && <small className={`backup-msg ${backupMsg.tone}`}>{backupMsg.text}</small>}
            </div>
          )}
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

        <div className="legal-footer-links in-game">
          <a href="./privacy.html" target="_blank" rel="noopener noreferrer">
            Gizlilik Politikası
          </a>
          <span>•</span>
          <a href="./account-deletion.html" target="_blank" rel="noopener noreferrer">
            Hesap &amp; Veri Silme
          </a>
        </div>
      </div>
    </div>
  );
};
