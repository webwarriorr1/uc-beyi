import { createClient, Session, User } from '@supabase/supabase-js';
import { GameState } from '../types/game';
import { computeQuickSquadPower } from './gameLogic';
import {
  buildSlotSummary,
  getStoredSlot,
  listSaveSlots,
  SaveSlotId,
  SaveSlotSummary,
  StoredSlot,
  writeCloudDownloadedSlot,
} from './saveManager';

const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const SUPABASE_URL =
  viteEnv?.VITE_SUPABASE_URL || 'https://uolvkqabwdgjqwflzbmo.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  viteEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_yjsp6rHp4cQL8yBkO7EsBw_CoS_09wT';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'uc_beyi_supabase_auth_v1',
  },
});

export interface CloudAuthResult {
  ok: boolean;
  user?: User | null;
  needsEmailConfirm?: boolean;
  message: string;
}

export interface CloudSyncResult {
  ok: boolean;
  uploaded: number;
  downloaded: number;
  slots: Record<SaveSlotId, SaveSlotSummary | null>;
  message: string;
}

interface CloudSaveRow {
  slot_id: number;
  player_name: string;
  day: number;
  rank: string;
  location_name: string;
  akce: number;
  squad_power: number;
  saved_at: number;
  payload: StoredSlot;
}

function translateAuthError(rawMsg: string): string {
  const m = (rawMsg || '').toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid_credentials')) {
    return 'E-posta veya şifre hatalı.';
  }
  if (m.includes('email not confirmed')) {
    return 'E-posta henüz doğrulanmamış — gelen kutundaki (veya spam) bağlantıya tıkla.';
  }
  if (m.includes('user already registered') || m.includes('already exists')) {
    return 'Bu e-posta ile zaten bir hesap var. «Giriş Yap» sekmesini kullan.';
  }
  if (m.includes('password should be at least') || m.includes('weak_password')) {
    return 'Şifre en az 6 karakter olmalı.';
  }
  if (m.includes('invalid email') || m.includes('unable to validate email')) {
    return 'Geçerli bir e-posta adresi gir.';
  }
  if (m.includes('rate limit') || m.includes('too many requests')) {
    return 'Çok fazla deneme yapıldı — birkaç dakika bekleyip tekrar dene.';
  }
  if (m.includes('network') || m.includes('failed to fetch')) {
    return 'İnternet bağlantısı kurulamadı. Yerel kayıtların güvenle çalışmaya devam ediyor.';
  }
  return rawMsg || 'Bir hata oluştu, lütfen tekrar dene.';
}

export async function getCloudSession(): Promise<Session | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session || null;
  } catch {
    return null;
  }
}

export function onCloudAuthChange(cb: (user: User | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    cb(session?.user || null);
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

export async function signUpWithEmail(email: string, password: string): Promise<CloudAuthResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, message: 'Geçerli bir e-posta adresi gir.' };
  }
  if (!password || password.length < 6) {
    return { ok: false, message: 'Şifre en az 6 karakter olmalı.' };
  }
  try {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
    });
    if (error) {
      return { ok: false, message: translateAuthError(error.message) };
    }
    if (data.user && !data.session) {
      return {
        ok: true,
        user: data.user,
        needsEmailConfirm: true,
        message: 'Hesap oluşturuldu! E-postana gelen doğrulama bağlantısına tıklayıp giriş yapabilirsin.',
      };
    }
    return {
      ok: true,
      user: data.user,
      needsEmailConfirm: false,
      message: 'Hesap oluşturuldu ve bulut bağlantısı açıldı!',
    };
  } catch (err) {
    return {
      ok: false,
      message: translateAuthError(err instanceof Error ? err.message : 'Bağlantı hatası'),
    };
  }
}

export async function signInWithEmail(email: string, password: string): Promise<CloudAuthResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, message: 'E-posta ve şifre alanlarını doldur.' };
  }
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) {
      return { ok: false, message: translateAuthError(error.message) };
    }
    return {
      ok: true,
      user: data.user,
      message: 'Bulut hesabına giriş yapıldı!',
    };
  } catch (err) {
    return {
      ok: false,
      message: translateAuthError(err instanceof Error ? err.message : 'Bağlantı hatası'),
    };
  }
}

export async function signOutCloud(): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore
  }
}

/**
 * Permanently deletes the signed-in user's Supabase Auth account and all cloud saves
 * via the strictly auth.uid()-scoped `public.delete_my_account` RPC (Apple/Google store requirement).
 */
