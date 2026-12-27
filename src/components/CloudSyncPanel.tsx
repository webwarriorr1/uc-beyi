import React, { useState } from 'react';
import { User } from '@supabase/supabase-js';
import { Cloud, CloudOff, LogIn, LogOut, RefreshCw, Shield, Trash2, UserPlus } from 'lucide-react';
import {
  deleteCloudAccount,
  signInWithEmail,
  signOutCloud,
  signUpWithEmail,
  syncAllSlotsWithCloud,
} from '../engine/cloudSave';
import { SaveSlotId, SaveSlotSummary } from '../engine/saveManager';
import { sound } from '../engine/sound';

interface CloudSyncPanelProps {
  user: User | null;
  syncing: boolean;
  compact?: boolean;
  defaultOpen?: boolean;
  onSyncComplete: (slots: Record<SaveSlotId, SaveSlotSummary | null>, message: string) => void;
  onSignedOut?: () => void;
}

export const CloudSyncPanel: React.FC<CloudSyncPanelProps> = ({
  user,
  syncing: externalSyncing,
  compact = false,
  defaultOpen = false,
  onSyncComplete,
  onSignedOut,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const isBusy = busy || externalSyncing;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setBusy(true);
    setMsg(null);
    sound.playClick();

    const res =
      mode === 'signup'
        ? await signUpWithEmail(email, password)
        : await signInWithEmail(email, password);

    if (!res.ok) {
      setMsg({ text: res.message, tone: 'err' });
      setBusy(false);
      return;
    }

    if (res.needsEmailConfirm) {
      sound.playSave();
      setMsg({ text: res.message, tone: 'ok' });
      setPassword('');
      setMode('signin');
      setBusy(false);
      return;
    }

    sound.playSave();
    setPassword('');
    const syncRes = await syncAllSlotsWithCloud();
    setMsg({ text: syncRes.message, tone: syncRes.ok ? 'ok' : 'err' });
    if (syncRes.ok) {
      onSyncComplete(syncRes.slots, syncRes.message);
    }
    setBusy(false);
  };

  const handleManualSync = async () => {
    if (isBusy) return;
    setBusy(true);
    setMsg(null);
    sound.playClick();
    const res = await syncAllSlotsWithCloud();
    if (res.ok) {
      sound.playSave();
      onSyncComplete(res.slots, res.message);
    }
    setMsg({ text: res.message, tone: res.ok ? 'ok' : 'err' });
    setBusy(false);
  };

  const handleSignOut = async () => {
    if (isBusy) return;
    setBusy(true);
    setConfirmDeleteAccount(false);
    sound.playClick();
    await signOutCloud();
    setMsg({ text: 'Hesaptan çıkıldı. Yerel kayıtların cihazında güvende.', tone: 'ok' });
    onSignedOut?.();
    setBusy(false);
  };

  const handleDeleteAccount = async () => {
    if (isBusy) return;
    setBusy(true);
    setMsg(null);
    sound.playClick();
    const res = await deleteCloudAccount();
    setConfirmDeleteAccount(false);
    setMsg({ text: res.message, tone: res.ok ? 'ok' : 'err' });
    if (res.ok) {
      onSignedOut?.();
    }
    setBusy(false);
  };

  return (
    <div className={`backup-panel cloud-panel ${compact ? 'in-game' : ''} ${user ? 'connected' : ''}`}>
      <button
        type="button"
        className="backup-toggle-btn cloud-toggle-btn"
        onClick={() => {
          sound.playClick();
          setOpen((v) => !v);
          setConfirmDeleteAccount(false);
        }}
      >
        {user ? <Cloud size={14} className="cloud-icon-on" /> : <CloudOff size={14} />}
        <span className="cloud-toggle-label">
          {user ? (
            <>
              <span className="cloud-status-dot" />
              Bulut Bağlı • {user.email}
            </>
          ) : (
            'Bulut Kayıt & Hesapla Giriş (Opsiyonel)'
          )}
        </span>
        <small>{open ? '▲' : '▼'}</small>
      </button>

      {open && (
        <div className="backup-body cloud-body">
          {user ? (
            <>
              <div className="cloud-account-row">
                <div>
                  <strong>☁️ {user.email}</strong>
                  <small>3 kayıt yuvan otomatik olarak bulutla eşitlenir.</small>
                </div>
              </div>
              <div className="promo-row">
                <button
                  type="button"
                  className="btn-sm primary"
                  disabled={isBusy}
                  onClick={handleManualSync}
                >
                  <RefreshCw size={12} className={isBusy ? 'spin-icon' : ''} />
                  {isBusy ? 'Eşitleniyor...' : 'Şimdi Bulutla Eşitle'}
                </button>
                <button
                  type="button"
                  className="btn-sm secondary"
                  disabled={isBusy}
                  onClick={handleSignOut}
                >
                  <LogOut size={12} /> Çıkış Yap
                </button>
              </div>

              <div className="cloud-delete-zone">
                {confirmDeleteAccount ? (
                  <div className="cloud-delete-confirm">
                    <small>
                      <strong>Dikkat:</strong> Hesabın ve sunucudaki tüm bulut kayıtların kalıcı olarak silinir (cihazındaki yerel kayıtlar kalır).
                    </small>
                    <div className="promo-row">
                      <button
                        type="button"
                        className="btn-sm danger-solid"
                        disabled={isBusy}
                        onClick={handleDeleteAccount}
                      >
                        <Trash2 size={12} /> {isBusy ? 'Siliniyor...' : 'Evet, Kalıcı Sil'}
                      </button>
                      <button
                        type="button"
                        className="btn-sm secondary"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteAccount(false)}
                      >
                        Vazgeç
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="cloud-delete-trigger"
                    disabled={isBusy}
                    onClick={() => {
                      sound.playClick();
                      setConfirmDeleteAccount(true);
                    }}
                  >
                    <Trash2 size={12} /> Hesabı ve Bulut Verilerimi Kalıcı Sil
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="cloud-mode-tabs">
                <button
                  type="button"
                  className={`wager-chip ${mode === 'signin' ? 'active' : ''}`}
                  onClick={() => {
                    sound.playClick();
                    setMode('signin');
                    setMsg(null);
                  }}
                >
                  <LogIn size={12} /> Giriş Yap
                </button>
                <button
                  type="button"
                  className={`wager-chip ${mode === 'signup' ? 'active' : ''}`}
                  onClick={() => {
                    sound.playClick();
                    setMode('signup');
                    setMsg(null);
                  }}
                >
                  <UserPlus size={12} /> Hesap Oluştur
                </button>
              </div>

              <form className="cloud-auth-form" onSubmit={handleAuthSubmit}>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  className="cloud-input"
                  placeholder="E-posta adresin"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className="cloud-input"
                  placeholder="Şifre (en az 6 karakter)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="submit" className="btn-sm primary full" disabled={isBusy}>
                  {isBusy
                    ? 'Bağlanıyor...'
                    : mode === 'signup'
                      ? '☁️ Hesap Oluştur & Eşitle'
                      : '☁️ Giriş Yap & Kayıtları Eşitle'}
                </button>
              </form>
              <small className="cloud-hint">
                Giriş tamamen opsiyoneldir. Hesap bağladığında 3 kayıt yuvan telefon ve bilgisayar arasında güvenle taşınır.
              </small>
            </>
          )}

          <div className="cloud-legal-row">
            <a href="./privacy.html" target="_blank" rel="noopener noreferrer">
              <Shield size={11} /> Gizlilik Politikası
            </a>
            <span>•</span>
            <a href="./account-deletion.html" target="_blank" rel="noopener noreferrer">
              Hesap Silme Bilgisi
            </a>
          </div>

          {msg && <small className={`backup-msg ${msg.tone}`}>{msg.text}</small>}
        </div>
      )}
    </div>
  );
};