export async function deleteCloudAccount(): Promise<{ ok: boolean; message: string }> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) {
      return { ok: false, message: 'Silinecek aktif bir bulut hesabı bulunamadı.' };
    }
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      return {
        ok: false,
        message: `Hesap silinemedi: ${translateAuthError(error.message)}`,
      };
    }
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // session already invalidated server-side
    }
    return {
      ok: true,
      message: 'Hesabın ve buluttaki tüm kayıtların kalıcı olarak silindi. Yerel cihaz kayıtların korundu.',
    };
  } catch (err) {
    return {
      ok: false,
      message: translateAuthError(err instanceof Error ? err.message : 'Bağlantı hatası'),
    };
  }
}

/** Uploads a single save slot cleanly to public.uc_beyi_saves via atomic upsert */
export async function uploadSlotToCloud(
  slotId: SaveSlotId,
  state: GameState,
  existingSummary?: SaveSlotSummary
): Promise<boolean> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) return false;

    const cleanState: GameState = {
      ...state,
      started: true,
      activeBattleNodeId: null,
      activeSkirmish: null,
    };
    const summary = existingSummary || buildSlotSummary(slotId, cleanState, true);
    const payload: StoredSlot = { summary, state: cleanState };

    const { error } = await supabase.from('uc_beyi_saves').upsert(
      {
        user_id: user.id,
        slot_id: slotId,
        player_name: summary.playerName,
        day: summary.day,
        rank: cleanState.rank,
        location_name: summary.locationName,
        akce: summary.akce,
        squad_power: computeQuickSquadPower(cleanState),
        saved_at: summary.savedAt,
        payload,
      },
      { onConflict: 'user_id,slot_id' }
    );

    return !error;
  } catch {
    return false;
  }
}

/** Deletes a single slot row from the cloud when user deletes it while signed in */
export async function deleteCloudSlot(slotId: SaveSlotId): Promise<boolean> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) return false;
    const { error } = await supabase
      .from('uc_beyi_saves')
      .delete()
      .eq('user_id', user.id)
      .eq('slot_id', slotId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Bidirectional newest-wins sync across all 3 save slots (1, 2, 3):
 * - Newer cloud slots are downloaded locally (preserving exact savedAt)
 * - Newer local slots are uploaded to Supabase
 * Never overwrites newer progress with older data!
 */
export async function syncAllSlotsWithCloud(): Promise<CloudSyncResult> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;
    if (!user) {
      return {
        ok: false,
        uploaded: 0,
        downloaded: 0,
        slots: listSaveSlots(),
        message: 'Bulut senkronizasyonu için önce giriş yapmalısın.',
      };
    }

    const { data: rows, error } = await supabase
      .from('uc_beyi_saves')
      .select('slot_id, player_name, day, rank, location_name, akce, squad_power, saved_at, payload')
      .eq('user_id', user.id);

    if (error) {
      return {
        ok: false,
        uploaded: 0,
        downloaded: 0,
        slots: listSaveSlots(),
        message: `Bulut okunamadı: ${error.message}`,
      };
    }

    const cloudBySlot = new Map<SaveSlotId, CloudSaveRow>();
    for (const row of (rows || []) as CloudSaveRow[]) {
      if (row.slot_id === 1 || row.slot_id === 2 || row.slot_id === 3) {
        cloudBySlot.set(row.slot_id, row);
      }
    }

    let uploaded = 0;
    let downloaded = 0;

    for (const slotId of [1, 2, 3] as SaveSlotId[]) {
      const local = getStoredSlot(slotId);
      const cloud = cloudBySlot.get(slotId);
      const localTs = local?.summary?.savedAt || 0;
      const cloudTs = Number(cloud?.saved_at || 0);

      if (cloud?.payload?.state && (!local || cloudTs > localTs + 2000)) {
        const written = writeCloudDownloadedSlot(slotId, {
          summary: {
            ...cloud.payload.summary,
            slotId,
            savedAt: cloudTs || cloud.payload.summary.savedAt || Date.now(),
          },
          state: cloud.payload.state,
        });
        if (written) downloaded += 1;
      } else if (local && (!cloud || localTs > cloudTs + 2000)) {
        const ok = await uploadSlotToCloud(slotId, local.state, local.summary);
        if (ok) uploaded += 1;
      }
    }

    const slots = listSaveSlots();
    const parts: string[] = [];
    if (downloaded > 0) parts.push(`${downloaded} yuva indirildi`);
    if (uploaded > 0) parts.push(`${uploaded} yuva buluta yedeklendi`);
    const message =
      parts.length > 0
        ? `☁️ Senkronize edildi: ${parts.join(', ')}.`
        : '☁️ Tüm kayıt yuvaların bulutla güncel!';

    return { ok: true, uploaded, downloaded, slots, message };
  } catch {
    return {
      ok: false,
      uploaded: 0,
      downloaded: 0,
      slots: listSaveSlots(),
      message: 'Bulut bağlantısı kurulamadı. Yerel kayıtların korunuyor.',
    };
  }
}
