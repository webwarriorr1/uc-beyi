import React, { useEffect, useState } from 'react';
import {
  BEYLIK_CHARTERS,
  BEYLIK_TRAIT_DEFS,
  BUILDINGS,
  CARAVAN_COST,
  CENGNAME_BOOK_IDS,
  COMPANIONS,
  CONSUMABLES,
  DIFFICULTY_DEFS,
  EMPTY_CONSUMABLES,
  EQUIPMENT_CATALOG,
  EQUIPMENT_QUALITY_META,
  GARRISON_SPECS,
  getRankDef,
  getRankIndex,
  hasReachedRank,
  INITIAL_WORLD_FACTIONS,
  MAX_CARAVANS,
  PORTRAIT_PATHS,
  RANKS,
  REGIONS,
  SIEGE_PREP_SPECS,
  SOLDIER_ROLES,
  STAT_GLOSSARY,
  TRADE_GOODS,
  WAR_TACTICS,
} from '../data/worldData';
import {
  computeQuickSquadPower,
  getCargoWeightAndCap,
  getConqueredStrongholdsCount,
  getDailyPassiveIncome,
  getDailyUpkeep,
  getDirlikEffects,
  getEffectiveAllyBonusPower,
  getEffectiveNodeStrength,
  getEffectiveRecruitCost,
  getForgeCost,
  getKostantiniyeSiegeStatus,
  getLivingSupplyQuote,
  getMaxCaravans,
  getMaxForgeLevel,
  getNextCaravanSpec,
  getNodeGarrisonCap,
  getNodeGarrisonDefensePower,
  getNodeRaidRiskInfo,
  getObaStageName,
  getPromotableSoldiersCount,
  getRankedRecruitChance,
  getRecruitCost,
  getRelationLabel,
  getSettlementEconomyProfile,
  getSettlementMarketGear,
  getSettlementRecruitQuota,
  getSettlementTradeContract,
  getSoldierEffectiveUpkeep,
  getSoldierGarrisonPower,
  getSquadCap,
  getTotalObaLevel,
  getTribeTradePactIncome,
  getWorldFactionEffects,
  isFeatureUnlocked,
  isQuestUnlocked,
  isRankedRecruitAvailableToday,
} from '../engine/gameLogic';
import {
  BattleResultTier,
  BuildingId,
  CompanionId,
  ConsumableId,
  DialogueChoice,
  EquipmentItem,
  GameState,
  MapNode,
  SiegePrepId,
  SoldierRole,
  TradeGoodId,
  TribeId,
  WorldFactionId,
} from '../types/game';
import { X, Check, Swords, Coins, Sparkles, Handshake, ArrowUpCircle } from 'lucide-react';
import { DivanSceneCanvas } from './DivanSceneCanvas';
import { EventSceneCanvas } from './EventSceneCanvas';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORY_LABELS,
  AchievementCategory,
  buildCampaignReportCard,
} from '../data/achievements';
import { ENEMY_WARLORDS, getWarlordByNodeId, isWarlordDefeated } from '../data/warlords';

/* ---------- 1. CHARACTER DIALOGUE, VISUAL DIVAN & ANIMATED EVENT MODAL ---------- */
export const DialogueModal: React.FC<{
  state: GameState;
  onChoice: (choice: DialogueChoice) => void;
}> = ({ state, onChoice }) => {
  const dlg = state.activeDialogue;
  const [sceneExpanded, setSceneExpanded] = useState(false);

  useEffect(() => {
    setSceneExpanded(false);
  }, [dlg?.id]);

  if (!dlg) return null;

  const isDivanScene =
    dlg.sceneKind === 'divan' || dlg.id.startsWith('divan_') || dlg.id.startsWith('tp_');

  if (isDivanScene) {
    const curRankDef = getRankDef(state.rank);
    const stagePill =
      dlg.divanGuestTag || `🏛️ ${curRankDef.title.toLocaleUpperCase('tr-TR')} OTAĞI • DİVAN`;
    return (
      <div className="divan-fullscreen-overlay">
        <div className={`divan-fullscreen-shell ${sceneExpanded ? 'is-scene-expanded' : ''}`}>
          <div className="divan-scene-stage">
            <DivanSceneCanvas
              state={state}
              speakerName={dlg.speakerName}
              speakerRole={dlg.speakerRole}
              guestTag={stagePill}
              fullscreen
              expanded={sceneExpanded}
              hasActiveGuest
            />
            <div className="divan-stage-topbar">
              <span className="divan-stage-pill">{stagePill}</span>
              <button
                type="button"
                className="divan-stage-btn"
                onClick={() => setSceneExpanded((v) => !v)}
              >
                {sceneExpanded ? '📜 Diyaloğa Dön' : '👁️ Tam Gör'}
              </button>
            </div>
            <div className="divan-stage-caption">
              <span>🔥 {dlg.speakerName} divanda huzurda konuşuyor</span>
            </div>
          </div>

          <div className="divan-fullscreen-panel">
            <div className="dlg-top">
              <img src={PORTRAIT_PATHS[dlg.portrait]} alt={dlg.speakerName} className="dlg-portrait" />
              <div className="dlg-meta">
                <div className="eyebrow">{dlg.title}</div>
                <h3>{dlg.speakerName}</h3>
                <span className="dlg-role">{dlg.speakerRole}</span>
              </div>
              <span className="sheet-akce-pill" title="Güncel Akçe"><AkceIcon size={13} /> {state.akce}</span>
            </div>
            {!sceneExpanded && (
              <>
                <p className="dlg-text">{dlg.text}</p>
                <div className="dlg-choices">
                  {dlg.choices.map((c) => (
                    <button
                      key={c.id}
                      disabled={c.disabled}
                      className={`choice-btn tone-${c.tone || 'neutral'}`}
                      onClick={() => onChoice(c)}
                    >
                      <span className="choice-label">{c.label}</span>
                      {c.hint && <span className="choice-hint">{c.hint}</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop">
      <div className="sheet-card dialogue-card">
        {dlg.eventVisual ? (
          <EventSceneCanvas kind={dlg.eventVisual} caption={dlg.title} />
        ) : null}

        <div className="dlg-top">
          <img src={PORTRAIT_PATHS[dlg.portrait]} alt={dlg.speakerName} className="dlg-portrait" />
          <div className="dlg-meta">
            <div className="eyebrow">{dlg.title}</div>
            <h3>{dlg.speakerName}</h3>
            <span className="dlg-role">{dlg.speakerRole}</span>
          </div>
          <span className="sheet-akce-pill" title="Güncel Akçe">🪙 {state.akce}</span>
        </div>

        {dlg.parleyComparison && (
          <div className="parley-vs-bar">
            <div className="parley-vs-side player">
              <span>SENİN BİRLİĞİN</span>
              <strong><ShieldIcon size={14} /> {dlg.parleyComparison.playerCount} Asker</strong>
              <small><SwordIcon size={12} /> Güç {dlg.parleyComparison.playerPower}</small>
            </div>
            <div className="parley-vs-mid">VS</div>
            <div className="parley-vs-side enemy">
              <span>{dlg.parleyComparison.enemyLabel}</span>
              <strong><BannerIcon size={14} /> {dlg.parleyComparison.enemyCount} Asker</strong>
              <small><SwordIcon size={12} /> Güç {dlg.parleyComparison.enemyPower}</small>
            </div>
          </div>
        )}

        <p className="dlg-text">{dlg.text}</p>

        {dlg.questRewards && dlg.questRewards.length > 0 && (
          <div className="quest-reward-showcase">
            <div className="quest-reward-head">🏆 KAZANILAN ÖDÜLLER</div>
            <div className="quest-reward-grid">
              {dlg.questRewards.map((rw, idx) => (
                <div
                  key={`${rw.label}-${idx}`}
                  className={`quest-reward-tile tone-${rw.tone}`}
                  style={{ animationDelay: `${idx * 70}ms` }}
                >
                  <span className="qr-icon">{rw.icon}</span>
                  <div className="qr-meta">
                    <strong>{rw.value}</strong>
                    <small>{rw.label}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="dlg-choices">
          {dlg.choices.map((c) => (
            <button
              key={c.id}
              disabled={c.disabled}
              className={`choice-btn tone-${c.tone || 'neutral'}`}
              onClick={() => onChoice(c)}
            >
              <span className="choice-label">{c.label}</span>
              {c.hint && <span className="choice-hint">{c.hint}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ---------- 1B. ANIMATED OTAĞ DIVAN DECISION SUMMARY MODAL ---------- */
export const DivanDecisionModal: React.FC<{
  decision: NonNullable<GameState['lastDivanDecision']>;
  onClose: () => void;
}> = ({ decision, onClose }) => {
  const isAdverse = !!decision.isAdverse;
  useEffect(() => {
    sound.playDivanSeal(isAdverse);
  }, [decision.id, isAdverse]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`sheet-card divan-decision-card ${isAdverse ? 'is-adverse' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="wax-seal-wrap">
          <div className={`wax-seal-badge ${isAdverse ? 'adverse' : ''}`}>
            <span className="wax-seal-icon">{isAdverse ? '⚠️' : '📜'}</span>
          </div>
        </div>

        <div className="divan-decision-head">
          <div className="eyebrow">
            {isAdverse ? 'OTAĞ KARARI ALEYHTE SONUÇLANDI!' : 'BEY OTAĞI FERMANI MÜHÜRLENDİ'}
          </div>
          <h2>{decision.title}</h2>
          <div className="divan-decision-choice-tag">⚖️ {decision.choiceLabel}</div>
        </div>

        <p className="divan-decision-narrative">{decision.narrative}</p>

        {decision.effects.length > 0 && (
          <div className="decision-effects-grid">
            {decision.effects.map((fx, idx) => (
              <div
                key={`${fx.label}-${idx}`}
                className={`decision-fx-pill tone-${fx.tone}`}
                style={{ animationDelay: `${160 + idx * 75}ms` }}
              >
                {fx.label}
              </div>
            ))}
          </div>
        )}

        <button
          className="btn-primary full"
          onClick={() => {
            sound.playClick();
            onClose();
          }}
        >
          {isAdverse ? '🛡️ Tedbir Al & Devam Et' : '⚔️ Ferman Yerine Getirilsin!'}
        </button>
      </div>
    </div>
  );
};

import { sound } from '../engine/sound';
import {
  AkceIcon,
  AnvilIcon,
  AzikIcon,
  BannerIcon,
  BowIcon,
  DemirIcon,
  DirlikIcon,
  FortressIcon,
  HorseIcon,
  KeresteIcon,
  NamIcon,
  ShieldIcon,
  SwordIcon,
  UnitClassIcon,
  YurtIcon,
} from './MedievalIcons';

const RESULT_TIER_META: Record<
  BattleResultTier,
  { title: string; subtitle: string; crest: string; bannerClass: string }
> = {
  mutlak_zafer: {
    title: 'MUTLAK ZAFER!',
    subtitle: 'Ezici Üstünlük • Destansı Komuta (+%15 Akçe, +%25 Nam)',
    crest: '👑',
    bannerClass: 'tier-mutlak_zafer',
  },
  zafer: {
    title: 'MUHAREBE ZAFERİ!',
    subtitle: 'Düşman Bozguna Uğratıldı',
    crest: '🏆',
    bannerClass: 'tier-zafer',
  },
  pirus_zaferi: {
    title: 'PİRUS ZAFERİ',
    subtitle: 'Ağır Bedelle Kazanılan Zafer',
    crest: '⚔️',
    bannerClass: 'tier-pirus_zaferi',
  },
  taktik_ricat: {
    title: 'TAKTİK RİCAT',
    subtitle: 'Düzenli Çekilme',
    crest: '🛡️',
    bannerClass: 'tier-taktik_ricat',
  },
  kilpayi_maglubiyet: {
    title: 'KAZANMAYA ÇOK YAKIN MAĞLUBİYET',
    subtitle: 'Düşman Kırılmak Üzereydi • Yiğitçe Direniş (+Nam)',
    crest: '🔥',
    bannerClass: 'tier-kilpayi_maglubiyet',
  },
  maglubiyet: {
    title: 'BOZGUN VE YENİLGİ',
    subtitle: 'Hat Kırıldı • Birlik Çekildi',
    crest: '☠️',
    bannerClass: 'tier-maglubiyet',
  },
  agir_yenilgi: {
    title: 'AĞIR YENİLGİ',
    subtitle: 'Ezici Bozgun • Ağır Kayıp',
    crest: '💀',
    bannerClass: 'tier-agir_yenilgi',
  },
};

/* ---------- 2. ANIMATED MEDIEVAL BATTLE CHRONICLE REPORT ---------- */
export const BattleResultModal: React.FC<{
  state: GameState;
  onClose: () => void;
}> = ({ state, onClose }) => {
  const res = state.lastBattleResult;
  const resolvedTier: BattleResultTier | null = res
    ? res.resultTier ||
      (res.outcome === 'victory' ? 'zafer' : res.outcome === 'retreat' ? 'taktik_ricat' : 'maglubiyet')
    : null;

  // Play a prominent, authentic medieval fanfare/lament + captivity chain SFX right as Battle Result appears!
  useEffect(() => {
    if (!resolvedTier || !res) return;
    sound.playBattleResult(resolvedTier);
    const heavyLoss =
      res.outcome === 'defeat' &&
      ((res.captivityDays || 0) > 0 ||
        (res.lostItems?.length || 0) > 0 ||
        (res.capturedSoldiers?.length || 0) > 0 ||
        res.killedNames.length > 0);
    let capTimer: number | undefined;
    if (heavyLoss) {
      capTimer = window.setTimeout(() => sound.playCaptivityLoss(), 480);
    }
    return () => {
      if (capTimer !== undefined) window.clearTimeout(capTimer);
      sound.stopResultFanfare(0.32);
    };
  }, [res, resolvedTier]);

  if (!res || !resolvedTier) return null;

  const tierMeta = RESULT_TIER_META[resolvedTier];
  const st = res.stats;
  const hasGains =
    res.akceDelta > 0 ||
    res.azikDelta > 0 ||
    res.demirDelta > 0 ||
    res.keresteDelta > 0 ||
    res.namDelta > 0 ||
    !!res.lootedItem ||
    !!res.lootedConsumable ||
    (st && st.xpGained > 0);
  const hasLosses =
    res.akceDelta < 0 ||
    res.azikDelta < 0 ||
    res.namDelta < 0 ||
    res.lostCargoCount > 0 ||
    (res.captivityDays || 0) > 0 ||
    (res.lostItems?.length || 0) > 0 ||
    (res.capturedSoldiers?.length || 0) > 0 ||
    res.killedNames.length > 0 ||
    res.woundedNames.length > 0;

  return (
    <div className="modal-backdrop battle-report-backdrop">
      <div className="sheet-card result-card chronicle-card battle-report-card">
        <div className={`result-banner ${res.outcome} ${tierMeta.bannerClass}`}>
          <div className="chronicle-crest">{tierMeta.crest}</div>
          <h2>{tierMeta.title}</h2>
          <div className="result-tier-sub">{tierMeta.subtitle}</div>
          <p>{res.nodeName}</p>
        </div>

        <div className="result-body chronicle-scroll">
          {/* 1. Battle Narrative & Live Telemetry */}
          {st && (
            <div className="chronicle-section stagger-1">
              <div className="chronicle-title">📜 SAVAŞIN SEYRİ</div>
              <p className="chronicle-narrative">{st.narrative}</p>
              <div className="chronicle-metrics">
                <div className="c-metric">
                  <span>⏱ Süre</span>
                  <strong>{st.durationSec} sn</strong>
                </div>
                <div className="c-metric">
                  <span>⚔️ Düşman</span>
                  <strong>{st.enemiesDefeated}/{st.enemyTotal}</strong>
                </div>
                <div className="c-metric">
                  <span>🛡️ Ayakta</span>
                  <strong>{st.playerSurvived}/{st.playerTotal}</strong>
                </div>
                <div className="c-metric">
                  <span>{st.blockedHits && st.blockedHits > 0 ? '🛡️ Blok' : '🏹 Ok'}</span>
                  <strong>{st.blockedHits && st.blockedHits > 0 ? st.blockedHits : st.arrowsFired}</strong>
                </div>
              </div>
              <div className="chronicle-tactic-tag">
                ⭐ Belirleyici Komuta: <strong>{st.decisiveTactic}</strong>
                {st.damageMitigated && st.damageMitigated > 0 ? (
                  <span> • 🛡️ {st.damageMitigated} Hasar Engellendi</span>
                ) : null}
              </div>
              {st.mvpUnit && (
                <div className="chronicle-mvp-tag">
                  🏅 Muharebenin Yıldızı: <strong>{st.mvpUnit.name}</strong>
                  <span className="mvp-tier-chip">
                    {st.mvpUnit.tier >= 3 ? 'Kademe III' : st.mvpUnit.tier === 2 ? 'Kademe II' : 'Kademe I'}
                  </span>
                  <small>
                    {st.mvpUnit.kills > 0 ? `${st.mvpUnit.kills} düşman devirdi • ` : ''}
                    {st.mvpUnit.damageDealt} hasar
                  </small>
                </div>
              )}
            </div>
          )}

          {res.capturedNode && (
            <div className="res-highlight good stagger-2">🚩 {res.nodeName} artık senin sancağını taşıyor!</div>
          )}
          {res.capturedNode && (() => {
            const slainWarlord = getWarlordByNodeId(res.nodeId);
            if (!slainWarlord) return null;
            return (
              <div className="warlord-slain-banner stagger-2">
                <img src={PORTRAIT_PATHS[slainWarlord.portrait]} alt={slainWarlord.name} className="warlord-slain-avatar" />
                <div>
                  <span className="warlord-slain-kicker">☠️ BÜYÜK DÜŞMAN BERTARAF EDİLDİ</span>
                  <strong>{slainWarlord.name} — {slainWarlord.epithet}</strong>
                  <small>{slainWarlord.defeatEpitaph}</small>
                </div>
              </div>
            );
          })()}
          {res.savedSettlementName && (
            <div className="res-highlight good stagger-2">🏰 {res.savedSettlementName} düşman saldırısından kurtarıldı!</div>
          )}
          {res.lostSettlementName && (
            <div className="res-highlight warn stagger-2">⚠️ {res.lostSettlementName} düşman eline geçti! Yeniden fethetmelisin.</div>
          )}
          {res.disruptedStrongholdName && (
            <div className="res-highlight info stagger-2">🏴 {res.disruptedStrongholdName} ikmal hattı kesildi (-%12 Düşman Gücü)!</div>
          )}
          {res.allyHelped && (
            <div className="res-highlight info stagger-2">🤝 {res.allyHelped} savaşçıları yanında çarpıştı!</div>
          )}

          {/* 2. Gains & Spoils */}
          {hasGains && (
            <div className="chronicle-section stagger-2">
              <div className="chronicle-title pos">✨ ELDE EDİLENLER & GANİMET</div>
              <div className="res-grid">
                {res.akceDelta > 0 && (
                  <div className="res-stat pos">
                    <span>Akçe</span>
                    <strong>+{res.akceDelta} 🪙</strong>
                  </div>
                )}
                {res.azikDelta > 0 && (
                  <div className="res-stat pos">
                    <span>Azık</span>
                    <strong>+{res.azikDelta} 🍞</strong>
                  </div>
                )}
                {res.demirDelta > 0 && (
                  <div className="res-stat pos">
                    <span>Demir</span>
                    <strong>+{res.demirDelta} ⛓️</strong>
                  </div>
                )}
                {res.keresteDelta > 0 && (
                  <div className="res-stat pos">
                    <span>Kereste</span>
                    <strong>+{res.keresteDelta} 🪵</strong>
                  </div>
                )}
                {res.namDelta > 0 && (
                  <div className="res-stat pos">
                    <span>Nam</span>
                    <strong>+{res.namDelta} 👑</strong>
                  </div>
                )}
                {st && st.xpGained > 0 && (
                  <div className="res-stat pos">
                    <span>Tecrübe</span>
                    <strong>+{st.xpGained} XP</strong>
                  </div>
                )}
              </div>
              {res.lootedItem && (
                <div className="res-highlight good">
                  ⚔️ Ganimet Ekipman: <strong>{res.lootedItem.name}</strong>
                </div>
              )}
              {res.lootedConsumable && (
                <div className="res-highlight good">
                  {CONSUMABLES[res.lootedConsumable].icon} Ganimet Eşya:{' '}
                  <strong>{CONSUMABLES[res.lootedConsumable].name}</strong>{' '}
                  (Envanterde aç/kullan!)
                </div>
              )}
            </div>
          )}

          {/* 3. Losses, Captivity & Casualties (Animated staggered reveal!) */}
          <div className="chronicle-section stagger-3">
            <div className="chronicle-title neg">🩹 KAYIPLAR, ESARET & BİRLİK DURUMU</div>
            {!hasLosses ? (
              <div className="res-highlight good">✓ Kayıpsız! Tüm yiğitlerin sapasağlam ayakta.</div>
            ) : (
              <>
                {(res.captivityDays || 0) > 0 && (
                  <div className="captivity-alert-card loss-pop-1">
                    <div className="captivity-icon">⛓️</div>
                    <div>
                      <strong>ESİR DÜŞTÜN! ({res.captivityDays} Gün Esaret)</strong>
                      <small>
                        Düşman zincirinde {res.captivityDays} gün geçirdikten sonra yaralı hâlde obana dönebildin.
                      </small>
                    </div>
                  </div>
                )}
                <div className="res-grid loss-pop-1">
                  {res.akceDelta < 0 && (
                    <div className="res-stat neg">
                      <span>Akçe Kaybı</span>
                      <strong>{res.akceDelta} 🪙</strong>
                    </div>
                  )}
                  {res.azikDelta < 0 && (
                    <div className="res-stat neg">
                      <span>Azık Kaybı</span>
                      <strong>{res.azikDelta} 🍞</strong>
                    </div>
                  )}
                  {res.namDelta < 0 && (
                    <div className="res-stat neg">
                      <span>Nam Kaybı</span>
                      <strong>{res.namDelta} 👑</strong>
                    </div>
                  )}
                </div>
                {res.lostItems && res.lostItems.length > 0 && (
                  <div className="res-highlight neg loss-pop-2">
                    🎒 Kaybedilen Eşyalar ({res.lostItems.length}): <strong>{res.lostItems.join(', ')}</strong>
                  </div>
                )}
                {res.lostCargoCount > 0 && (
                  <div className="res-highlight neg loss-pop-2">
                    📦 Yağmalanan Ticaret Yükü: <strong>{res.lostCargoCount} parça</strong>
                  </div>
                )}
                {res.capturedSoldiers && res.capturedSoldiers.length > 0 && (
                  <div className="res-highlight neg loss-pop-3">
                    ⛓️ Esir Alınan Askerler ({res.capturedSoldiers.length}):{' '}
                    <strong>{res.capturedSoldiers.join(', ')}</strong>
                  </div>
                )}
                {res.killedNames.length > 0 && (
                  <div className="res-highlight neg loss-pop-3">
                    ☠️ Şehit Düşenler ({res.killedNames.length}): <strong>{res.killedNames.join(', ')}</strong>
                  </div>
                )}
                {res.woundedNames.length > 0 && (
                  <div className="res-highlight warn loss-pop-4">
                    🩹 Ağır Yaralılar ({res.woundedNames.length}): <strong>{res.woundedNames.join(', ')}</strong>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <button className="btn-primary full" onClick={onClose}>
          Sefere Devam Et
        </button>
      </div>
    </div>
  );
};

/* ---------- 2B. EPIC RANK ASCENSION CEREMONY MODAL ---------- */
export const RankUpModal: React.FC<{
  state: GameState;
  onClose: () => void;
}> = ({ state, onClose }) => {
  const up = state.pendingRankUp;
  if (!up) return null;
  const oldDef = getRankDef(up.fromRank);
  const newDef = getRankDef(up.toRank);

  return (
    <div className="modal-backdrop">
      <div className="sheet-card rankup-card">
        <div className="rankup-banner">
          <div className="rankup-emblem" style={{ borderColor: newDef.badgeColor }}>
            {newDef.icon}
          </div>
          <div className="eyebrow" style={{ color: '#5eead4' }}>
            RÜTBE YÜKSELİŞİ • AŞAMA {newDef.tier}/6
          </div>
          <h2>{newDef.title.toLocaleUpperCase('tr-TR')}</h2>
          <div className="rankup-arrow">
            <span>{oldDef.icon} {oldDef.title}</span>
            <strong>→</strong>
            <span style={{ color: '#fde68a', fontWeight: 800 }}>{newDef.icon} {newDef.title}</span>
          </div>
        </div>

        <p className="rankup-quote">“{newDef.description}”</p>

        <div className="chronicle-section stagger-1">
          <div className="chronicle-title pos">✨ YENİ AÇILAN YETKİLER & GÜÇLER</div>
          <ul className="rankup-perks">
            <li>👑 Kahramanın kalıcı olarak güçlendi (Can + Saldırı + Zırh arttı & tam iyileşti!)</li>
            <li>🛡️ Yeni Bölük Kapasitesi: <strong>{newDef.baseCap} Temel Asker</strong> (+Otağ bonusu)</li>
            {newDef.unlocks.map((u, idx) => (
              <li key={idx}>{u}</li>
            ))}
          </ul>
        </div>

        <button className="btn-primary full" onClick={onClose}>
          {newDef.icon} {newDef.title} Olarak Sefere Devam Et!
        </button>
      </div>
    </div>
  );
};

/* ---------- 2C. GRAND UÇ BEYİ CORONATION & CHARTER FINALE MODAL ---------- */
export const UcBeyiFinaleModal: React.FC<{
  state: GameState;
  onContinueWithCharter: (charter: 'adalet' | 'akin' | 'ticaret') => void;
  onFinishToMenu: (charter: 'adalet' | 'akin' | 'ticaret') => void;
}> = ({ state, onContinueWithCharter, onFinishToMenu }) => {
  const [step, setStep] = useState<'ceremony' | 'charter'>('ceremony');
  const [selectedCharter, setSelectedCharter] = useState<'adalet' | 'akin' | 'ticaret'>('adalet');
  const conqueredCount = getConqueredStrongholdsCount(state);
  const allyCount = Object.values(state.tribes).filter((t) => t.relation >= 60).length;
  const power = computeQuickSquadPower(state);
  const reportCard = buildCampaignReportCard(state);
  const earnedAchList = ACHIEVEMENTS.filter(
    (a) => state.unlockedAchievements?.[a.id] !== undefined || a.getProgress(state).ratio >= 1
  );
  const isCampaignReason = state.pendingUcBeyiFinale?.reason === 'campaign';

  return (
    <div className="modal-backdrop">
      <div className="sheet-card rankup-card uc-beyi-finale-card">
        <div className="rankup-banner finale-banner">
          <div className="rankup-emblem" style={{ borderColor: '#fde047' }}>
            👑
          </div>
          <div className="eyebrow" style={{ color: '#fde68a' }}>
            {isCampaignReason ? 'DESTAN TAMAMLANDI • ANADOLU UÇ BEYLİĞİ' : 'BÜYÜK YÜKSELİŞ • UÇ BEYİ MAKAMI'}
          </div>
          <h2>UÇ BEYİ {state.playerName.toLocaleUpperCase('tr-TR')}</h2>
          <div className="rankup-arrow">
            <span>🔥 İki Yarım Mühür Birleşti — Kendi Efsanen Doğdu</span>
          </div>
        </div>

        {step === 'ceremony' ? (
          <div className="scroll-list" style={{ maxHeight: '54vh' }}>
            <p className="rankup-quote" style={{ textAlign: 'left', fontStyle: 'normal', lineHeight: 1.5 }}>
              On yıl önceki karanlık baskından geriye kalan küllenmiş ocaktan, kan kardeşin Demirkan ve yalın bir kılıçla çıktığın yol bugün Anadolu’ya mührünü vurdu.{' '}
              <strong>Baban Bey Sungur’un ikiye bölünen Uç Mührü yeniden birleşti</strong>; ihanet ortaya çıkarıldı ve artık bu topraklarda kimsenin gölgesinde değil, kendi kararlarınla yükselen sarsılmaz bir{' '}
              <strong>Uç Beyliği</strong> senin adınla anılıyor!
            </p>
            {(state.beylikTraits || []).length > 0 && (
              <div className="res-highlight good" style={{ fontSize: 11 }}>
                🏛️ Yol Boyunca Mühürlediğin Kalıcı Yeminler:{' '}
                <strong>
                  {(state.beylikTraits || [])
                    .map((tid) => `${BEYLIK_TRAIT_DEFS[tid]?.icon || ''} ${BEYLIK_TRAIT_DEFS[tid]?.title || tid}`)
                    .join(' • ')}
                </strong>
              </div>
            )}

            <div className="chronicle-section stagger-1">
              <div className="chronicle-title">📜 DESTAN ÖZETİN</div>
              <div className="chronicle-metrics">
                <div className="c-metric">
                  <span>Gün</span>
                  <strong>{state.day}</strong>
                </div>
                <div className="c-metric">
                  <span><SwordIcon size={12} /> Zafer</span>
                  <strong>{state.battlesWon}</strong>
                </div>
                <div className="c-metric">
                  <span><BannerIcon size={12} /> Fetih</span>
                  <strong>{conqueredCount}</strong>
                </div>
                <div className="c-metric">
                  <span><DirlikIcon size={12} /> Güç</span>
                  <strong>{power}</strong>
                </div>
              </div>
              <div className="res-highlight info" style={{ fontSize: 11 }}>
                🤝 Müttefik Obalar: <strong>{allyCount}/3</strong> • 🛡️ Yoldaşlar:{' '}
                <strong>{(state.companions || ['turgut']).length}</strong> • ⛺ Oba:{' '}
                <strong>{getObaStageName(state)}</strong>
              </div>
              <div className="finale-report-strip">
                <div className="finale-grade-row">
                  <span
                    className="grade-medallion mini"
                    style={{ borderColor: reportCard.grade.color, color: reportCard.grade.color }}
                  >
                    {reportCard.grade.letter}
                  </span>
                  <div>
                    <strong>Sefer Derecesi: {reportCard.grade.title}</strong>
                    <small>
                      🏅 {reportCard.unlockedCount}/{reportCard.totalAchievements} Beylik Nişanı • 🏆 {reportCard.tournamentsWon} Turnuva • Kazanma %{reportCard.winRate}
                    </small>
                  </div>
                </div>
                {earnedAchList.length > 0 && (
                  <div className="finale-medal-pills">
                    {earnedAchList.slice(0, 6).map((a) => (
                      <span key={a.id} className="finale-medal-pill">
                        {a.icon} {a.title}
                      </span>
                    ))}
                    {earnedAchList.length > 6 && (
                      <span className="finale-medal-pill more">+{earnedAchList.length - 6} nişan</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="chronicle-section stagger-2">
              <div className="chronicle-title pos">✨ UÇ BEYİ MAKAMININ AĞIRLIĞI & ÖDÜLLERİ</div>
              <ul className="rankup-perks">
                <li>🪙 <strong>+400 Akçe</strong> Uç Beyliği Cülus Hazinesi & <strong>Dirlik 100</strong></li>
                <li>🤝 Tüm Türkmen obaları önünde diz çöktü (<strong>+20 İlişki</strong> tüm obalarla)</li>
                <li>👑 <strong>Saltanat Hilali</strong> büyük savaş taktiği kalıcı olarak açıldı</li>
                <li>🚩 Artık şehirlerde ve obalarda <strong>«Ulu Uç Beyim»</strong> olarak anılacak, günlük <strong>+35 Akçe</strong> vergi alacaksın</li>
              </ul>
            </div>

            <button className="btn-primary full" onClick={() => setStep('charter')}>
              📜 Uç Beyliği Fermanını Seç →
            </button>
          </div>
        ) : (
          <div className="scroll-list" style={{ maxHeight: '56vh' }}>
            <p className="item-desc">
              Artık bu toprakların hâkimisin. Beyliğinin hangi töreyle yükseleceğini belirleyen{' '}
              <strong>kalıcı Uç Beyliği Fermanını</strong> mühürle:
            </p>

            {(['adalet', 'akin', 'ticaret'] as const).map((cid) => {
              const ch = BEYLIK_CHARTERS[cid];
              const active = selectedCharter === cid;
              return (
                <button
                  key={cid}
                  className={`item-card charter-choice ${active ? 'hero-card charter-selected' : ''}`}
                  onClick={() => setSelectedCharter(cid)}
                  style={{ textAlign: 'left' }}
                >
                  <div className="item-head">
                    <div className="item-title">
                      <span className="emoji">{ch.icon}</span>
                      <div>
                        <strong>{ch.title}</strong>
                        <small>{ch.subtitle}</small>
                      </div>
                    </div>
                    <span className="lv-pill">{active ? '✓ Seçili' : 'Seç'}</span>
                  </div>
                  <p className="item-desc pos" style={{ marginTop: 2 }}>{ch.bonus}</p>
                </button>
              );
            })}

            <div className="finale-actions">
              <button
                className="btn-primary full"
                onClick={() => onContinueWithCharter(selectedCharter)}
              >
                ⚔️ Fermanı Mühürle & Anadolu Sultanlığı’na Devam Et!
              </button>
              <button
                className="btn-secondary full"
                onClick={() => onFinishToMenu(selectedCharter)}
              >
                🏛️ Destanı Mühürle & Ana Menüye Dön (Kaydedilir)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- 2C-2. KOSTANTİNİYE KUŞATMA HAZIRLIĞI MODAL (ÜSKÜDAR ORDUGÂHI) ---------- */
export const KostantiniyeSiegePrepModal: React.FC<{
  state: GameState;
  onBuildPrep: (prepId: SiegePrepId) => void;
  onClose: () => void;
}> = ({ state, onBuildPrep, onClose }) => {
  const status = getKostantiniyeSiegeStatus(state);
  const kostNode = state.nodes.find((n) => n.id === 'kostantiniye_sur');
  const kostStr = kostNode ? getEffectiveNodeStrength(state, kostNode) : null;
  const squadPow = computeQuickSquadPower(state);
  const wallRemainPct = 100 - status.totalReductionPct;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow" style={{ color: '#e9d5ff' }}>👑 BÜYÜK FİNAL • ÜSKÜDAR ORDUGÂHI</div>
            <h2>🔥 Kostantiniye Kuşatma Hazırlığı</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill"><AkceIcon size={13} /> {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-treasury-strip">
          <span><AkceIcon size={13} /> Akçe: <strong>{state.akce}</strong></span>
          <span><DemirIcon size={13} /> Demir: <strong>{state.demir}</strong></span>
          <span><KeresteIcon size={13} /> Kereste: <strong>{state.kereste}</strong></span>
        </div>

        <div className="siege-prep-meter">
          <div className="siege-prep-meter-head">
            <strong>🏰 Theodosius Surları Direnci: %{wallRemainPct}</strong>
            <span>
              {kostStr ? `Kostantiniye Gücü: ${kostStr.power} • Senin Gücün: ${squadPow}` : ''}
            </span>
          </div>
          <div className="bar-track" style={{ height: 9 }}>
            <div
              className="bar-fill"
              style={{
                width: `${wallRemainPct}%`,
                background:
                  wallRemainPct <= 58
                    ? 'linear-gradient(90deg, #16a34a, #4ade80)'
                    : wallRemainPct <= 78
                      ? 'linear-gradient(90deg, #d97706, #fbbf24)'
                      : 'linear-gradient(90deg, #991b1b, #ef4444)',
              }}
            />
          </div>
          <small style={{ color: wallRemainPct <= 58 ? '#86efac' : '#fde68a' }}>
            {status.readinessLabel} (Toplam Zayıflatma: -%{status.totalReductionPct} / Azami -%52)
          </small>
        </div>

        <div className="scroll-list">
          <div className="section-label">1. Boğaz Ön Kaleleri (Fethettikçe Surlar Zayıflar)</div>
          <div className="siege-check-row">
            <span className={`siege-check-pill ${status.outerConquered.bogaz ? 'done' : ''}`}>
              {status.outerConquered.bogaz ? '✓' : '○'} Boğaz Hisarı (-%10)
            </span>
            <span className={`siege-check-pill ${status.outerConquered.galata ? 'done' : ''}`}>
              {status.outerConquered.galata ? '✓' : '○'} Galata İskelesi (-%10)
            </span>
            <span className={`siege-check-pill ${status.outerConquered.halic ? 'done' : ''}`}>
              {status.outerConquered.halic ? '✓' : '○'} Haliç Zinciri (-%12)
            </span>
          </div>

          <div className="section-label">2. Üsküdar Kuşatma Mühendisliği (Savaşta Canlı Etki!)</div>
          {SIEGE_PREP_SPECS.map((spec) => {
            const isBuilt = !!state.kostantiniyePrep?.[spec.id];
            const canAfford =
              !isBuilt &&
              state.akce >= spec.costAkce &&
              state.demir >= spec.costDemir &&
              state.kereste >= spec.costKereste;
            return (
              <div key={spec.id} className={`item-card ${isBuilt ? 'ready-card' : 'hero-card'}`}>
                <div className="item-head">
                  <div className="item-title">
                    <span className="emoji">{spec.icon}</span>
                    <div>
                      <strong>{spec.title}</strong>
                      <small style={{ color: isBuilt ? '#86efac' : '#fde68a' }}>{spec.effectShort}</small>
                    </div>
                  </div>
                  {isBuilt ? (
                    <span className="lv-pill done-text">Hazır ✓</span>
                  ) : (
                    <button
                      className="btn-sm primary"
                      disabled={!canAfford}
                      onClick={() => onBuildPrep(spec.id)}
                    >
                      ⚒️ İnşa Et
                    </button>
                  )}
                </div>
                <p className="item-desc">{spec.description}</p>
                {!isBuilt && (
                  <div className="cost-row" style={{ marginTop: 4 }}>
                    <span className={state.akce < spec.costAkce ? 'lack' : ''}>🪙 {spec.costAkce}</span>
                    <span className={state.demir < spec.costDemir ? 'lack' : ''}>⛓️ {spec.costDemir}</span>
                    <span className={state.kereste < spec.costKereste ? 'lack' : ''}>🪵 {spec.costKereste}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------- 2C-3. GRAND KOSTANTİNİYE FATİHİ FINALE CEREMONY MODAL ---------- */
export const FatihFinaleModal: React.FC<{
  state: GameState;
  onContinueEmpire: () => void;
}> = ({ state, onContinueEmpire }) => {
  const power = computeQuickSquadPower(state);
  const conqueredCount = getConqueredStrongholdsCount(state);
  const reportCard = buildCampaignReportCard(state);
  const allyNames = Object.values(state.tribes)
    .filter((t) => t.relation >= 60)
    .map((t) => t.name);

  useEffect(() => {
    sound.playVictory();
  }, []);

  return (
    <div className="modal-backdrop">
      <div className="sheet-card finale-card fatih-finale-card">
        <div className="rankup-banner finale-banner">
          <div className="rankup-emblem finale-crown">👑</div>
          <div className="eyebrow" style={{ color: '#fde047' }}>BÜYÜK FİNAL • TARİH YAZILDI</div>
          <h2>KOSTANTİNİYE FATİHİ {state.playerName.toLocaleUpperCase('tr-TR')}!</h2>
        </div>

        <div className="scroll-list" style={{ maxHeight: '62vh' }}>
          <p className="item-desc" style={{ color: '#fef3c7', fontSize: 12.5, lineHeight: 1.52 }}>
            Bin yıllık üç katlı Theodosius Surları yarıldı! Baban Bey Sungur’un küllenen ocağından adsız bir alp olarak başladığın bu kutlu yürüyüş, Kara Kartal ihanetini yerle bir edip <strong>Kostantiniye’nin büyük kapılarını</strong> açarak destana dönüştü.
          </p>

          <div className="chronicle-section stagger-1">
            <div className="chronicle-title">📜 FATİH SEFER KRONİĞİ</div>
            <div className="chronicle-metrics">
              <div className="c-metric">
                <span>Gün</span>
                <strong>{state.day}</strong>
              </div>
              <div className="c-metric">
                <span><SwordIcon size={12} /> Zafer</span>
                <strong>{state.battlesWon}</strong>
              </div>
              <div className="c-metric">
                <span><BannerIcon size={12} /> Fetih</span>
                <strong>{conqueredCount}</strong>
              </div>
              <div className="c-metric">
                <span><DirlikIcon size={12} /> Güç</span>
                <strong>{power}</strong>
              </div>
            </div>
            <div className="finale-report-strip" style={{ marginTop: 8 }}>
              <div className="finale-grade-row">
                <span
                  className="grade-medallion mini"
                  style={{ borderColor: reportCard.grade.color, color: reportCard.grade.color }}
                >
                  {reportCard.grade.letter}
                </span>
                <div>
                  <strong>Nihai Sefer Derecesi: {reportCard.grade.title}</strong>
                  <small>
                    🏅 {reportCard.unlockedCount}/{reportCard.totalAchievements} Nişan • 🏆 {reportCard.tournamentsWon} Turnuva • Kazanma %{reportCard.winRate}
                  </small>
                </div>
              </div>
            </div>
            {allyNames.length > 0 && (
              <div className="res-highlight good" style={{ fontSize: 11, marginTop: 6 }}>
                🤝 Yanında Yürüyen Müttefikler: <strong>{allyNames.join(' • ')}</strong>
              </div>
            )}
          </div>

          <div className="chronicle-section stagger-2">
            <div className="chronicle-title pos">🏛️ FETHİN MİRASI (SONSUZ SEFER AÇIK)</div>
            <ul className="rankup-perks">
              <li>👑 <strong>Kostantiniye Başkenti:</strong> Günlük <strong>+165 Akçe, +15 Azık, +6 Demir, +6 Kereste</strong> vergi ve en zengin İmparatorluk Çarşısı açıldı!</li>
              <li>🔥 Tüm topraklarında <strong>Dirlik 100</strong> oldu — dilediğin gibi imparatorluğunu yönetmeye devam edebilirsin.</li>
            </ul>
          </div>

          <button className="btn-primary full" onClick={onContinueEmpire}>
            🏛️ İmparatorluğunu Yönetmeye Devam Et!
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- 2D. CLICKABLE HUD STAT / CONCEPT EXPLANATION MODAL ---------- */
export const StatInfoModal: React.FC<{
  state: GameState;
  statKey: 'akce' | 'azik' | 'guc' | 'dirlik';
  onOpenCharacter: () => void;
  onClose: () => void;
}> = ({ state, statKey, onOpenCharacter, onClose }) => {
  const item = STAT_GLOSSARY.find((s) => s.id === statKey) || STAT_GLOSSARY[0];
  const dirlikFx = getDirlikEffects(state.moral);
  const income = getDailyPassiveIncome(state);
  const upkeep = getDailyUpkeep(state);
  const power = computeQuickSquadPower(state);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">ÖZELLİK & ETKİ REHBERİ</div>
            <h2>{item.icon} {item.name}</h2>
          </div>
          <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
        </div>

        {statKey === 'dirlik' && (
          <div className="res-highlight info" style={{ borderColor: dirlikFx.color }}>
            🔥 Mevcut Dirlik: <strong>{state.moral}/100 ({dirlikFx.label})</strong>
            <div style={{ marginTop: 3, color: dirlikFx.color, fontWeight: 700 }}>{dirlikFx.summary}</div>
          </div>
        )}
        {statKey === 'guc' && (
          <div className="res-highlight info">
            ⚔️ Mevcut Ordu Gücü: <strong>{power}</strong> • Dirlik Etkisi:{' '}
            <strong style={{ color: dirlikFx.color }}>
              {dirlikFx.combatMult >= 1 ? `+${Math.round((dirlikFx.combatMult - 1) * 100)}%` : `${Math.round((dirlikFx.combatMult - 1) * 100)}%`}
            </strong>{' '}
            • Rütbe: <strong>+%{getRankDef(state.rank).powerBonusPct}</strong>
          </div>
        )}
        {statKey === 'akce' && (
          <div className="res-highlight info">
            🪙 Hazine: <strong>{state.akce} Akçe</strong> • Günlük Gelir:{' '}
            <strong className="pos">+{income.akce}</strong> / Ulufe: <strong className="neg">-{upkeep.akce}</strong>
          </div>
        )}
        {statKey === 'azik' && (
          <div className="res-highlight info">
            🍞 Erzak: <strong>{state.azik} Azık</strong> • Günlük Üretim:{' '}
            <strong className="pos">+{income.azik}</strong> / Tüketim: <strong className="neg">-{upkeep.azik}</strong>
          </div>
        )}

        <p className="item-desc" style={{ fontSize: 12.2, lineHeight: 1.5 }}>{item.details}</p>
        <div className="info-note">
          <strong>Nasıl Artırılır?</strong> {item.howToGain}
        </div>

        <div className="sheet-actions">
          <button className="btn-secondary" onClick={onClose}>Kapat</button>
          <button
            className="btn-primary"
            onClick={() => {
              onClose();
              onOpenCharacter();
            }}
          >
            👑 Karakter & Rehber
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- 2E. FULL CHARACTER OVERVIEW & GLOSSARY SHEET ---------- */
export const CharacterSheet: React.FC<{
  state: GameState;
  initialTab?: 'overview' | 'relations' | 'lands' | 'chronicle' | 'glossary';
  onOpenOba: () => void;
  onOpenDiplomacy: () => void;
  onClose: () => void;
}> = ({ state, initialTab = 'overview', onOpenOba, onOpenDiplomacy, onClose }) => {
  const [tab, setTab] = useState<'overview' | 'relations' | 'lands' | 'chronicle' | 'glossary'>(initialTab);
  const [achFilter, setAchFilter] = useState<'all' | AchievementCategory>('all');
  const rankIdx = getRankIndex(state.rank);
  const curRank = RANKS[rankIdx] || RANKS[0];
  const nextRank = RANKS[rankIdx + 1];
  const hero = state.soldiers.find((s) => s.isHero);
  const power = computeQuickSquadPower(state);
  const reportCard = buildCampaignReportCard(state);
  const dirlikFx = getDirlikEffects(state.moral);
  const income = getDailyPassiveIncome(state);
  const upkeep = getDailyUpkeep(state);
  const conqueredNodes = state.nodes.filter((n) => n.controlledBy === 'player' && n.id !== 'player_oba');
  const enemyNodes = state.nodes
    .filter((n) => n.controlledBy === 'enemy')
    .sort((a, b) => (a.enemyPower || 0) - (b.enemyPower || 0));
  const totalObaLv = getTotalObaLevel(state);
  const myCompanions = state.companions || ['turgut'];
  const roamingEnemyCount = (state.roamingEntities || []).filter((r) => r.kind === 'patrol').length;
  const activeCharter = state.beylikCharter ? BEYLIK_CHARTERS[state.beylikCharter] : null;

  const eqAtk =
    (state.equipped.weapon?.atkBonus || 0) +
    (state.equipped.armor?.atkBonus || 0) +
    (state.equipped.helmet?.atkBonus || 0) +
    (state.equipped.mount?.atkBonus || 0);
  const eqDef =
    (state.equipped.weapon?.defBonus || 0) +
    (state.equipped.armor?.defBonus || 0) +
    (state.equipped.helmet?.defBonus || 0) +
    (state.equipped.mount?.defBonus || 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div className="hero-header-row">
            <img src={PORTRAIT_PATHS.hero} alt={state.playerName} className="mini-avatar" />
            <div>
              <div className="eyebrow">
                {curRank.icon} {curRank.title.toLocaleUpperCase('tr-TR')} • AŞAMA {curRank.tier}/6
              </div>
              <h2>{state.playerName}</h2>
            </div>
          </div>
          <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="tab-strip character-tabs">
          <button
            className={tab === 'overview' ? 'active' : ''}
            onClick={() => { if (tab !== 'overview') { sound.playTabSwitch(); setTab('overview'); } }}
          >
            <NamIcon size={12} /> Güç
          </button>
          <button
            className={tab === 'relations' ? 'active' : ''}
            onClick={() => { if (tab !== 'relations') { sound.playTabSwitch(); setTab('relations'); } }}
          >
            <SwordIcon size={12} /> Taraflar
          </button>
          <button
            className={tab === 'lands' ? 'active' : ''}
            onClick={() => { if (tab !== 'lands') { sound.playTabSwitch(); setTab('lands'); } }}
          >
            <FortressIcon size={12} /> Toprak
          </button>
          <button
            className={tab === 'chronicle' ? 'active' : ''}
            onClick={() => { if (tab !== 'chronicle') { sound.playTabSwitch(); setTab('chronicle'); } }}
          >
            🏅 Karne
          </button>
          <button
            className={tab === 'glossary' ? 'active' : ''}
            onClick={() => { if (tab !== 'glossary') { sound.playTabSwitch(); setTab('glossary'); } }}
          >
            📖 Bilgi
          </button>
        </div>

        {tab === 'overview' && (
          <div key="overview" className="scroll-list tab-pane-anim">
            {/* Hero Power & Key Metrics */}
            <div className="chronicle-metrics">
              <div className="c-metric">
                <span><SwordIcon size={12} /> Ordu Gücü</span>
                <strong>{power}</strong>
              </div>
              <div className="c-metric">
                <span><NamIcon size={12} /> Nam</span>
                <strong>{state.nam}</strong>
              </div>
              <div className="c-metric">
                <span>🔥 Dirlik</span>
                <strong style={{ color: dirlikFx.color }}>{state.moral}</strong>
              </div>
              <div className="c-metric">
                <span>🛡️ Asker</span>
                <strong>{state.soldiers.length}/{getSquadCap(state)}</strong>
              </div>
            </div>

            {/* Active Dirlik & Charter impact */}
            <div className="item-card hero-card">
              <div className="item-head">
                <strong>🔥 Dirlik Durumu: {dirlikFx.label} ({state.moral}/100)</strong>
                <span className="lv-pill" style={{ color: dirlikFx.color, borderColor: dirlikFx.color }}>
                  {DIFFICULTY_DEFS[state.difficulty || 'normal'].icon} {DIFFICULTY_DEFS[state.difficulty || 'normal'].label}
                </span>
              </div>
              <p className="item-desc">{dirlikFx.summary}</p>
              {activeCharter && (
                <div className="res-highlight good" style={{ fontSize: 11, marginTop: 2 }}>
                  {activeCharter.icon} <strong>{activeCharter.title}:</strong> {activeCharter.bonus}
                </div>
              )}
              {state.activeDecree && (
                <div className="res-highlight info" style={{ fontSize: 11, marginTop: 4 }}>
                  {state.activeDecree.icon} <strong>Aktif Otağ Fermanı: {state.activeDecree.title}</strong> (⏳ {state.activeDecree.daysRemaining}g) — {state.activeDecree.summary}
                </div>
              )}
            </div>

            {/* Permanent Beylik Oaths / Traits from Story Turning Points */}
            {(state.beylikTraits || []).length > 0 && (
              <div className="item-card hero-card">
                <div className="item-head">
                  <strong>🏛️ Beylik Mührün & Kalıcı Yeminlerin</strong>
                  <span className="lv-pill">{(state.beylikTraits || []).length} Kalıcı</span>
                </div>
                {(state.beylikTraits || []).map((tid) => {
                  const td = BEYLIK_TRAIT_DEFS[tid];
                  if (!td) return null;
                  return (
                    <div key={tid} className="res-highlight good" style={{ fontSize: 11, marginTop: 3 }}>
                      {td.icon} <strong>{td.title}:</strong> {td.bonus}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Next Rank Multi-Milestone Tracker */}
            <div className="item-card">
              <div className="item-head">
                <strong>{nextRank ? `Sonraki Mevki: ${nextRank.icon} ${nextRank.title}` : '🌟 En Yüce Makam: Anadolu Sultanı!'}</strong>
                <span className="lv-pill">{curRank.tier}/6</span>
              </div>
              {nextRank ? (
                <div className="rank-req-list">
                  <span className={`req-chip ${state.nam >= nextRank.minNam ? 'met' : ''}`}>
                    {state.nam >= nextRank.minNam ? '✓' : '○'} Nam: {state.nam}/{nextRank.minNam}
                  </span>
                  {nextRank.minAkce && (
                    <span className={`req-chip ${state.akce >= nextRank.minAkce ? 'met' : ''}`}>
                      {state.akce >= nextRank.minAkce ? '✓' : '○'} Akçe: {state.akce}/{nextRank.minAkce}🪙
                    </span>
                  )}
                  {nextRank.minObaLevels && (
                    <span className={`req-chip ${totalObaLv >= nextRank.minObaLevels ? 'met' : ''}`}>
                      {totalObaLv >= nextRank.minObaLevels ? '✓' : '○'} Oba Yapı: {totalObaLv}/{nextRank.minObaLevels}
                    </span>
                  )}
                  {nextRank.minBattles && (
                    <span className={`req-chip ${state.battlesWon >= nextRank.minBattles ? 'met' : ''}`}>
                      {state.battlesWon >= nextRank.minBattles ? '✓' : '○'} Zafer: {state.battlesWon}/{nextRank.minBattles}
                    </span>
                  )}
                  {nextRank.minStrongholds && (
                    <span className={`req-chip ${conqueredNodes.length >= nextRank.minStrongholds ? 'met' : ''}`}>
                      {conqueredNodes.length >= nextRank.minStrongholds ? '✓' : '○'} Fetih: {conqueredNodes.length}/{nextRank.minStrongholds}
                    </span>
                  )}
                </div>
              ) : (
                <p className="item-desc">Anadolu’nun tartışmasız sultanı olarak hüküm sürüyorsun!</p>
              )}
            </div>

            {/* Hero Personal Combat Stats & Tactics */}
            <div className="item-card">
              <div className="item-head">
                <strong>🗡️ Şahsi Savaş Nitelikleri</strong>
                <small>Gün {state.day} • {state.battlesWon} Zafer / {state.battlesLost} Yenilgi</small>
              </div>
              <div className="stat-chips" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span>❤️ Can: <strong>{hero?.hp}/{hero?.maxHp}</strong></span>
                <span>⚔️ Saldırı: <strong>{(hero?.atk || 13) + eqAtk}</strong></span>
                <span>🛡️ Zırh: <strong>{(hero?.def || 8) + eqDef}</strong></span>
                <span>🏆 Turnuva: <strong>{state.tournamentsWon || 0}</strong></span>
              </div>
              <div className="tribe-badges" style={{ marginTop: 4 }}>
                {(state.unlockedTactics || ['hucum']).map((tid) => (
                  <span key={tid} className="mini-tag good">
                    {WAR_TACTICS[tid]?.name || tid}
                  </span>
                ))}
              </div>
            </div>

            {/* Active Companions */}
            <div className="item-card">
              <div className="item-head">
                <strong>🤝 Sadık Yoldaşların ({myCompanions.length}/6)</strong>
              </div>
              <div className="tribe-badges">
                {myCompanions.map((cid) => (
                  <span key={cid} className="mini-tag ally">
                    {COMPANIONS[cid].name} ({COMPANIONS[cid].perkTitle.split('&')[0].trim()})
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'relations' && (
          <div key="relations" className="scroll-list tab-pane-anim">
            <div className="section-label">🤝 Müttefik & Komşu Türkmen Obaları</div>
            {(Object.keys(state.tribes) as TribeId[]).map((tid) => {
              const t = state.tribes[tid];
              const relInfo = getRelationLabel(t.relation);
              return (
                <div key={tid} className="item-card compact">
                  <div className="item-head">
                    <div className="item-title">
                      <span className="banner-dot" style={{ background: t.bannerColor }} />
                      <div>
                        <strong>{t.name}</strong>
                        <small>{t.beyName} • {t.tradePact ? '📜 Ticaret Anlaşmalı' : 'Anlaşma yok'}</small>
                      </div>
                    </div>
                    <span className="lv-pill" style={{ color: relInfo.color, borderColor: relInfo.color }}>
                      {relInfo.label} ({t.relation})
                    </span>
                  </div>
                </div>
              );
            })}
            <button
              className="btn-sm primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                onClose();
                onOpenDiplomacy();
              }}
            >
              🏛️ Tüm Taraflar & Diplomasi (11 Taraf)
            </button>

            {state.worldNews && state.worldNews.length > 0 && (
              <div className="item-card world-news-card tone-omen" style={{ marginTop: 2 }}>
                <div className="item-head">
                  <strong>{state.worldNews[0].icon} Son Anadolu Haberi</strong>
                  <span className="lv-pill">Gün {state.worldNews[0].day}</span>
                </div>
                <p className="item-desc">{state.worldNews[0].headline}</p>
              </div>
            )}

            <div className="section-label" style={{ marginTop: 6 }}>
              ⚔️ Aktif Düşman Kaleleri & Tehditler ({enemyNodes.length} Nokta • {roamingEnemyCount} Gezen Birlik)
            </div>
            {enemyNodes.length === 0 ? (
              <div className="res-highlight good">🏆 Anadolu’da tüm düşman kaleleri ve eşkıya inleri temizlendi!</div>
            ) : (
              enemyNodes.map((en) => {
                const reg = REGIONS.find((r) => r.id === en.regionId);
                const ep = en.enemyPower || 50;
                const diffLabel =
                  power >= ep * 1.15 ? 'Üstünsün' : power >= ep * 0.85 ? 'Denk' : 'Tehlikeli!';
                const diffColor =
                  power >= ep * 1.15 ? '#4ade80' : power >= ep * 0.85 ? '#fbbf24' : '#f87171';
                return (
                  <div key={en.id} className="item-card compact">
                    <div className="item-head">
                      <div>
                        <strong>{en.isBoss ? '💀 ' : en.type === 'fortress' ? '🏰 ' : '☠️ '}{en.name}</strong>
                        <small>{reg?.name} • {en.enemyLeaderName || en.enemyTitle}</small>
                      </div>
                      <span className="lv-pill" style={{ color: diffColor, borderColor: diffColor }}>
                        ⚔ {ep} • {diffLabel}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'lands' && (
          <div key="lands" className="scroll-list tab-pane-anim">
            {/* Economic Balance */}
            <div className="economy-strip">
              <div>
                <span>Günlük Net Akçe</span>
                <strong className={income.akce - upkeep.akce >= 0 ? 'pos' : 'neg'}>
                  {income.akce - upkeep.akce >= 0 ? '+' : ''}{income.akce - upkeep.akce}🪙/gün (+{income.akce} / -{upkeep.akce})
                </strong>
              </div>
              <div>
                <span>Günlük Net Azık</span>
                <strong className={income.azik - upkeep.azik >= 0 ? 'pos' : 'neg'}>
                  {income.azik - upkeep.azik >= 0 ? '+' : ''}{income.azik - upkeep.azik}🍞/gün (+{income.azik} / -{upkeep.azik})
                </strong>
              </div>
            </div>

            <div className="section-label">⛺ Kendi Oban & Fethedilen Topraklar ({conqueredNodes.length + 1} Yerleşke)</div>
            <div className="item-card hero-card">
              <div className="item-head">
                <div>
                  <strong>⛺ {getObaStageName(state)} (Başkent Oban)</strong>
                  <small>Toplam Yapı Seviyesi: {totalObaLv}/18 • Kervanlar: {(state.caravans || []).length}/{MAX_CARAVANS}</small>
                </div>
                <button
                  className="btn-sm primary"
                  onClick={() => {
                    onClose();
                    onOpenOba();
                  }}
                >
                  Otağ
                </button>
              </div>
            </div>

            {conqueredNodes.length === 0 ? (
              <p className="empty-msg">Henüz fethettiğin dış kale/yerleşke yok. Eşkıya inlerini ve kaleleri fethettikçe burada vergi ve garnizonlarıyla listelenir!</p>
            ) : (
              conqueredNodes.map((cn) => {
                const gLv = cn.garrisonLevel || 0;
                const gov = cn.governorId ? COMPANIONS[cn.governorId].name : 'Vali Yok';
                const tax = (cn.dailyIncome?.akce || 0) + (gLv > 0 ? GARRISON_SPECS[gLv - 1].dailyTax : 0);
                return (
                  <div key={cn.id} className="item-card compact">
                    <div className="item-head">
                      <div>
                        <strong>🚩 {cn.name}</strong>
                        <small>Garnizon Sv.{gLv}/3 • Vali: {gov}</small>
                      </div>
                      <span className="lv-pill pos">+{tax}🪙/gün</span>
                    </div>
                  </div>
                );
              })
            )}

            <div className="section-label">💰 Varlıklar & Hazine Envanteri</div>
            <div className="inv-res-grid">
              <div className="inv-res-cell">
                <span>🪙 Akçe</span>
                <strong>{state.akce}</strong>
              </div>
              <div className="inv-res-cell">
                <span>🍞 Azık</span>
                <strong>{state.azik}</strong>
              </div>
              <div className="inv-res-cell">
                <span>🪵 Kereste</span>
                <strong>{state.kereste}</strong>
              </div>
              <div className="inv-res-cell">
                <span>⛓️ Demir</span>
                <strong>{state.demir}</strong>
              </div>
              <div className="inv-res-cell">
                <span>🐪 Kervan</span>
                <strong>{(state.caravans || []).length}</strong>
              </div>
              <div className="inv-res-cell">
                <span>🎒 Ekipman</span>
                <strong>{state.inventory.length + Object.values(state.equipped).filter(Boolean).length}</strong>
              </div>
            </div>
          </div>
        )}

        {tab === 'chronicle' && (
          <div key="chronicle" className="scroll-list tab-pane-anim">
            {/* SEFER KARNESİ DERECE & ÖZET KARTI */}
            <div className="chronicle-grade-card">
              <div className="chronicle-grade-top">
                <div
                  className="grade-medallion"
                  style={{ borderColor: reportCard.grade.color, color: reportCard.grade.color }}
                >
                  <span>{reportCard.grade.letter}</span>
                </div>
                <div className="chronicle-grade-meta">
                  <div className="eyebrow">SEFER KARNESİ • GÜN {reportCard.day}</div>
                  <h3>{reportCard.grade.title}</h3>
                  <small>
                    🏅 {reportCard.unlockedCount} / {reportCard.totalAchievements} Beylik Nişanı Kazanıldı • Sefer Puanı {reportCard.grade.score}/100
                  </small>
                </div>
              </div>
              <div className="ach-master-bar">
                <div
                  className="ach-master-fill"
                  style={{ width: `${Math.round((reportCard.unlockedCount / reportCard.totalAchievements) * 100)}%` }}
                />
              </div>

              <div className="chronicle-report-grid">
                <div className="c-metric">
                  <span><SwordIcon size={11} /> Zafer / Oran</span>
                  <strong>{reportCard.battlesWon} (%{reportCard.winRate})</strong>
                </div>
                <div className="c-metric">
                  <span><BannerIcon size={11} /> Fetih</span>
                  <strong>{reportCard.conqueredCount}/{reportCard.totalStrongholds}</strong>
                </div>
                <div className="c-metric">
                  <span>⚡ Zirve Güç</span>
                  <strong>{reportCard.peakPower}</strong>
                </div>
                <div className="c-metric">
                  <span>🏆 Turnuva</span>
                  <strong>{reportCard.tournamentsWon}</strong>
                </div>
                <div className="c-metric">
                  <span>⛺ Oba Yapı</span>
                  <strong>Sv.{reportCard.totalObaLevel}</strong>
                </div>
                <div className="c-metric">
                  <span>🤝 Müttefik</span>
                  <strong>{reportCard.allyTribesCount}/3</strong>
                </div>
                <div className="c-metric">
                  <span>🛡️ Yoldaş</span>
                  <strong>{reportCard.companionsCount}</strong>
                </div>
                <div className="c-metric">
                  <span>📖 Cengname</span>
                  <strong>{reportCard.booksReadCount}</strong>
                </div>
              </div>
              {reportCard.totalFallen > 0 && (
                <div className="chronicle-fallen-note">
                  🕯️ Bu seferde <strong>{reportCard.totalFallen}</strong> yiğit alp şehit düştü — adları obanın ocağında yaşar.
                </div>
              )}
            </div>

            {/* BEYLİK NİŞANLARI & BAŞARIMLAR */}
            <div className="section-mini-title">🏅 Beylik Nişanları & Başarımlar</div>
            <div className="ach-filter-row">
              {(['all', 'savas', 'fetih', 'yonetim', 'destan'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`ach-filter-chip ${achFilter === cat ? 'active' : ''}`}
                  onClick={() => {
                    sound.playClick();
                    setAchFilter(cat);
                  }}
                >
                  {ACHIEVEMENT_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {ACHIEVEMENTS.filter((a) => achFilter === 'all' || a.category === achFilter)
              .sort((a, b) => {
                const aDone =
                  state.unlockedAchievements?.[a.id] !== undefined || a.getProgress(state).ratio >= 1 ? 1 : 0;
                const bDone =
                  state.unlockedAchievements?.[b.id] !== undefined || b.getProgress(state).ratio >= 1 ? 1 : 0;
                return bDone - aDone;
              })
              .map((ach) => {
                const prog = ach.getProgress(state);
                const unlockedDay = state.unlockedAchievements?.[ach.id];
                const isUnlocked = unlockedDay !== undefined || prog.ratio >= 1;
                return (
                  <div
                    key={ach.id}
                    className={`ach-card tier-${ach.tier} ${isUnlocked ? 'unlocked' : 'locked'}`}
                  >
                    <div className="ach-medal-icon">{ach.icon}</div>
                    <div className="ach-body">
                      <div className="ach-head">
                        <strong>{ach.title}</strong>
                        {isUnlocked ? (
                          <span className="ach-badge earned">
                            ✓ {unlockedDay ? `Gün ${unlockedDay}` : 'Kazanıldı'}
                          </span>
                        ) : (
                          <span className="ach-badge progress">
                            {prog.current}/{prog.target}
                          </span>
                        )}
                      </div>
                      <p className="ach-desc">{ach.desc}</p>
                      {!isUnlocked && (
                        <div className="ach-progress-bar">
                          <div
                            className="ach-progress-fill"
                            style={{ width: `${Math.round(prog.ratio * 100)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {tab === 'glossary' && (
          <div key="glossary" className="scroll-list tab-pane-anim">
            <div className="res-highlight info" style={{ borderColor: dirlikFx.color }}>
              🔥 <strong>Şu Anki Dirlik Etkin ({state.moral}/100 — {dirlikFx.label}):</strong>{' '}
              <span style={{ color: dirlikFx.color, fontWeight: 700 }}>{dirlikFx.summary}</span>
            </div>
            {STAT_GLOSSARY.map((g) => (
              <div key={g.id} className="item-card">
                <div className="item-head">
                  <strong>{g.icon} {g.name}</strong>
                </div>
                <p className="item-desc" style={{ color: '#fef3c7' }}>{g.shortRole}</p>
                <p className="item-desc">{g.details}</p>
                <small style={{ color: '#86efac', fontSize: 10.8 }}>💡 {g.howToGain}</small>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* Custom medieval architectural SVG illustration per building (evolves with level 0..3!) */
const BuildingArtwork: React.FC<{ id: BuildingId; level: number; underConstruction?: boolean }> = ({
  id,
  level,
  underConstruction,
}) => {
  const accent = level >= 3 ? '#fde047' : level === 2 ? '#f59e0b' : level === 1 ? '#d97706' : '#78716c';
  const bgMap: Record<BuildingId, [string, string]> = {
    otag: ['#451a03', '#7f1d1d'],
    kisla: ['#3b1d14', '#6b1d1d'],
    demirci: ['#292524', '#7c2d12'],
    ahir: ['#2e1f14', '#78350f'],
    sifahane: ['#064e3b', '#115e59'],
    ambar: ['#422006', '#713f12'],
    sur: ['#1e293b', '#334155'],
  };
  const [bg1, bg2] = bgMap[id];

  return (
    <div className={`bld-art-wrap ${underConstruction ? 'constructing' : ''}`}>
      <svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">
        <defs>
          <linearGradient id={`bg_${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={bg1} />
            <stop offset="100%" stopColor={bg2} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="11" fill={`url(#bg_${id})`} stroke={accent} strokeWidth="2" />
        {/* Ground strip */}
        <rect x="4" y="48" width="56" height="12" rx="6" fill="rgba(18,12,8,0.45)" />

        {id === 'otag' && (
          <>
            {/* Bey Otağı: Royal Turkmen Yurt evolving with banner & side wings */}
            {level >= 2 && <path d="M8 49 L14 34 L22 34 L24 49 Z" fill="#e7dcc5" stroke="#78350f" strokeWidth="1" />}
            {level >= 2 && <path d="M40 49 L42 34 L50 34 L56 49 Z" fill="#e7dcc5" stroke="#78350f" strokeWidth="1" />}
            <path d="M14 50 L16 32 Q32 16 48 32 L50 50 Z" fill="#f5eedc" stroke="#5c3a21" strokeWidth="1.5" />
            <rect x="15" y="32" width="34" height="4" fill={level >= 3 ? '#0f766e' : '#b91c1c'} />
            <path d="M27 50 L27 39 Q32 35 37 39 L37 50 Z" fill="#451a03" />
            <line x1="32" y1="22" x2="32" y2="8" stroke="#fde047" strokeWidth="2" />
            <path d="M32 9 L45 13 L32 18 Z" fill={level >= 3 ? '#14b8a6' : '#dc2626'} />
          </>
        )}

        {id === 'kisla' && (
          <>
            {/* Oba Kışlası: Military barracks hall with shields, spear rack & battle banner */}
            <path d="M8 29 L32 14 L56 29 Z" fill={level >= 2 ? '#991b1b' : '#78350f'} stroke="#451a03" strokeWidth="1.4" />
            <rect x="12" y="29" width="40" height="21" rx="2" fill={level >= 3 ? '#78716c' : '#854d0e'} stroke="#292524" strokeWidth="1.4" />
            <path d="M27 50 L27 37 Q32 33 37 37 L37 50 Z" fill="#291a10" />
            {/* Crossed spears on left & shield on right */}
            <line x1="16" y1="48" x2="22" y2="33" stroke="#e2e8f0" strokeWidth="1.7" />
            <line x1="22" y1="48" x2="16" y2="33" stroke="#e2e8f0" strokeWidth="1.7" />
            <circle cx="45" cy="40" r="5" fill="#b91c1c" stroke="#fde047" strokeWidth="1.4" />
            <circle cx="45" cy="40" r="1.8" fill="#fde047" />
            {/* Barracks banner */}
            <line x1="32" y1="14" x2="32" y2="6" stroke="#fde047" strokeWidth="1.7" />
            <path d="M32 7 L44 10 L32 13 Z" fill={level >= 3 ? '#fbbf24' : '#dc2626'} />
          </>
        )}

        {id === 'demirci' && (
          <>
            {/* Demirci Ocağı: Glowing stone furnace, chimney, anvil & crossed hammer */}
            <rect x="11" y="24" width="22" height="26" rx="2" fill="#57534e" stroke="#292524" strokeWidth="1.5" />
            <rect x="16" y="12" width="9" height="13" fill="#44403c" />
            <path d="M16 50 L16 36 Q22 30 28 36 L28 50 Z" fill="#f97316" />
            <path d="M19 50 L19 40 Q22 35 25 40 L25 50 Z" fill="#fde047" />
            {/* Steel Anvil */}
            <path d="M36 44 L54 44 L50 49 L40 49 Z" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.2" />
            <rect x="38" y="38" width="15" height="6" rx="1.5" fill="#cbd5e1" />
            <path d="M51 38 L57 40 L51 43 Z" fill="#cbd5e1" />
            {level >= 2 && <circle cx="45" cy="24" r="3" fill="#fde047" opacity="0.85" />}
            {level >= 3 && <circle cx="51" cy="19" r="2.2" fill="#fb923c" opacity="0.9" />}
          </>
        )}

        {id === 'ahir' && (
          <>
            {/* Ahır & Hara: Timber stable barn + paddock fence + horse silhouette */}
            <path d="M10 30 L32 15 L54 30 Z" fill="#92400e" stroke="#451a03" strokeWidth="1.5" />
            <rect x="14" y="30" width="36" height="20" fill="#78350f" stroke="#451a03" strokeWidth="1.3" />
            <rect x="24" y="34" width="16" height="16" fill="#291a10" />
            {/* Horse head silhouette peeking from stable */}
            <path d="M29 48 L30 39 L35 35 L39 38 L36 42 L35 48 Z" fill="#d97706" />
            {/* Paddock rails */}
            <line x1="8" y1="45" x2="22" y2="45" stroke="#d6b48a" strokeWidth="2" />
            <line x1="42" y1="45" x2="56" y2="45" stroke="#d6b48a" strokeWidth="2" />
            {level >= 2 && <path d="M32 15 L32 8 L40 11 L32 14 Z" fill="#fbbf24" />}
          </>
        )}

        {id === 'sifahane' && (
          <>
            {/* Şifahane: Seljuk Healing Dome / Herbal Pavilion with glowing green crescent */}
            <path d="M16 32 Q32 12 48 32 Z" fill={level >= 2 ? '#0d9488' : '#d6c4a3'} stroke="#fef3c7" strokeWidth="1.3" />
            <rect x="14" y="32" width="36" height="18" fill="#efe6d2" stroke="#115e59" strokeWidth="1.4" />
            <path d="M27 50 L27 38 Q32 33 37 38 L37 50 Z" fill="#065f46" />
            {/* Healing herb/crescent emblem */}
            <circle cx="32" cy="23" r="4.5" fill="#4ade80" />
            <circle cx="34" cy="22" r="3.6" fill={level >= 2 ? '#0d9488' : '#d6c4a3'} />
            <path d="M10 49 Q13 40 17 49 M47 49 Q51 40 54 49" stroke="#4ade80" strokeWidth="2" fill="none" />
          </>
        )}

        {id === 'ambar' && (
          <>
            {/* Ambar & Tarla: Granary storehouse + golden wheat sheaves */}
            <rect x="16" y="25" width="32" height="25" rx="2" fill="#a16207" stroke="#422006" strokeWidth="1.4" />
            <path d="M12 26 L32 13 L52 26 Z" fill="#ca8a04" stroke="#422006" strokeWidth="1.4" />
            <rect x="26" y="36" width="12" height="14" fill="#422006" />
            {/* Golden wheat stalks */}
            <path d="M11 50 Q10 38 14 33 M53 50 Q54 38 50 33" stroke="#fde047" strokeWidth="2.2" fill="none" />
            <circle cx="14" cy="33" r="2.2" fill="#fde047" />
            <circle cx="50" cy="33" r="2.2" fill="#fde047" />
            {level >= 2 && <rect x="28" y="20" width="8" height="6" rx="1" fill="#fde047" />}
          </>
        )}

        {id === 'sur' && (
          <>
            {/* Taş Sur & Kule: Palisade -> Watchtower -> Stone Fortress */}
            <rect x="10" y="24" width="12" height="26" fill={level >= 2 ? '#94a3b8' : '#92400e'} stroke="#1e293b" strokeWidth="1.3" />
            <rect x="42" y="24" width="12" height="26" fill={level >= 2 ? '#94a3b8' : '#92400e'} stroke="#1e293b" strokeWidth="1.3" />
            <rect x="20" y="30" width="24" height="20" fill={level >= 2 ? '#cbd5e1' : '#78350f'} stroke="#1e293b" strokeWidth="1.3" />
            {/* Crenellations */}
            <rect x="10" y="20" width="4" height="4" fill="#cbd5e1" />
            <rect x="18" y="20" width="4" height="4" fill="#cbd5e1" />
            <rect x="42" y="20" width="4" height="4" fill="#cbd5e1" />
            <rect x="50" y="20" width="4" height="4" fill="#cbd5e1" />
            {level >= 3 && <rect x="26" y="14" width="12" height="16" fill="#cbd5e1" stroke="#1e293b" strokeWidth="1.2" />}
            <path d="M27 50 L27 38 Q32 33 37 38 L37 50 Z" fill="#1c1917" />
            <line x1="32" y1={level >= 3 ? 14 : 30} x2="32" y2={level >= 3 ? 6 : 18} stroke="#fbbf24" strokeWidth="1.6" />
            <path d={`M32 ${level >= 3 ? 6 : 18} L42 ${level >= 3 ? 9 : 21} L32 ${level >= 3 ? 12 : 24} Z`} fill="#dc2626" />
          </>
        )}

        {underConstruction && (
          <>
            <line x1="8" y1="54" x2="56" y2="14" stroke="#fbbf24" strokeWidth="2.5" strokeDasharray="4 3" />
            <circle cx="52" cy="14" r="7" fill="#f59e0b" />
            <text x="52" y="17.5" textAnchor="middle" fontSize="9" fill="#1c1917" fontWeight="900">🔨</text>
          </>
        )}
      </svg>
    </div>
  );
};

/* ---------- 2B. BEY OTAĞI — FULLSCREEN DİVAN, FERMANLAR & MÜHÜRLER ---------- */
export const DivanHallSheet: React.FC<{
  state: GameState;
  onConveneDivan: () => void;
  onClose: () => void;
}> = ({ state, onConveneDivan, onClose }) => {
  const [sceneExpanded, setSceneExpanded] = useState(false);
  const curRankDef = getRankDef(state.rank);
  const traits = state.beylikTraits || [];
  const pending = state.pendingDivan;
  const daysLeft =
    pending && state.pendingDivanDeadlineDay
      ? Math.max(1, state.pendingDivanDeadlineDay - state.day)
      : null;

  const stagePill = pending
    ? pending.divanGuestTag || `📜 ${pending.speakerName} OTAĞDA BEKLİYOR`
    : `🏛️ ${curRankDef.title.toLocaleUpperCase('tr-TR')} BEY OTAĞI`;
  const councilCount = curRankDef.tier >= 3 ? 8 : 7;

  return (
    <div className="divan-fullscreen-overlay">
      <div className={`divan-fullscreen-shell ${sceneExpanded ? 'is-scene-expanded' : ''}`}>
        <div className="divan-scene-stage">
          <DivanSceneCanvas
            state={state}
            speakerName={pending ? pending.speakerName : state.playerName}
            speakerRole={pending ? pending.speakerRole : curRankDef.title}
            guestTag={stagePill}
            fullscreen
            expanded={sceneExpanded}
            hasActiveGuest={!!pending}
          />
          <div className="divan-stage-topbar">
            <span className="divan-stage-pill">{stagePill}</span>
            <div className="divan-stage-actions">
              <button
                type="button"
                className="divan-stage-btn"
                onClick={() => setSceneExpanded((v) => !v)}
              >
                {sceneExpanded ? '📜 Paneli Aç' : '👁️ Tam Gör'}
              </button>
              <button
                type="button"
                className="divan-stage-close"
                onClick={onClose}
                aria-label="Kapat"
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="divan-stage-caption">
            <span>
              {pending
                ? `📜 ${pending.speakerName} huzurda bekliyor • ${councilCount} kişi otağda`
                : `🔥 Ocak yanıyor • ${councilCount} bey, aksakallı ve alp otağda`}
            </span>
          </div>
        </div>

        <div className="divan-fullscreen-panel divan-hall-fullscreen-panel">
          <div className="sheet-header divan-compact-header">
            <div>
              <div className="eyebrow">
                BEY OTAĞI • {curRankDef.icon} {curRankDef.title.toLocaleUpperCase('tr-TR')}
              </div>
              <h2>🏛️ Otağ Divanı & Fermanlar</h2>
            </div>
            <div className="sheet-header-right">
              <span className="sheet-akce-pill"><AkceIcon size={13} /> {state.akce}</span>
            </div>
          </div>

          {!sceneExpanded && (
            <div className="scroll-list">
              {pending ? (
                <div className="item-card ready-card hero-card">
                  <div className="item-head">
                    <div className="item-title">
                      <span className="emoji">{pending.id.startsWith('tp_') ? '✨' : '📜'}</span>
                      <div>
                        <strong>{pending.title}</strong>
                        <small>
                          {pending.speakerName} Otağda huzurunu bekliyor
                          {daysLeft !== null ? ` • ⏳ ${daysLeft} gün kaldı` : ''}
                        </small>
                      </div>
                    </div>
                  </div>
                  <small style={{ color: '#86efac', fontSize: 11.5, display: 'block', margin: '6px 0 8px' }}>
                    🏛️ Kendi otağında divan toplama prestiji: <strong>+10 Nam, +5 Dirlik</strong> • Kararların risk ve sonuçlarını dikkatle tart!
                  </small>
                  <button className="btn-primary full" onClick={onConveneDivan}>
                    📜 Divanı Topla & Karar Ver!
                  </button>
                </div>
              ) : (
                <div className="item-card">
                  <div className="item-head">
                    <div className="item-title">
                      <span className="emoji">🔥</span>
                      <div>
                        <strong>Otağ Şu An Sakin</strong>
                        <small>
                          Ocak tütüyor, beyler ve aksakallılar istişarede. Yeni elçiler veya dönüm noktaları ulaştığında burada divan toplanır.
                        </small>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* AKTİF OTAĞ FERMANI */}
              <div className="section-mini-title">📜 Aktif Otağ Fermanı</div>
              {state.activeDecree ? (
                <div className="item-card ready-card">
                  <div className="item-head">
                    <div className="item-title">
                      <span className="emoji">{state.activeDecree.icon}</span>
                      <div>
                        <strong>{state.activeDecree.title}</strong>
                        <small>{state.activeDecree.summary}</small>
                      </div>
                    </div>
                    <span className="mini-tag good">⏳ {state.activeDecree.daysRemaining}g</span>
                  </div>
                </div>
              ) : (
                <div className="item-card">
                  <small style={{ color: '#a8a29e' }}>
                    Şu an yürürlükte bir geçici ferman yok. Otağ Divanı toplandığında sefere, ekonomiye veya obaya yön veren fermanlar çıkarabilirsin.
                  </small>
                </div>
              )}

              {/* KALICI BEYLİK MÜHÜRLERİ / YEMİNLERİ */}
              <div className="section-mini-title">👑 Kalıcı Beylik Mühürleri ({traits.length})</div>
              {traits.length > 0 ? (
                traits.map((tid) => {
                  const def = BEYLIK_TRAIT_DEFS[tid];
                  if (!def) return null;
                  return (
                    <div key={tid} className="item-card hero-card">
                      <div className="item-head">
                        <div className="item-title">
                          <span className="emoji">{def.icon}</span>
                          <div>
                            <strong>{def.title}</strong>
                            <small>{def.bonus}</small>
                          </div>
                        </div>
                        <span className="mini-tag good">Kalıcı</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="item-card">
                  <small style={{ color: '#a8a29e' }}>
                    Henüz kalıcı bir beylik mührü vurulmadı. Hikâye dönüm noktalarında vereceğin kararlar beyliğine oyun boyu süren mühürler kazandırır.
                  </small>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 3. OBA İMARI, İNŞA & KERVAN SHEET ---------- */
export const ObaSheet: React.FC<{
  state: GameState;
  onUpgrade: (id: BuildingId) => void;
  onLaunchCaravan: () => void;
  onOpenSmithy?: () => void;
  onClose: () => void;
}> = ({ state, onUpgrade, onLaunchCaravan, onOpenSmithy, onClose }) => {
  const income = getDailyPassiveIncome(state);
  const upkeep = getDailyUpkeep(state);
  const caravans = state.caravans || [];
  const activeBuilds = state.activeConstructions || [];
  const yunusActive = state.companions?.includes('yunus');
  const maxCaravans = getMaxCaravans(state);
  const nextCaravanSpec = getNextCaravanSpec(caravans.length);
  const canLaunchCaravan = maxCaravans > 0;
  const canLaunchNextNow =
    !!nextCaravanSpec &&
    caravans.length < maxCaravans &&
    hasReachedRank(state.rank, nextCaravanSpec.minRank);
  const nextCaravanRankTitle = nextCaravanSpec ? getRankDef(nextCaravanSpec.minRank).title : '';
  const curRankDef = getRankDef(state.rank);
  const totalQueueDays = activeBuilds.reduce((sum, item) => sum + item.daysRemaining, 0);
  const otagNotBuiltYet =
    state.buildings.otag === 0 && !activeBuilds.some((b) => b.buildingId === 'otag');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">
              OBA MİMARI • İNŞA & KERVAN • {curRankDef.icon} {curRankDef.title.toLocaleUpperCase('tr-TR')}
              {curRankDef.dailyTributeAkce > 0 ? ` (+${curRankDef.dailyTributeAkce}🪙/gün)` : ''}
            </div>
            <h2>🔨 {getObaStageName(state)} İmarı</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill"><AkceIcon size={13} /> {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-treasury-strip">
          <span><AkceIcon size={13} /> Akçe: <strong>{state.akce}</strong></span>
          <span><KeresteIcon size={13} /> Kereste: <strong>{state.kereste}</strong></span>
          <span><DemirIcon size={13} /> Demir: <strong>{state.demir}</strong></span>
        </div>

        <div className="economy-strip">
          <div>
            <span>Günlük Gelir</span>
            <strong className="pos">+{income.akce} Akçe • +{income.azik} Azık • +{income.demir} Demir</strong>
          </div>
          <div>
            <span>Günlük Gider</span>
            <strong className="neg">
              -{upkeep.akce} Akçe{upkeep.garrisonAkce > 0 ? ` (Ordu ${upkeep.troopAkce} + Garnizon ${upkeep.garrisonAkce})` : ''} • -{upkeep.azik} Azık
            </strong>
          </div>
        </div>

        <div className="scroll-list">
          {otagNotBuiltYet && (
            <div className="res-highlight good" style={{ fontSize: 11.5 }}>
              ❗ <strong>İlk Yapı Bekliyor:</strong> Oba Mimarı’ndaki ünlem (!) bu yapıyı işaret eder — aşağıdan ilk <strong>Bey Otağı</strong> inşaatını başlatarak bölük kapasiteni (+2) ve günlük vergini aç!
            </div>
          )}

          {activeBuilds.length > 0 && (
            <div className="res-highlight info" style={{ fontSize: 11.5 }}>
              🔨 <strong>Sıralı İnşaat Kuyruğu ({activeBuilds.length} yapı • Toplam ⏳ {totalQueueDays} gün):</strong> Ustalar yapıları sırayla inşa eder — ilk emir önce biter, sonraki emirler sırasını bekler!
            </div>
          )}

          {/* Own Trade Caravans Box (Scales with Rank: Oba Beyi 2, Sancak Beyi 3, Uç Beyi 4!) */}
          <div className="item-card hero-card">
            <div className="item-head">
              <div className="item-title">
                <span className="emoji">🐪</span>
                <div>
                  <strong>Kendi Ticaret Kervanların ({caravans.length}/{Math.max(2, maxCaravans)} • Azami {MAX_CARAVANS})</strong>
                  <small>
                    {!canLaunchCaravan
                      ? '🔒 Oba Beyi rütbesine yükselince kervan kurabilirsin (Oba Beyi: 2, Sancak Beyi: 3, Uç Beyi: 4 kervan)!'
                      : nextCaravanSpec && canLaunchNextNow
                        ? `Sıradaki: ${nextCaravanSpec.routeName} • Günlük +${Math.round(nextCaravanSpec.dailyAkce * (yunusActive ? 1.25 : 1))} Akçe & +${nextCaravanSpec.dailyAzik} Azık${yunusActive ? ' (Yunus +%25!)' : ''}`
                        : nextCaravanSpec
                          ? `🔒 ${caravans.length + 1}. kervan hattı (${nextCaravanSpec.routeName}, +${nextCaravanSpec.dailyAkce}🪙/gün) için ${nextCaravanRankTitle} rütbesi gerekir!`
                          : '✓ Tüm 4 Anadolu ticaret kervan hattı aktif — hazinen akıyor!'}
                  </small>
                </div>
              </div>
              {nextCaravanSpec && (
                <button
                  className="btn-sm primary"
                  disabled={!canLaunchNextNow || state.akce < nextCaravanSpec.costAkce}
                  onClick={onLaunchCaravan}
                >
                  {!canLaunchNextNow ? `🔒 ${nextCaravanRankTitle}` : `Kervan Kur (${nextCaravanSpec.costAkce}🪙)`}
                </button>
              )}
            </div>
            {caravans.length > 0 && (
              <div className="tribe-badges">
                {caravans.map((c) => (
                  <span key={c.id} className="mini-tag good">🐪 {c.routeName} (+{c.dailyAkce}🪙/g)</span>
                ))}
              </div>
            )}
          </div>
          {(Object.keys(BUILDINGS) as BuildingId[]).map((bid) => {
            const def = BUILDINGS[bid];
            const lv = state.buildings[bid];
            const isMax = lv >= def.maxLevel;
            const queueIdx = activeBuilds.findIndex((c) => c.buildingId === bid);
            const activeJob = queueIdx >= 0 ? activeBuilds[queueIdx] : undefined;
            const cumulativeWaitDays =
              queueIdx >= 0
                ? activeBuilds.slice(0, queueIdx + 1).reduce((sum, item) => sum + item.daysRemaining, 0)
                : 0;
            const nextSpec = !isMax ? def.levels[lv] : null;
            const bDisc =
              (state.companions?.includes('balaban') ? 0.85 : 1.0) *
              (state.activeDecree?.id === 'demir_seferi' ? 0.8 : 1.0);
            const cAkce = nextSpec ? Math.round(nextSpec.costAkce * bDisc) : 0;
            const cKereste =
              nextSpec && nextSpec.costKereste > 0
                ? Math.max(1, Math.round(nextSpec.costKereste * bDisc))
                : 0;
            const cDemir =
              nextSpec && nextSpec.costDemir > 0
                ? Math.max(1, Math.round(nextSpec.costDemir * bDisc))
                : 0;
            const canAfford =
              !!nextSpec &&
              !activeJob &&
              state.akce >= cAkce &&
              state.kereste >= cKereste &&
              state.demir >= cDemir;
            const nextTotalIfQueued = nextSpec ? totalQueueDays + nextSpec.buildDays : 0;

            return (
              <div
                key={bid}
                className={`item-card ${activeJob ? 'promo-ready-card' : bid === 'otag' && otagNotBuiltYet ? 'ready-card' : ''}`}
              >
                <div className="item-head">
                  <div className="item-title">
                    <BuildingArtwork id={bid} level={lv} underConstruction={!!activeJob} />
                    <div>
                      <strong>
                        {def.name}
                        {bid === 'otag' && otagNotBuiltYet && <span className="loyal-tag">❗ İlk Yapı</span>}
                      </strong>
                      <small>{lv > 0 ? def.levels[lv - 1].title : 'Henüz kurulmadı'}</small>
                    </div>
                  </div>
                  <span className="lv-pill">Sv. {lv}/{def.maxLevel}</span>
                </div>
                {activeJob ? (
                  <div className="build-progress-box">
                    <div className="build-prog-row">
                      <span>
                        {queueIdx === 0
                          ? `🔨 #1 İnşa Ediliyor: `
                          : `⏳ #${queueIdx + 1} Kuyrukta: `}
                        <strong>{activeJob.title}</strong>
                      </span>
                      <strong className="pos">
                        {queueIdx === 0
                          ? `⏳ ${activeJob.daysRemaining} gün kaldı`
                          : `⏳ Toplam ${cumulativeWaitDays} gün (kendi: ${activeJob.totalDays}g)`}
                      </strong>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill xp"
                        style={{
                          width:
                            queueIdx === 0
                              ? `${Math.max(12, Math.round(((activeJob.totalDays - activeJob.daysRemaining) / Math.max(1, activeJob.totalDays)) * 100))}%`
                              : '6%',
                        }}
                      />
                    </div>
                  </div>
                ) : nextSpec ? (
                  <>
                    <p className="item-desc">Sonraki: <strong>{nextSpec.title}</strong> — {nextSpec.desc}</p>
                    <div className="item-foot">
                      <div className="cost-row">
                        <span className={state.akce < cAkce ? 'lack' : ''}>🪙 {cAkce}</span>
                        <span className={state.kereste < cKereste ? 'lack' : ''}>🪵 {cKereste}</span>
                        <span className={state.demir < cDemir ? 'lack' : ''}>⛓️ {cDemir}</span>
                        <span className="days-chip">
                          ⏳ {nextSpec.buildDays}g{activeBuilds.length > 0 ? ` (kuyrukla ${nextTotalIfQueued}g)` : ''}
                        </span>
                      </div>
                      <button className="btn-sm primary" disabled={!canAfford} onClick={() => onUpgrade(bid)}>
                        {activeBuilds.length > 0 ? 'Kuyruğa Ekle' : lv === 0 ? 'İnşa Başlat' : 'Yükselt'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="item-desc done-text"><Check size={14} /> Azami seviyede!</p>
                )}
                {bid === 'demirci' && lv > 0 && onOpenSmithy && (
                  <div className="item-foot" style={{ marginTop: 4 }}>
                    <small className="pos">⚒️ Artı Basma Sınırı: Azami +{getMaxForgeLevel(lv)}</small>
                    <button className="btn-sm secondary" onClick={onOpenSmithy}>
                      ⚒️ Demircide Artı (+) Bas
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------- 3C. DEDICATED SMITHY SHEET (DEMİRCİ OCAĞI — YALNIZCA BURADA ARTI (+) BASILIR!) ---------- */
export const SmithySheet: React.FC<{
  state: GameState;
  onForgeUpgrade: (slot: 'weapon' | 'armor' | 'helmet') => void;
  onOpenOba?: () => void;
  onClose: () => void;
}> = ({ state, onForgeUpgrade, onOpenOba, onClose }) => {
  const [forgeAnim, setForgeAnim] = useState<{
    slot: 'weapon' | 'armor' | 'helmet';
    itemName: string;
    fromLv: number;
    toLv: number;
    gainText: string;
    key: number;
  } | null>(null);
  const demirciLv = state.buildings.demirci || 0;
  const maxForgeLv = getMaxForgeLevel(demirciLv);

  const forgeSlots: { key: 'armor' | 'helmet' | 'weapon'; label: string; icon: string; gainText: string }[] = [
    { key: 'armor', label: 'Gövde Zırhı', icon: '🛡️', gainText: '+3🛡 +1⚔' },
    { key: 'helmet', label: 'Miğfer / Tolga', icon: '🪖', gainText: '+3🛡 +1⚔' },
    { key: 'weapon', label: 'Silah', icon: '⚔️', gainText: '+3⚔ +1🛡' },
  ];

  const nextCapNeededBuildingLv = (curPlus: number): number | null => {
    if (curPlus >= 6) return null;
    if (curPlus < 2) return 1;
    if (curPlus < 4) return 2;
    return 3;
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">OBA DEMİRCİ OCAĞI • ZIRH & SİLAH GELİŞTİRME</div>
            <h2><AnvilIcon size={17} /> Demirci & Artı (+) Basma</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill"><AkceIcon size={13} /> {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-treasury-strip">
          <span><AkceIcon size={13} /> Akçe: <strong>{state.akce}</strong></span>
          <span><DemirIcon size={13} /> Demir: <strong>{state.demir}</strong></span>
        </div>

        <div className="smithy-cap-bar">
          <div>
            <span>Demirci Ocağı Seviyesi</span>
            <strong>⚒️ Sv. {demirciLv}/3 {demirciLv > 0 ? `— ${BUILDINGS.demirci.levels[demirciLv - 1].title}` : '— Kurulmadı'}</strong>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span>Azami Artı Sınırı</span>
            <strong className={maxForgeLv > 0 ? 'pos' : 'neg'}>
              {maxForgeLv > 0 ? `Azami +${maxForgeLv}` : 'Kilitli (+0)'}
            </strong>
          </div>
        </div>

        <div className="info-note" style={{ fontSize: 11 }}>
          ⚒️ Artı (+) basma yalnızca <strong>Demirci Ocağı</strong>’nda <strong>Akçe + Demir</strong> ile yapılır. Akçe maliyeti ekipmanın <strong>kalitesine (Sıradan → Efsanevi)</strong> ve artı seviyesine göre artar. Demirci sınırı: <strong>Sv.1 → +2</strong> • <strong>Sv.2 → +4</strong> • <strong>Sv.3 → +6</strong>.
        </div>

        {forgeAnim && (
          <div key={forgeAnim.key} className="forge-burst-banner">
            <span className="forge-hammer-anim">🔨</span>
            <div className="forge-burst-text">
              <strong>✨ {forgeAnim.itemName} +{forgeAnim.fromLv} → +{forgeAnim.toLv} DÖVÜLDÜ!</strong>
              <small>Örste çelik su verildi • {forgeAnim.gainText} güç eklendi</small>
            </div>
            <span className="forge-spark-badge">+{forgeAnim.toLv}</span>
          </div>
        )}

        <div className="scroll-list">
          {!isFeatureUnlocked(state, 'smithy') ? (
            <div className="item-card ready-card">
              <div className="item-head">
                <div className="item-title">
                  <span className="emoji">🔒</span>
                  <div>
                    <strong>Demirci (+) Basma 2. Rütbede Açılır</strong>
                    <small>
                      Zırh ve silahlarına artı (+) basmak için önce <strong>Bölük Komutanı (2. Rütbe)</strong> rütbesine yüksel, ardından obana Demirci Ocağı kur!
                    </small>
                  </div>
                </div>
              </div>
            </div>
          ) : demirciLv === 0 ? (
            <div className="item-card ready-card">
              <div className="item-head">
                <div className="item-title">
                  <BuildingArtwork id="demirci" level={0} />
                  <div>
                    <strong>Demirci Ocağı Henüz Kurulmadı</strong>
                    <small>Zırhlarına ve silahlarına artı (+) basmak için önce Oba Mimarı’ndan Demirci Ocağı (Sv.1) inşa etmelisin.</small>
                  </div>
                </div>
              </div>
              {onOpenOba && (
                <button
                  className="btn-primary full"
                  onClick={() => {
                    sound.playClick();
                    onOpenOba();
                  }}
                >
                  🔨 Oba Mimarı’na Git & Demirci Kur
                </button>
              )}
            </div>
          ) : (
            forgeSlots.map(({ key, label, icon, gainText }) => {
              const it = state.equipped[key];
              if (!it) {
                return (
                  <div key={key} className="item-card compact" style={{ opacity: 0.72 }}>
                    <div className="item-head">
                      <div>
                        <strong>{icon} {label} — Kuşanılmamış</strong>
                        <small>Geliştirmek için önce Envanter’den bir {label.toLocaleLowerCase('tr-TR')} kuşan.</small>
                      </div>
                    </div>
                  </div>
                );
              }

              const curPlus = it.upgradeLevel || 0;
              const qMeta = EQUIPMENT_QUALITY_META[it.rarity] || EQUIPMENT_QUALITY_META.siradan;
              const cost = getForgeCost(curPlus, demirciLv, it.rarity);
              const neededDemirci = nextCapNeededBuildingLv(curPlus);
              const cappedByBuilding = !cost && curPlus < 6 && neededDemirci !== null;
              const canAfford =
                !!cost &&
                state.akce >= cost.akce &&
                state.demir >= cost.demir;
              const isJustForged = forgeAnim?.slot === key;

              return (
                <div
                  key={key}
                  className={`item-card rarity-${it.rarity} ${isJustForged ? 'smithy-forged-flash' : ''}`}
                >
                  <div className="item-head">
                    <div>
                      <div className="eq-title-row">
                        <strong>{icon} {it.name}</strong>
                        <span
                          className="eq-quality-badge"
                          style={{ color: qMeta.color, background: qMeta.bg, borderColor: qMeta.color }}
                        >
                          {qMeta.stars} {qMeta.label}
                        </span>
                      </div>
                      <small>
                        {label} • Mevcut: <strong>+{it.atkBonus}⚔ +{it.defBonus}🛡</strong> • Geliştirme: <strong>+{curPlus} / +{maxForgeLv}</strong>
                      </small>
                    </div>
                    <span className={`lv-pill ${isJustForged ? 'forge-lv-pop' : ''}`}>+{curPlus}</span>
                  </div>

                  {cost ? (
                    <div className="item-foot" style={{ marginTop: 6 }}>
                      <div className="cost-row">
                        <span className={state.akce < cost.akce ? 'lack' : ''}>🪙 {cost.akce}</span>
                        <span className={state.demir < cost.demir ? 'lack' : ''}>⛓️ {cost.demir}</span>
                        <span className="pos">({gainText})</span>
                      </div>
                      <button
                        className="btn-sm primary"
                        disabled={!canAfford}
                        onClick={() => {
                          const cleanName = it.name.replace(/\s+\+\d+$/, '');
                          const animKey = Date.now() + Math.random();
                          onForgeUpgrade(key);
                          setForgeAnim({
                            slot: key,
                            itemName: cleanName,
                            fromLv: curPlus,
                            toLv: curPlus + 1,
                            gainText,
                            key: animKey,
                          });
                          window.setTimeout(() => {
                            setForgeAnim((cur) => (cur?.key === animKey ? null : cur));
                          }, 2200);
                        }}
                      >
                        ⚒️ +{curPlus + 1} Bas
                      </button>
                    </div>
                  ) : cappedByBuilding ? (
                    <div className="res-highlight warn" style={{ fontSize: 11, marginTop: 6 }}>
                      🔒 <strong>+{curPlus + 1}</strong> için Oba Mimarı’ndan <strong>Demirci Ocağı Sv.{neededDemirci}</strong> inşa etmelisin!
                    </div>
                  ) : (
                    <p className="item-desc done-text" style={{ marginTop: 4 }}>
                      ★ Azami +6 ustalığa ulaştı!
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 3B. CONQUERED STRONGHOLD SETTLEMENT MANAGEMENT SHEET ---------- */
export const StrongholdManageSheet: React.FC<{
  state: GameState;
  node: MapNode;
  onUpgradeGarrison: (nodeId: string) => void;
  onAssignGovernor: (nodeId: string, cid: CompanionId | null) => void;
  onStationSoldier: (nodeId: string, soldierId: string) => void;
  onWithdrawSoldier: (nodeId: string, soldierId: string) => void;
  onRestHere: (nodeId: string) => void;
  onRecruitHere: (role: SoldierRole) => void;
  onClose: () => void;
}> = ({
  state,
  node,
  onUpgradeGarrison,
  onAssignGovernor,
  onStationSoldier,
  onWithdrawSoldier,
  onRestHere,
  onRecruitHere,
  onClose,
}) => {
  const [recruitMsg, setRecruitMsg] = useState<string | null>(null);
  const gLv = node.garrisonLevel || 0;
  const gBuild = node.garrisonConstruction || null;
  const nextG = !gBuild && gLv < GARRISON_SPECS.length ? GARRISON_SPECS[gLv] : null;
  const disc = state.companions?.includes('balaban') ? 0.85 : 1.0;
  const gAkce = nextG ? Math.round(nextG.akce * disc) : 0;
  const gKer = nextG ? Math.max(1, Math.round(nextG.kereste * disc)) : 0;
  const gDem = nextG ? Math.max(1, Math.round(nextG.demir * disc)) : 0;
  const canUp = !!nextG && !gBuild && state.akce >= gAkce && state.kereste >= gKer && state.demir >= gDem;
  const curGov = node.governorId ? COMPANIONS[node.governorId] : null;
  const myComps = state.companions || [];
  const cap = getSquadCap(state);
  const govTaxMult = node.governorId === 'yunus' ? 1.35 : 1.0;
  const baseTax = (node.dailyIncome?.akce || 0) + (gLv > 0 ? GARRISON_SPECS[gLv - 1].dailyTax : 0);
  const totalTax = Math.round(baseTax * govTaxMult);
  const localRoles: SoldierRole[] = node.type === 'fortress' ? ['acemi', 'alp', 'kemankes'] : ['acemi', 'alp'];
  const stationed = node.garrisonSoldiers || [];
  const garrisonCap = getNodeGarrisonCap(node);
  const defensePower = getNodeGarrisonDefensePower(node, state);
  const raidRisk = getNodeRaidRiskInfo(state, node);
  const curWallPow =
    gLv > 0
      ? Math.round(
          GARRISON_SPECS[gLv - 1].wallPower *
            (node.type === 'fortress' || node.type === 'mongol' ? 1.35 : 1.0)
        )
      : 0;
  const nextWallPow = nextG
    ? Math.round(
        nextG.wallPower * (node.type === 'fortress' || node.type === 'mongol' ? 1.35 : 1.0)
      )
    : 0;
  const nextWallDelta = nextG ? Math.max(0, nextWallPow - curWallPow) : 0;
  const garrisonDailyUpkeep =
    (gLv > 0 ? GARRISON_SPECS[gLv - 1].dailyUpkeep : 0) +
    stationed.reduce((acc, s) => acc + Math.max(1, Math.round(getSoldierEffectiveUpkeep(s) * 0.5)), 0);
  const recruitQuota = getSettlementRecruitQuota(state, node.id);

  // Regular squad soldiers eligible to be stationed (grouped by role for quick 1-tap garrisoning)
  const stationableByRole = (['acemi', 'alp', 'kemankes', 'usta_kemankes', 'akinci', 'sipahi', 'bolukbasi'] as SoldierRole[])
    .map((rid) => {
      const list = state.soldiers.filter((s) => s.role === rid && !s.isHero && !s.isCompanion && !s.isNonCombatant);
      return { role: rid, list };
    })
    .filter((g) => g.list.length > 0);

  const stationedByRole = (['acemi', 'alp', 'kemankes', 'usta_kemankes', 'akinci', 'sipahi', 'bolukbasi'] as SoldierRole[])
    .map((rid) => {
      const list = stationed.filter((s) => s.role === rid);
      return { role: rid, list };
    })
    .filter((g) => g.list.length > 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow" style={{ color: '#86efac' }}>🚩 FETHEDİLMİŞ YERLEŞKE • SENİN SANCAĞIN</div>
            <h2>{node.name}</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill"><AkceIcon size={13} /> {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-treasury-strip">
          <span><AkceIcon size={13} /> Akçe: <strong>{state.akce}</strong></span>
          <span><KeresteIcon size={13} /> Kereste: <strong>{state.kereste}</strong></span>
          <span><DemirIcon size={13} /> Demir: <strong>{state.demir}</strong></span>
        </div>

        <div className="economy-strip">
          <div>
            <span>Günlük Yerleşke Geliri</span>
            <strong className="pos">
              +{totalTax}🪙
              {node.dailyIncome?.azik ? ` • +${node.dailyIncome.azik}🍞` : ''}
              {node.dailyIncome?.demir ? ` • +${node.dailyIncome.demir}⛓️` : ''}
              {node.dailyIncome?.kereste ? ` • +${node.dailyIncome.kereste}🪵` : ''}
            </strong>
          </div>
          <div>
            <span>Savunma & Baskın Riski</span>
            <strong>
              🛡️ {defensePower} (Sv.{gLv} • {stationed.length}/{garrisonCap}) •{' '}
              <em style={{ color: raidRisk.color, fontStyle: 'normal' }}>Risk: {raidRisk.label}</em>
            </strong>
          </div>
        </div>

        <div className="scroll-list">
          {/* 1. Garrison Fortification (Multi-day construction!) */}
          <div className="item-card hero-card">
            <div className="item-head">
              <div className="item-title">
                <BuildingArtwork id="sur" level={gLv} underConstruction={!!gBuild} />
                <div>
                  <strong>Garnizon & Tahkimat (Sv. {gLv}/3)</strong>
                  <small>
                    {gLv > 0
                      ? `${GARRISON_SPECS[gLv - 1].title} • +${curWallPow}🛡️ Sur • +${GARRISON_SPECS[gLv - 1].dailyTax}🪙 / -${garrisonDailyUpkeep}🪙 bakım • Kapasite ${garrisonCap} er`
                      : `Henüz tahkimat kurulmadı • Kapasite ${garrisonCap} er`}
                  </small>
                </div>
              </div>
              {gBuild ? (
                <span className="lv-pill">⏳ {gBuild.daysRemaining}g</span>
              ) : nextG ? (
                <button className="btn-sm primary" disabled={!canUp} onClick={() => onUpgradeGarrison(node.id)}>
                  İnşa ({nextG.buildDays}g)
                </button>
              ) : (
                <span className="lv-pill done-text">Azami ✓</span>
              )}
            </div>
            {gBuild ? (
              <div className="build-progress-box" style={{ marginTop: 6 }}>
                <div className="build-prog-row">
                  <span>🔨 İnşa Ediliyor: <strong>{gBuild.title} (Sv.{gBuild.targetLevel})</strong></span>
                  <strong className="pos">⏳ {gBuild.daysRemaining}/{gBuild.totalDays} gün kaldı</strong>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill xp"
                    style={{
                      width: `${Math.max(12, Math.round(((gBuild.totalDays - gBuild.daysRemaining) / Math.max(1, gBuild.totalDays)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            ) : nextG ? (
              <div className="item-foot">
                <div className="cost-row">
                  <span className={state.akce < gAkce ? 'lack' : ''}>🪙 {gAkce}</span>
                  <span className={state.kereste < gKer ? 'lack' : ''}>🪵 {gKer}</span>
                  <span className={state.demir < gDem ? 'lack' : ''}>⛓️ {gDem}</span>
                  <span className="days-chip">⏳ {nextG.buildDays}g</span>
                </div>
                <small style={{ color: '#fde68a' }}>
                  +{nextWallDelta}🛡️ Sur • +{nextG.dailyTax}🪙/-{nextG.dailyUpkeep}🪙 bakım • +3 er
                </small>
              </div>
            ) : null}
          </div>

          {/* 1B. Station / Withdraw Garrison Soldiers (Real Defense Impact!) */}
          <div className="item-card">
            <div className="item-head">
              <div>
                <strong>🛡️ Garnizon Birliği ({stationed.length}/{garrisonCap} Asker)</strong>
                <small>
                  Buraya bıraktığın askerler yerleşkenin savunma gücünü doğrudan artırır (Şu an: <strong>🛡️ {defensePower}</strong>) ve düşman baskınlarını kırar!
                </small>
              </div>
            </div>

            {stationedByRole.length > 0 ? (
              <div className="garrison-troop-grid">
                {stationedByRole.map(({ role, list }) => {
                  const def = SOLDIER_ROLES[role];
                  const meta = getUnitTypeMeta(role);
                  const roleTotalPow = list.reduce(
                    (acc, s) => acc + getSoldierGarrisonPower(s, node, state),
                    0
                  );
                  return (
                    <div key={`st_${role}`} className="garrison-troop-chip stationed">
                      <span>
                        {meta.icon} <strong>{def.name} ×{list.length}</strong>{' '}
                        <em style={{ color: '#86efac', fontStyle: 'normal', fontSize: 10.5 }}>(+{roleTotalPow}🛡️)</em>
                      </span>
                      <button
                        className="btn-sm secondary"
                        disabled={state.soldiers.length >= cap}
                        onClick={() => onWithdrawSoldier(node.id, list[0].id)}
                      >
                        {state.soldiers.length >= cap ? 'Bölük Dolu' : '← Geri Al'}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <small style={{ color: '#a8a29e', display: 'block', marginTop: 6 }}>
                Henüz bu yerleşkeye asker bırakılmadı — aşağıdan bölüğünden asker bırakabilirsin.
              </small>
            )}

            {stationableByRole.length > 0 && (
              <>
                <div className="section-mini-title" style={{ marginTop: 8 }}>Bölüğünden Asker Bırak ({state.soldiers.length}/{cap})</div>
                <div className="garrison-troop-grid">
                  {stationableByRole.map(({ role, list }) => {
                    const def = SOLDIER_ROLES[role];
                    const meta = getUnitTypeMeta(role);
                    const oneGain = getSoldierGarrisonPower(list[0], node, state);
                    return (
                      <div key={`lv_${role}`} className="garrison-troop-chip">
                        <span>
                          {meta.icon} {def.name} ({list.length}){' '}
                          <em style={{ color: '#fde68a', fontStyle: 'normal', fontSize: 10.5 }}>+{oneGain}🛡️</em>
                        </span>
                        <button
                          className="btn-sm primary"
                          disabled={stationed.length >= garrisonCap}
                          onClick={() => onStationSoldier(node.id, list[0].id)}
                        >
                          {stationed.length >= garrisonCap ? 'Garnizon Dolu' : 'Bırak →'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* 2. Governor Assignment */}
          <div className="item-card">
            <div className="item-head">
              <div>
                <strong>👑 Yerleşke Valisi</strong>
                <small>
                  {curGov
                    ? `${curGov.name} — ${curGov.id === 'yunus' ? '+%35 Vergi Geliri' : curGov.id === 'balaban' ? 'Kale Baskın Savunması (+110 🛡️)' : 'Düzen & Dirlik (+45 🛡️)'}`
                    : 'Henüz vali atanmadı'}
                </small>
              </div>
            </div>
            <div className="gov-pills" style={{ marginTop: 6 }}>
              {myComps.map((cid) => {
                const active = node.governorId === cid;
                return (
                  <button
                    key={cid}
                    className={`gov-chip ${active ? 'active' : ''}`}
                    onClick={() => onAssignGovernor(node.id, active ? null : cid)}
                  >
                    {active ? '✓ ' : ''}
                    {COMPANIONS[cid].name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Garrison Rest & Recovery */}
          <div className="item-card">
            <div className="item-head">
              <div>
                <strong>⛺ Yerleşkede Dinlen & İkmal</strong>
                <small>Kendi toprağında güvenli dinlenme (+38+ Can, yaralı iyileşmesi, +10 Dirlik, 1 vakit)</small>
              </div>
              <button className="btn-sm primary" onClick={() => onRestHere(node.id)}>
                Dinlen
              </button>
            </div>
          </div>

          {/* 4. Local Garrison Recruits (With Settlement Cooldown!) */}
          <div className="item-card">
            <div className="item-head">
              <div>
                <strong>🛡️ Yerel Gönüllü Topla ({state.soldiers.length}/{cap})</strong>
                <small>
                  {recruitQuota.onCooldown
                    ? `⏳ Yeni gönüllüler için ${recruitQuota.daysUntilReset} oyun günü bekle`
                    : `Bu yerleşkede kalan kontenjan: ${recruitQuota.remaining}/${recruitQuota.maxBatch} asker`}
                </small>
              </div>
            </div>
            {recruitMsg && <div className="res-highlight good feedback-pop" style={{ marginTop: 6 }}>{recruitMsg}</div>}
            <div className="promo-row" style={{ marginTop: 8 }}>
              {localRoles.map((rid) => {
                const def = SOLDIER_ROLES[rid];
                const meta = getUnitTypeMeta(rid);
                const full = state.soldiers.length >= cap;
                const locked = !hasReachedRank(state.rank, def.minRank);
                return (
                  <button
                    key={rid}
                    className="btn-sm primary"
                    disabled={full || locked || recruitQuota.onCooldown || state.akce < def.recruitCost}
                    onClick={() => {
                      onRecruitHere(rid);
                      setRecruitMsg(`✓ +1 ${def.name} yerleşkenden birliğe katıldı!`);
                      window.setTimeout(() => setRecruitMsg(null), 2200);
                    }}
                  >
                    {recruitQuota.onCooldown
                      ? `⏳ ${recruitQuota.daysUntilReset}g Bekle`
                      : `${meta.icon} ${def.name} (${def.recruitCost}🪙)`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function getUnitTypeMeta(
  role: SoldierRole,
  isHero?: boolean,
  heroIsMounted?: boolean
): { kind: 'infantry' | 'archer' | 'cavalry'; icon: string; label: string } {
  if (isHero || role === 'bey') {
    return heroIsMounted
      ? { kind: 'cavalry', icon: '🐎', label: 'Süvari' }
      : { kind: 'infantry', icon: '⚔', label: 'Piyade' };
  }
  if (role === 'kemankes' || role === 'usta_kemankes') {
    return { kind: 'archer', icon: '🏹', label: 'Okçu' };
  }
  if (role === 'akinci' || role === 'sipahi') {
    return { kind: 'cavalry', icon: '🐎', label: 'Süvari' };
  }
  return { kind: 'infantry', icon: '⚔', label: 'Piyade' };
}

/* ---------- 4. SQUAD & COMPANIONS SHEET (Recruiting strictly via Settlements!) ---------- */
export const SquadSheet: React.FC<{
  state: GameState;
  initialTab?: 'troops' | 'companions' | 'ascension';
  onPromote: (soldierId: string, role: SoldierRole) => void;
  onRecruitCompanion: (id: CompanionId) => void;
  onClose: () => void;
}> = ({
  state,
  initialTab = 'troops',
  onPromote,
  onRecruitCompanion,
  onClose,
}) => {
  const [tab, setTab] = useState<'troops' | 'companions' | 'ascension'>(initialTab);
  const [promoToast, setPromoToast] = useState<string | null>(null);
  const [lastPromotedId, setLastPromotedId] = useState<string | null>(null);
  const cap = getSquadCap(state);
  const rankIdx = getRankIndex(state.rank);
  const curRank = RANKS[rankIdx] || RANKS[0];
  const nextRank = RANKS[rankIdx + 1];
  const totalObaLevels = getTotalObaLevel(state);
  const conqueredCount = getConqueredStrongholdsCount(state);
  const myCompanions = state.companions || ['turgut'];

  const buildRankReqItems = (rk: (typeof RANKS)[number]) => {
    const items: { label: string; cur: number; req: number; met: boolean }[] = [
      { label: '👑 Nam', cur: state.nam, req: rk.minNam, met: state.nam >= rk.minNam },
    ];
    if (rk.minAkce) {
      items.push({ label: '🪙 Akçe', cur: state.akce, req: rk.minAkce, met: state.akce >= rk.minAkce });
    }
    if (rk.minObaLevels) {
      items.push({
        label: '⛺ Oba Yapı',
        cur: totalObaLevels,
        req: rk.minObaLevels,
        met: totalObaLevels >= rk.minObaLevels,
      });
    }
    if (rk.minBattles) {
      items.push({
        label: '⚔️ Zafer',
        cur: state.battlesWon,
        req: rk.minBattles,
        met: state.battlesWon >= rk.minBattles,
      });
    }
    if (rk.minStrongholds) {
      items.push({
        label: '🚩 Fetih',
        cur: conqueredCount,
        req: rk.minStrongholds,
        met: conqueredCount >= rk.minStrongholds,
      });
    }
    return items;
  };
  const promotableCount = getPromotableSoldiersCount(state);
  const heroIsMounted = curRank.mapMounted || !!state.equipped.mount;
  const classCounts = state.soldiers.reduce(
    (acc, s) => {
      if (s.isNonCombatant) {
        acc.support += 1;
        return acc;
      }
      if (s.isHero || s.role === 'bey') {
        if (heroIsMounted) acc.cav += 1;
        else acc.inf += 1;
      } else if (s.role === 'kemankes' || s.role === 'usta_kemankes') {
        acc.arc += 1;
      } else if (s.role === 'akinci' || s.role === 'sipahi') {
        acc.cav += 1;
      } else {
        acc.inf += 1;
      }
      return acc;
    },
    { inf: 0, arc: 0, cav: 0, support: 0 }
  );
  const freeSlots = Math.max(0, cap - state.soldiers.length);

  const handleQuickPromote = (soldierId: string, targetRole: SoldierRole) => {
    const td = SOLDIER_ROLES[targetRole];
    onPromote(soldierId, targetRole);
    setLastPromotedId(soldierId);
    setPromoToast(`🎖️ ${td.name} rütbesine terfi etti! (+6 Nam)`);
    window.setTimeout(() => {
      setLastPromotedId((cur) => (cur === soldierId ? null : cur));
    }, 900);
    window.setTimeout(() => {
      setPromoToast((cur) => (cur === `🎖️ ${td.name} rütbesine terfi etti! (+6 Nam)` ? null : cur));
    }, 2200);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div className="hero-header-row">
            <img src={PORTRAIT_PATHS.hero} alt="Bey" className="mini-avatar" />
            <div>
              <div className="eyebrow">
                {curRank.icon} {curRank.title.toLocaleUpperCase('tr-TR')} (AŞAMA {curRank.tier}/6) • {state.soldiers.length}/{cap} ASKER
              </div>
              <h2>{state.playerName}</h2>
            </div>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill">🪙 {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="rank-bar-box">
          <div className="rank-row">
            <span>
              Nam: <strong>{state.nam}</strong>
              {curRank.powerBonusPct > 0 && <em className="pos"> • +%{curRank.powerBonusPct} Ordu Gücü</em>}
            </span>
            <span>{nextRank ? `Sonraki: ${nextRank.icon} ${nextRank.title} (${nextRank.minNam})` : '🌟 Anadolu Sultanı!'}</span>
          </div>
          <div className="xp-track">
            <div
              className="xp-fill"
              style={{
                width: nextRank
                  ? `${Math.min(100, Math.max(4, ((state.nam - curRank.minNam) / (nextRank.minNam - curRank.minNam)) * 100))}%`
                  : '100%',
              }}
            />
          </div>
          {nextRank && (
            <div className="rank-reqs-grid" style={{ marginTop: 6 }}>
              {buildRankReqItems(nextRank).map((req) => (
                <span key={req.label} className={`rank-req-chip ${req.met ? 'met' : 'unmet'}`}>
                  {req.met ? '✓' : '✗'} {req.label}: {req.cur}/{req.req}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="squad-class-strip">
          <div className="scs-counts">
            <span><SwordIcon size={13} /> Piyade: <strong>{classCounts.inf}</strong></span>
            <span><BowIcon size={13} /> Okçu: <strong>{classCounts.arc}</strong></span>
            <span><HorseIcon size={13} /> Atlı: <strong>{classCounts.cav}</strong></span>
            {classCounts.support > 0 && <span><YurtIcon size={13} /> Destek: <strong>{classCounts.support}</strong></span>}
          </div>
          <div className={`scs-cap ${freeSlots === 0 ? 'full' : ''}`}>
            Sınır: <strong>{state.soldiers.length}/{cap}</strong>
            <small>{freeSlots > 0 ? ` (${freeSlots} boş)` : ' (Dolu)'}</small>
          </div>
        </div>

        <div className="tab-strip">
          <button
            className={tab === 'troops' ? 'active' : ''}
            onClick={() => { if (tab !== 'troops') { sound.playTabSwitch(); setTab('troops'); } }}
          >
            <Swords size={12} /> Bölük ({state.soldiers.length})
            {promotableCount > 0 && <span className="inline-promo-pill">↑{promotableCount}</span>}
          </button>
          <button
            className={tab === 'companions' ? 'active' : ''}
            onClick={() => { if (tab !== 'companions') { sound.playTabSwitch(); setTab('companions'); } }}
          >
            <Handshake size={12} /> Yoldaş ({myCompanions.length})
          </button>
          <button
            className={tab === 'ascension' ? 'active' : ''}
            onClick={() => { if (tab !== 'ascension') { sound.playTabSwitch(); setTab('ascension'); } }}
          >
            <NamIcon size={13} /> Yükseliş
          </button>
        </div>

        {tab === 'ascension' && (
          <div key="ascension" className="scroll-list tab-pane-anim">
            <div className="info-note">
              Sıfırdan <strong>Adsız Savaşçı</strong> olarak başlayıp <strong>Anadolu Sultanı</strong> tahtına yüksel! Her rütbe gerçek yeni birlikler, savaş atı/sancak, günlük vergi, muhafız alayı ve özel savaş güçleri açar.
            </div>
            {RANKS.map((rk, idx) => {
              const isCurrent = idx === rankIdx;
              const isUnlocked = idx <= rankIdx;
              const reqItems = buildRankReqItems(rk);
              return (
                <div
                  key={rk.id}
                  className={`item-card ascension-card ${isCurrent ? 'current' : isUnlocked ? 'unlocked' : 'locked'}`}
                >
                  <div className="item-head">
                    <div className="item-title">
                      <span className="emoji">{rk.icon}</span>
                      <div>
                        <strong>{rk.tier}. {rk.title}</strong>
                        <small>
                          {isUnlocked
                            ? 'Bu rütbenin tüm şartları aşıldı ✓'
                            : 'Yükselmek için gereken tüm şartlar:'}
                        </small>
                      </div>
                    </div>
                    <span className={`lv-pill ${isUnlocked ? 'done-text' : ''}`}>
                      {isCurrent ? '⭐ Mevcut' : isUnlocked ? 'Açık ✓' : `🔒 Aşama ${rk.tier}`}
                    </span>
                  </div>
                  {rk.tier > 1 && (
                    <div className="rank-reqs-grid">
                      {reqItems.map((req) => (
                        <span
                          key={req.label}
                          className={`rank-req-chip ${isUnlocked || req.met ? 'met' : 'unmet'}`}
                        >
                          {isUnlocked || req.met ? '✓' : '✗'} {req.label}: {isUnlocked ? req.req : req.cur}/{req.req}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="item-desc">{rk.description}</p>
                  <ul className="ascension-unlocks">
                    {rk.unlocks.map((u, uIdx) => (
                      <li key={uIdx}>{u}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'companions' && (
          <div key="companions" className="scroll-list tab-pane-anim">
            <div className="info-note">
              Özel yoldaşlar tüm bölüğüne kalıcı pasif yetenekler kazandırır. Bulundukları şehre/obaya gidip <strong>içeride meydanda doğrudan konuşarak</strong> veya buradan bölüğüne katabilirsin!
            </div>
            {(Object.keys(COMPANIONS) as CompanionId[]).map((cid) => {
              const def = COMPANIONS[cid];
              const owned = myCompanions.includes(cid);
              const locNode = state.nodes.find((n) => n.id === def.recruitNodeId);
              const locRegion = locNode ? REGIONS.find((r) => r.id === locNode.regionId) : null;
              const isHere = state.currentNodeId === def.recruitNodeId;
              const squadFull = state.soldiers.length >= cap;
              return (
                <div key={cid} className={`item-card ${owned ? 'hero-card' : ''}`}>
                  <div className="item-head">
                    <div className="item-title">
                      <img src={PORTRAIT_PATHS[def.portrait]} alt={def.name} className="quest-avatar" />
                      <div>
                        <strong>{def.name} — {def.title}</strong>
                        <small className="pos">
                          {def.perkTitle} • {def.isCombatant ? '⚔️ Savaşçı Yoldaş' : '⛺ Destek Yoldaş'}
                        </small>
                      </div>
                    </div>
                    {owned ? (
                      <span className="lv-pill">Yanında ✓</span>
                    ) : isHere ? (
                      <button
                        className="btn-sm primary"
                        disabled={state.akce < def.recruitCost || squadFull}
                        onClick={() => onRecruitCompanion(cid)}
                      >
                        {squadFull ? 'Bölük Dolu' : `Kat (${def.recruitCost}🪙)`}
                      </button>
                    ) : (
                      <span className="lv-pill">📍 {locNode?.name} ({locRegion?.name.split(' ')[0]})</span>
                    )}
                  </div>
                  <p className="item-desc">{def.perkDesc}</p>
                  <small style={{ color: '#c5a373', fontStyle: 'italic' }}>{def.quote}</small>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'troops' && (
          <div key="troops" className="scroll-list tab-pane-anim">
            {promoToast && (
              <div className="res-highlight good feedback-pop">
                {promoToast}
              </div>
            )}
            {promotableCount > 0 && !promoToast && (
              <div className="res-highlight info" style={{ fontSize: 11.5 }}>
                🎖️ <strong>{promotableCount} asker</strong> rütbe atlamaya hazır! Aşağıdan tek dokunuşla terfi ettirebilirsin.
              </div>
            )}
            {(() => {
              const heroMounted = getRankDef(state.rank).mapMounted || !!state.equipped.mount;
              const namedMembers = state.soldiers.filter(
                (s) => s.isHero || s.isCompanion || s.name === 'Turgut'
              );
              const regularSoldiers = state.soldiers.filter(
                (s) => !s.isHero && !s.isCompanion && s.name !== 'Turgut'
              );
              const roleOrder: SoldierRole[] = [
                'bolukbasi',
                'sipahi',
                'akinci',
                'usta_kemankes',
                'alp',
                'kemankes',
                'acemi',
              ];
              const groupedRegulars = roleOrder
                .map((role) => ({
                  role,
                  members: regularSoldiers.filter((s) => s.role === role),
                }))
                .filter((g) => g.members.length > 0);

              const renderPromoOptions = (soldierId: string, roleDef: typeof SOLDIER_ROLES[SoldierRole]) => (
                <div className="promo-options-list">
                  {roleDef.promotesTo.map((targetRole) => {
                    const td = SOLDIER_ROLES[targetRole];
                    const targetMeta = getUnitTypeMeta(targetRole);
                    const cost = Math.round(td.recruitCost * 0.45);
                    const locked =
                      !!td.requiresBuilding &&
                      (state.buildings[td.requiresBuilding.id] || 0) < td.requiresBuilding.level;
                    const currentMeta = getUnitTypeMeta(roleDef.id);
                    const branchBadge =
                      roleDef.id === 'acemi' && targetRole === 'alp'
                        ? '⚔ Piyade Yolu (Kalkanlı)'
                        : roleDef.id === 'acemi' && targetRole === 'kemankes'
                          ? '🏹 Okçu Yoluna Geç'
                          : roleDef.id === 'alp' && targetRole === 'bolukbasi'
                            ? '⚔ Piyade Kalır (Ağır Zırh)'
                            : roleDef.id === 'alp' && targetRole === 'akinci'
                              ? '🐎 Hafif Süvariye Geç (İsteğe Bağlı)'
                              : roleDef.id === 'alp' && targetRole === 'sipahi'
                                ? '🐎 Ağır Süvariye Geç (İsteğe Bağlı)'
                                : roleDef.id === 'kemankes' && targetRole === 'usta_kemankes'
                                  ? '🏹 Okçu Kalır (Elit)'
                                  : roleDef.id === 'akinci' && targetRole === 'sipahi'
                                    ? '🐎 Süvari Kalır (Ağır Zırh)'
                                    : currentMeta.kind === targetMeta.kind
                                      ? `${targetMeta.icon} ${targetMeta.label} Kalır`
                                      : `${targetMeta.icon} ${targetMeta.label} Yoluna Geç`;
                    const dAtk = td.atk - roleDef.atk;
                    const dDef = td.def - roleDef.def;
                    const dHp = td.maxHp - roleDef.maxHp;
                    const targetTierLabel =
                      targetRole === 'bolukbasi' || targetRole === 'sipahi' || targetRole === 'usta_kemankes'
                        ? '◆ Kademe III • Altın Sorguç & Ağır Zırh'
                        : '◇ Kademe II • Demir Tolga & Kalkan';
                    return (
                      <div key={targetRole} className="promo-option-card">
                        <div className="promo-option-info">
                          <div className="promo-option-top">
                            <strong>{td.name}</strong>
                            <span className="promo-branch-tag">{branchBadge}</span>
                          </div>
                          <span className="promo-tier-pill">{targetTierLabel}</span>
                          <small className="promo-role-hint">{td.roleHint}</small>
                          <div className="promo-delta-row">
                            <span>
                              {targetMeta.icon} {roleDef.atk}→<strong>{td.atk}</strong>
                              {dAtk > 0 ? <em className="pos"> (+{dAtk})</em> : ''}
                            </span>
                            <span>
                              🛡 {roleDef.def}→<strong>{td.def}</strong>
                              {dDef > 0 ? <em className="pos"> (+{dDef})</em> : ''}
                            </span>
                            <span>
                              ❤️ {roleDef.maxHp}→<strong>{td.maxHp}</strong>
                              {dHp > 0 ? <em className="pos"> (+{dHp})</em> : ''}
                            </span>
                          </div>
                        </div>
                        <button
                          className="btn-sm primary"
                          disabled={locked || state.akce < cost}
                          onClick={() => handleQuickPromote(soldierId, targetRole)}
                        >
                          <ArrowUpCircle size={13} />{' '}
                          {locked
                            ? `${BUILDINGS[td.requiresBuilding!.id].name} gerek`
                            : `Terfi (${cost}🪙)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              );

              return (
                <>
                  {/* Named Hero & Companions (individual cards) */}
                  {namedMembers.map((s) => {
                    const roleDef = SOLDIER_ROLES[s.role];
                    const unitMeta = getUnitTypeMeta(s.role, s.isHero, heroMounted);
                    const canPromo = !s.isHero && !s.isNonCombatant && s.xp >= s.maxXp && roleDef.promotesTo.length > 0;
                    const compDef = s.companionId ? COMPANIONS[s.companionId] : undefined;
                    return (
                      <div
                        key={s.id}
                        className={`item-card ${s.isHero ? 'hero-card' : ''} ${canPromo ? 'promo-ready-card' : ''} ${lastPromotedId === s.id ? 'promoted-flash' : ''}`}
                      >
                        <div className="item-head">
                          <div>
                            <strong>
                              {s.name}
                              {s.isCompanion && !s.isNonCombatant && <span className="loyal-tag">⚔️ Savaşçı Yoldaş</span>}
                              {s.isNonCombatant && <span className="loyal-tag">⛺ Destek</span>}
                              {s.fromOwnOba && !s.isHero && !s.isCompanion && <span className="loyal-tag">⛺ Sadık</span>}
                            </strong>
                            <small>
                              {s.isNonCombatant
                                ? `${compDef?.title || 'Yoldaş'} • Cephe Gerisi Destek • Ulufe: 0 Akçe/gün`
                                : `${roleDef.name} • Ulufe: ${s.upkeepAkce} Akçe/gün`}
                            </small>
                          </div>
                          {s.isNonCombatant ? (
                            <div className="stat-chips">
                              <span title={compDef?.perkTitle || 'Destek'}>🌿 Destek</span>
                            </div>
                          ) : (
                            <div className="stat-chips">
                              <span title={unitMeta.label}><UnitClassIcon kind={unitMeta.kind} size={13} title={unitMeta.label} /> {s.atk}</span>
                              <span><ShieldIcon size={13} title="Savunma" /> {s.def}</span>
                              {s.woundedDays > 0 && <span className="wounded-tag">🩹 {s.woundedDays}g</span>}
                            </div>
                          )}
                        </div>
                        {!s.isNonCombatant && (
                          <div className="bars-row">
                            <div className="mini-bar">
                              <span>Can {s.hp}/{s.maxHp}</span>
                              <div className="bar-track"><div className="bar-fill hp" style={{ width: `${(s.hp / s.maxHp) * 100}%` }} /></div>
                            </div>
                            {!s.isHero && roleDef.promotesTo.length > 0 && (
                              <div className="mini-bar">
                                <span>XP {s.xp}/{s.maxXp}</span>
                                <div className="bar-track"><div className="bar-fill xp" style={{ width: `${Math.min(100, (s.xp / s.maxXp) * 100)}%` }} /></div>
                              </div>
                            )}
                          </div>
                        )}
                        {canPromo && renderPromoOptions(s.id, roleDef)}
                      </div>
                    );
                  })}

                  {/* Same-Rank Regular Soldiers Grouped Together with Count Badge (×N) */}
                  {groupedRegulars.map(({ role, members }) => {
                    const roleDef = SOLDIER_ROLES[role];
                    const unitMeta = getUnitTypeMeta(role, false, heroMounted);
                    const count = members.length;
                    const avgAtk = Math.round(members.reduce((a, b) => a + b.atk, 0) / count);
                    const avgDef = Math.round(members.reduce((a, b) => a + b.def, 0) / count);
                    const totalHp = members.reduce((a, b) => a + b.hp, 0);
                    const totalMaxHp = members.reduce((a, b) => a + b.maxHp, 0);
                    const totalUpkeep = members.reduce((a, b) => a + getSoldierEffectiveUpkeep(b), 0);
                    const loyalCount = members.filter((m) => m.fromOwnOba).length;
                    const mercCount = count - loyalCount;
                    const woundedCount = members.filter((m) => m.woundedDays > 0).length;
                    const readyMembers =
                      roleDef.promotesTo.length > 0
                        ? members.filter((m) => m.xp >= m.maxXp)
                        : [];
                    const bestXpSoldier = [...members].sort((a, b) => b.xp - a.xp)[0];
                    const justPromotedHere = members.some((m) => m.id === lastPromotedId);

                    return (
                      <div
                        key={`grp_${role}`}
                        className={`item-card ${readyMembers.length > 0 ? 'promo-ready-card' : ''} ${justPromotedHere ? 'promoted-flash' : ''}`}
                      >
                        <div className="item-head">
                          <div>
                            <strong>
                              {roleDef.name}
                              <span className="squad-count-badge">×{count}</span>
                              {loyalCount > 0 && (
                                <span className="loyal-tag">
                                  ⛺ {loyalCount === count ? 'Yurt Alpi' : `${loyalCount} Yurt Alpi`}
                                </span>
                              )}
                              {mercCount > 0 && (
                                <span className="merc-tag">
                                  🪙 {mercCount === count ? 'Paralı' : `${mercCount} Paralı`}
                                </span>
                              )}
                            </strong>
                            <small>
                              {unitMeta.label} • Toplam Ulufe: {totalUpkeep} Akçe/gün
                              {loyalCount > 0 ? ' • ⛺ -%25 Ulufe & Firar Etmez' : ' • +%20 Paralı Ulufe'}
                            </small>
                          </div>
                          <div className="stat-chips">
                            <span title={unitMeta.label}><UnitClassIcon kind={unitMeta.kind} size={13} title={unitMeta.label} /> {avgAtk}</span>
                            <span><ShieldIcon size={13} title="Savunma" /> {avgDef}</span>
                            {woundedCount > 0 && <span className="wounded-tag">🩹 {woundedCount}</span>}
                          </div>
                        </div>
                        <div className="bars-row">
                          <div className="mini-bar">
                            <span>Can %{Math.round((totalHp / Math.max(1, totalMaxHp)) * 100)}</span>
                            <div className="bar-track">
                              <div className="bar-fill hp" style={{ width: `${(totalHp / Math.max(1, totalMaxHp)) * 100}%` }} />
                            </div>
                          </div>
                          {roleDef.promotesTo.length > 0 && bestXpSoldier && (
                            <div className="mini-bar">
                              <span>
                                {readyMembers.length > 0
                                  ? `🎖️ ${readyMembers.length} Terfiye Hazır!`
                                  : `En Yüksek XP ${bestXpSoldier.xp}/${bestXpSoldier.maxXp}`}
                              </span>
                              <div className="bar-track">
                                <div
                                  className="bar-fill xp"
                                  style={{ width: `${Math.min(100, (bestXpSoldier.xp / bestXpSoldier.maxXp) * 100)}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                        {readyMembers.length > 0 && renderPromoOptions(readyMembers[0].id, roleDef)}
                      </div>
                    );
                  })}
                </>
              );
            })()}
            {state.soldiers.length < cap && (
              <div className="info-note" style={{ fontSize: 11.5 }}>
                ⛺ Yeni asker toplamak için <strong>kendi obana</strong> veya şehir/komşu oba yerleşkelerine gir. En sadık ve en uyumlu erler kendi obandan yetişir!
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- 5. MARKET, TRADE & RECRUIT SHEET ---------- */
/* ---------- 5A. MARKET SHEET (PAZAR, EKİPMAN & SAT — ASKER ALMADAN AYRI!) ---------- */
export const MarketSheet: React.FC<{
  state: GameState;
  node: MapNode;
  initialTab?: 'trade' | 'gear' | 'sell';
  onBuySupply: (kind: 'azik' | 'demir' | 'kereste', amount: number, cost: number) => void;
  onBuyGood: (id: TradeGoodId, price: number) => void;
  onSellGood: (id: TradeGoodId, price: number) => void;
  onBuyConsumable: (id: ConsumableId, discount: number) => void;
  onBuyEquip: (item: EquipmentItem, discount: number) => void;
  onSellItem: (index: number) => void;
  onFulfillContract?: (nodeId: string) => void;
  onClose: () => void;
}> = ({
  state,
  node,
  initialTab = 'trade',
  onBuySupply,
  onBuyGood,
  onSellGood,
  onBuyConsumable,
  onBuyEquip,
  onSellItem,
  onFulfillContract,
  onClose,
}) => {
  const [tab, setTab] = useState<'trade' | 'gear' | 'sell'>(initialTab);
  const [equipCat, setEquipCat] = useState<'weapon' | 'armor' | 'mount'>('weapon');
  const [marketFeedback, setMarketFeedback] = useState<{ msg: string; kind: 'buy' | 'sell'; key: number } | null>(null);
  const tribe = node.tribeId ? state.tribes[node.tribeId] : null;
  const yunusActive = state.companions?.includes('yunus');
  const rankDef = getRankDef(state.rank);
  const ahilerCityMult =
    node.type === 'city' ? getWorldFactionEffects(state).ahilerCityDiscountMult : 1.0;
  const rawDiscount =
    (tribe?.tradePact ? 0.86 : tribe && tribe.relation < 0 ? 1.16 : 1.0) *
    (yunusActive ? 0.9 : 1.0) *
    (1 - rankDef.marketDiscount) *
    (state.activeDecree?.id === 'kervan_koruma' ? 0.88 : 1.0) *
    (state.beylikTraits?.includes('kervan_ittifaki') ? 0.92 : 1.0) *
    ahilerCityMult;
  // Cap stacked discounts so high-tier equipment & supplies never become trivially cheap
  const discount = Math.max(0.68, rawDiscount);
  const sellBonus = yunusActive ? 1.15 : 1.0;
  const { used: cargoUsed, cap: cargoCap } = getCargoWeightAndCap(state);
  const cargoFull = cargoUsed + 2 > cargoCap;

  const pushFeedback = (msg: string, kind: 'buy' | 'sell' = 'buy') => {
    const key = Date.now() + Math.random();
    setMarketFeedback({ msg, kind, key });
    window.setTimeout(() => {
      setMarketFeedback((cur) => (cur?.key === key ? null : cur));
    }, 2600);
  };

  const advancedTradeUnlocked = isFeatureUnlocked(state, 'advanced_trade');
  const marketStock = getSettlementMarketGear(state, node);
  const filteredGear = marketStock.items.filter((item) => {
    if (equipCat === 'weapon') return item.slot === 'weapon';
    if (equipCat === 'armor') return item.slot === 'armor' || item.slot === 'helmet';
    return item.slot === 'mount';
  });

  const ownedCargoEntries = (Object.keys(TRADE_GOODS) as TradeGoodId[])
    .map((gid) => ({ gid, qty: state.cargo[gid], def: TRADE_GOODS[gid] }))
    .filter((x) => x.qty > 0);
  const sellableCount = state.inventory.length + ownedCargoEntries.length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">PAZAR & ÇARŞI {tribe?.tradePact ? '• ANLAŞMA İNDİRİMİ' : ''}</div>
            <h2>{node.name}</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill"><AkceIcon size={13} /> {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-treasury-strip market-res-strip">
          <span><AkceIcon size={13} /> <strong>{state.akce}</strong></span>
          <span><KeresteIcon size={13} /> <strong>{state.kereste}</strong></span>
          <span><DemirIcon size={13} /> <strong>{state.demir}</strong></span>
          <span><AzikIcon size={13} /> <strong>{state.azik}</strong></span>
          <span><YurtIcon size={13} /> <strong>{cargoUsed}/{cargoCap}</strong></span>
        </div>

        {marketFeedback && (
          <div key={marketFeedback.key} className="res-highlight good feedback-pop" style={{ marginBottom: 4 }}>
            {marketFeedback.msg}
          </div>
        )}

        <div className="tab-strip">
          <button
            className={tab === 'trade' ? 'active' : ''}
            onClick={() => { if (tab !== 'trade') { sound.playTabSwitch(); setTab('trade'); } }}
          >
            <Coins size={13} /> {advancedTradeUnlocked ? 'Pazar & Kitap' : 'Pazar'}
          </button>
          <button
            className={tab === 'gear' ? 'active' : ''}
            onClick={() => { if (tab !== 'gear') { sound.playTabSwitch(); setTab('gear'); } }}
          >
            <Sparkles size={13} /> Ekipman
          </button>
          <button
            className={tab === 'sell' ? 'active' : ''}
            onClick={() => { if (tab !== 'sell') { sound.playTabSwitch(); setTab('sell'); } }}
          >
            💰 Sat ({sellableCount})
          </button>
        </div>

        {tab === 'trade' && (
          <div key="trade" className="scroll-list tab-pane-anim">
            <div className="market-economy-bar">
              📊 {getSettlementEconomyProfile(state, node).label}
            </div>
            {advancedTradeUnlocked && (() => {
              const contract = getSettlementTradeContract(state, node);
              if (!contract) return null;
              const haveQty =
                contract.reqKind === 'cargo' && contract.goodId
                  ? state.cargo[contract.goodId] || 0
                  : contract.reqKind === 'demir'
                    ? state.demir
                    : contract.reqKind === 'kereste'
                      ? state.kereste
                      : state.azik;
              const canDeliver = !contract.fulfilled && haveQty >= contract.qty;
              return (
                <div className={`item-card compact trade-contract-card ${contract.fulfilled ? 'is-done' : ''}`}>
                  <div className="item-head">
                    <div className="item-title">
                      <span className="emoji">📜</span>
                      <div>
                        <strong>{contract.title}</strong>
                        <small>{contract.issuer} • 🔄 {contract.daysUntilRefresh}g sonra yeni sözleşme</small>
                      </div>
                    </div>
                    <span className="mini-tag good">+{contract.rewardAkce}🪙 • +{contract.rewardNam}👑</span>
                  </div>
                  {contract.fulfilled ? (
                    <small style={{ color: '#86efac', display: 'block', marginTop: 4 }}>
                      ✓ Bu dönemin tedarik sözleşmesi teslim edildi! {contract.daysUntilRefresh} gün sonra yeni yüksek getirili sipariş açılacak.
                    </small>
                  ) : (
                    <>
                      <div className="contract-req-row">
                        <span className={`contract-req-pill ${canDeliver ? 'ready' : ''}`}>
                          {contract.icon} İstenen: {contract.qty}× {contract.itemName} (Sende: {haveQty})
                        </span>
                        <button
                          className="btn-sm primary"
                          disabled={!canDeliver || !onFulfillContract}
                          onClick={() => {
                            if (!onFulfillContract) return;
                            onFulfillContract(node.id);
                            pushFeedback(
                              `📜 Sözleşme teslim edildi: +${contract.rewardAkce}🪙 Akçe, +${contract.rewardNam}👑 Nam!`,
                              'sell'
                            );
                          }}
                        >
                          {canDeliver ? `📦 Teslim Et (+${contract.rewardAkce}🪙)` : 'Mal Eksik'}
                        </button>
                      </div>
                      <small style={{ color: '#d6c5ab', fontSize: 10.5, display: 'block', marginTop: 4 }}>
                        💡 {contract.hint}
                      </small>
                    </>
                  )}
                </div>
              );
            })()}
            <div className="section-label">Temel İhtiyaçlar (Toplu Alımda Stok Daralır)</div>
            <div className="supply-row">
              {(() => {
                const qAzik = getLivingSupplyQuote(state, node, 'azik', discount);
                const qKer = getLivingSupplyQuote(state, node, 'kereste', discount);
                const qDem = getLivingSupplyQuote(state, node, 'demir', discount);
                const renderTag = (q: typeof qAzik) => {
                  if (q.surgePct > 0) {
                    return <em className="supply-price-tag surge">+{q.surgePct}% Stok</em>;
                  }
                  if (q.localDiffPct <= -8) {
                    return <em className="supply-price-tag cheap">Ucuz {q.localDiffPct}%</em>;
                  }
                  if (q.localDiffPct >= 12) {
                    return <em className="supply-price-tag pricey">+{q.localDiffPct}%</em>;
                  }
                  return null;
                };
                return (
                  <>
                    <button
                      className="supply-btn"
                      disabled={state.akce < qAzik.price}
                      onClick={() => {
                        onBuySupply('azik', 10, qAzik.price);
                        pushFeedback(
                          `✓ +10 Azık alındı (-${qAzik.price}🪙)${qAzik.bulkSteps >= 1 ? ' • Pazar stoku daralıyor' : ''}`
                        );
                      }}
                    >
                      <span>🍞 +10 Azık</span>
                      <strong>{qAzik.price} 🪙</strong>
                      {renderTag(qAzik)}
                    </button>
                    <button
                      className="supply-btn"
                      disabled={state.akce < qKer.price}
                      onClick={() => {
                        onBuySupply('kereste', 5, qKer.price);
                        pushFeedback(
                          `✓ +5 Kereste alındı (-${qKer.price}🪙)${qKer.bulkSteps >= 1 ? ' • Pazar stoku daralıyor' : ''}`
                        );
                      }}
                    >
                      <span>🪵 +5 Kereste</span>
                      <strong>{qKer.price} 🪙</strong>
                      {renderTag(qKer)}
                    </button>
                    <button
                      className="supply-btn"
                      disabled={state.akce < qDem.price}
                      onClick={() => {
                        onBuySupply('demir', 4, qDem.price);
                        pushFeedback(
                          `✓ +4 Demir alındı (-${qDem.price}🪙)${qDem.bulkSteps >= 1 ? ' • Pazar stoku daralıyor' : ''}`
                        );
                      }}
                    >
                      <span>⛓️ +4 Demir</span>
                      <strong>{qDem.price} 🪙</strong>
                      {renderTag(qDem)}
                    </button>
                  </>
                );
              })()}
            </div>

            <div className="section-label">Savaş & Kamp Malzemeleri (Envanterde Kullanılır)</div>
            <div className="supply-row">
              {(['merhem', 'bileme', 'kimiz', 'boru'] as ConsumableId[]).map((cid) => {
                const cdef = CONSUMABLES[cid];
                const price = Math.round(cdef.price * discount);
                return (
                  <button
                    key={cid}
                    className="supply-btn"
                    disabled={state.akce < price}
                    onClick={() => {
                      onBuyConsumable(cid, discount);
                      pushFeedback(`✓ ${cdef.icon} ${cdef.name} satın alındı (-${price}🪙)`);
                    }}
                  >
                    <span>{cdef.icon} {cdef.name.split(' ')[0]}</span>
                    <strong>{price} 🪙</strong>
                  </button>
                );
              })}
            </div>

            {!advancedTradeUnlocked ? (
              <div className="item-card compact" style={{ opacity: 0.88, marginTop: 4 }}>
                <div className="item-head">
                  <div className="item-title">
                    <span className="emoji">🔒</span>
                    <div>
                      <strong>Büyük Ticaret, Tedarik Sözleşmeleri & Cengname Kitapları</strong>
                      <small>
                        <strong>2. Rütbe (Bölük Komutanı)</strong> olunca mal al-sat ticareti, yüksek getirili tedarik sözleşmeleri ve savaş kitapları pazarda açılır!
                      </small>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
            <div className="section-label">📚 Cengname Savaş Kitapları (Okuma Süreli — Kalıcı Gelişim)</div>
            {CENGNAME_BOOK_IDS.map((cid) => {
              const cdef = CONSUMABLES[cid];
              const price = Math.round(cdef.price * discount);
              const owned = state.consumables?.[cid] || 0;
              return (
                <div key={cid} className="item-card compact">
                  <div className="item-head">
                    <div className="item-title">
                      <span className="emoji">{cdef.icon}</span>
                      <div>
                        <strong>
                          {cdef.name}
                          {owned > 0 && <span className="loyal-tag">Sende: ×{owned}</span>}
                        </strong>
                        <small>
                          <span className="cengname-stat-badge">{cdef.statTag}</span> • ⏳ {cdef.readDays || 3} oyun günü
                        </small>
                      </div>
                    </div>
                    <button
                      className="btn-sm primary"
                      disabled={state.akce < price}
                      onClick={() => {
                        onBuyConsumable(cid, discount);
                        pushFeedback(`✓ ${cdef.icon} ${cdef.name} satın alındı (-${price}🪙) • Envanterden oku!`);
                      }}
                    >
                      Al {price}🪙
                    </button>
                  </div>
                  <p className="item-desc">{cdef.description}</p>
                </div>
              );
            })}

            {node.marketPrices && (
              <>
                <div className="section-label">Ticaret Malları (Ucuza Al, Şehirde/Obada Kârla Sat)</div>
                {(Object.keys(TRADE_GOODS) as TradeGoodId[]).map((gid) => {
                  const def = TRADE_GOODS[gid];
                  const rawPrice = node.marketPrices?.[gid] || def.basePrice;
                  const buyPrice = Math.round(rawPrice * discount);
                  const sellPrice = Math.round(rawPrice * 0.94 * sellBonus);
                  const owned = state.cargo[gid];
                  const tag =
                    rawPrice <= def.basePrice * 0.8
                      ? { txt: 'UCUZ 🔥', cls: 'cheap' }
                      : rawPrice >= def.basePrice * 1.2
                        ? { txt: 'PAHALI 💰', cls: 'rich' }
                        : { txt: 'NORMAL', cls: 'norm' };

                  // Trade Ledger comparison against other visited markets!
                  const knownEntries = Object.entries(state.knownMarketPrices || {}).filter(
                    ([nid]) => nid !== node.id
                  );
                  let bestSell: { name: string; price: number; profit: number } | null = null;
                  let bestBuy: { name: string; price: number } | null = null;
                  for (const [, entry] of knownEntries) {
                    const p = entry.prices[gid];
                    if (typeof p !== 'number') continue;
                    const estSellThere = Math.round(p * 0.94 * sellBonus);
                    const profit = estSellThere - buyPrice;
                    if (profit >= 4 && (!bestSell || profit > bestSell.profit)) {
                      bestSell = { name: entry.nodeName, price: estSellThere, profit };
                    }
                    if (p + 4 < rawPrice && (!bestBuy || p < bestBuy.price)) {
                      bestBuy = { name: entry.nodeName, price: p };
                    }
                  }

                  return (
                    <div key={gid} className="item-card compact">
                      <div className="item-head">
                        <div className="item-title">
                          <span className="emoji">{def.icon}</span>
                          <div>
                            <strong>{def.name}</strong>
                            <small>Sende: {owned} • <span className={`price-tag ${tag.cls}`}>{tag.txt}</span></small>
                          </div>
                        </div>
                        <div className="trade-btns">
                          <button
                            className="btn-sm primary"
                            disabled={state.akce < buyPrice || cargoFull}
                            onClick={() => {
                              onBuyGood(gid, buyPrice);
                              pushFeedback(`✓ 1x ${def.name} satın alındı (-${buyPrice}🪙)`);
                            }}
                          >
                            {cargoFull ? 'Yük Dolu' : `Al ${buyPrice}🪙`}
                          </button>
                          <button
                            className="btn-sm secondary"
                            disabled={owned <= 0}
                            onClick={() => {
                              onSellGood(gid, sellPrice);
                              pushFeedback(`💰 1x ${def.name} satıldı (+${sellPrice}🪙)`, 'sell');
                            }}
                          >
                            Sat {sellPrice}🪙
                          </button>
                        </div>
                      </div>
                      {(bestSell || bestBuy) && (
                        <small className="ledger-inline-hint">
                          {bestSell
                            ? `📜 Kârlı Satış: ${bestSell.name} (~${bestSell.price}🪙 • +${bestSell.profit}🪙 kâr)`
                            : `📜 Daha Ucuz: ${bestBuy!.name} (~${bestBuy!.price}🪙)`}
                        </small>
                      )}
                    </div>
                  );
                })}

                {/* Compact Visited Markets Price Ledger */}
                {Object.keys(state.knownMarketPrices || {}).length > 0 && (
                  <>
                    <div className="section-label">📜 Tüccar Fiyat Defteri (Ziyaret Edilen Pazarlar)</div>
                    <div className="item-card compact ledger-box">
                      {Object.entries(state.knownMarketPrices || {}).map(([nid, rec]) => (
                        <div key={nid} className="ledger-row">
                          <strong>
                            {rec.nodeName}
                            {nid === node.id ? ' (Buradasın)' : ''}
                          </strong>
                          <small>
                            {(Object.keys(TRADE_GOODS) as TradeGoodId[])
                              .map((gid) => `${TRADE_GOODS[gid].icon}${rec.prices[gid] ?? '-'}`)
                              .join(' • ')}
                          </small>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
              </>
            )}
          </div>
        )}

        {tab === 'gear' && (
          <div key="gear" className="scroll-list tab-pane-anim">
            <div className={`market-stock-bar tier-${marketStock.prosperity}`}>
              <div className="market-stock-top">
                <strong>🏪 {marketStock.tierBadge}</strong>
                <span className="market-refresh-pill">
                  🔄 {marketStock.daysUntilRefresh} gün sonra yenilenir
                </span>
              </div>
              <small>{marketStock.description}</small>
            </div>
            <div className="equip-subtabs">
              <button
                className={equipCat === 'weapon' ? 'active' : ''}
                onClick={() => { if (equipCat !== 'weapon') { sound.playTabSwitch(); setEquipCat('weapon'); } }}
              >
                ⚔️ Silah ({marketStock.items.filter((i) => i.slot === 'weapon').length})
              </button>
              <button
                className={equipCat === 'armor' ? 'active' : ''}
                onClick={() => { if (equipCat !== 'armor') { sound.playTabSwitch(); setEquipCat('armor'); } }}
              >
                🛡️ Zırh ({marketStock.items.filter((i) => i.slot === 'armor' || i.slot === 'helmet').length})
              </button>
              <button
                className={equipCat === 'mount' ? 'active' : ''}
                onClick={() => { if (equipCat !== 'mount') { sound.playTabSwitch(); setEquipCat('mount'); } }}
              >
                🐎 At ({marketStock.items.filter((i) => i.slot === 'mount').length})
              </button>
            </div>

            <div key={equipCat} className="tab-pane-anim" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredGear.map((item) => {
                const price = Math.round(item.value * discount);
                const qMeta = EQUIPMENT_QUALITY_META[item.rarity] || EQUIPMENT_QUALITY_META.siradan;
                const isEquippedHere = state.equipped[item.slot]?.id === item.id;
                const isInBag = state.inventory.some((inv) => inv.id === item.id);
                const slotTag =
                  item.slot === 'helmet'
                    ? 'Miğfer'
                    : item.slot === 'armor'
                      ? 'Gövde Zırhı'
                      : item.slot === 'weapon'
                        ? 'Silah'
                        : 'Savaş Atı';
                return (
                  <div key={item.id} className={`item-card rarity-${item.rarity}`}>
                    <div className="item-head">
                      <div>
                        <div className="eq-title-row">
                          <strong>{item.name}</strong>
                          <span
                            className="eq-quality-badge"
                            style={{ color: qMeta.color, background: qMeta.bg, borderColor: qMeta.color }}
                          >
                            {qMeta.stars} {qMeta.label}
                          </span>
                          {(isEquippedHere || isInBag) && (
                            <span className="mini-tag good">
                              {isEquippedHere ? '✓ Kuşanıldı' : '✓ Heybende'}
                            </span>
                          )}
                        </div>
                        <small>
                          {slotTag} •{' '}
                          {item.atkBonus > 0 ? `+${item.atkBonus}⚔ ` : ''}
                          {item.defBonus > 0 ? `+${item.defBonus}🛡 ` : ''}
                          {item.moraleBonus > 0 ? `+${item.moraleBonus}🔥` : ''}
                        </small>
                      </div>
                      <button
                        className="btn-sm primary"
                        disabled={state.akce < price}
                        onClick={() => {
                          onBuyEquip(item, discount);
                          pushFeedback(`✓ ${item.name} (${qMeta.label}) satın alındı (-${price}🪙)`);
                        }}
                      >
                        Al {price}🪙
                      </button>
                    </div>
                    <p className="item-desc">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'sell' && (
          <div key="sell" className="scroll-list tab-pane-anim">
            <div className="info-note" style={{ fontSize: 11 }}>
              💰 Ekipman ve ticaret malları yalnızca pazarlardaki bu <strong>Sat</strong> sekmesinden satılabilir.
              {yunusActive ? ' (Tüccar Yunus +%15 satış kârı aktif!)' : ''}
            </div>

            <div className="section-label">Heybedeki Ekipmanlar ({state.inventory.length})</div>
            {state.inventory.length === 0 ? (
              <p className="empty-msg">Heybende satılacak yedek silah, zırh veya at yok. Kuşandığın eşyayı satmak için önce Envanter’den çıkar.</p>
            ) : (
              state.inventory.map((item, idx) => {
                const sellVal = Math.round(item.value * 0.48 * sellBonus);
                const qMeta = EQUIPMENT_QUALITY_META[item.rarity] || EQUIPMENT_QUALITY_META.siradan;
                return (
                  <div key={`${item.id}_${idx}`} className={`item-card compact rarity-${item.rarity}`}>
                    <div className="item-head">
                      <div>
                        <div className="eq-title-row">
                          <strong>{item.name}</strong>
                          <span
                            className="eq-quality-badge"
                            style={{ color: qMeta.color, background: qMeta.bg, borderColor: qMeta.color }}
                          >
                            {qMeta.stars} {qMeta.label}
                          </span>
                        </div>
                        <small>
                          +{item.atkBonus}⚔ +{item.defBonus}🛡
                          {item.moraleBonus > 0 ? ` +${item.moraleBonus}🔥` : ''} • Ağırlık: {item.weight}
                        </small>
                      </div>
                      <button
                        className="btn-sm primary"
                        onClick={() => {
                          onSellItem(idx);
                          pushFeedback(`💰 ${item.name} satıldı (+${sellVal}🪙)`, 'sell');
                        }}
                      >
                        Sat +{sellVal}🪙
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {node.marketPrices && (
              <>
                <div className="section-label">Heybedeki Ticaret Malları ({ownedCargoEntries.length})</div>
                {ownedCargoEntries.length === 0 ? (
                  <p className="empty-msg">Heybende satılacak ticaret yükü yok.</p>
                ) : (
                  ownedCargoEntries.map(({ gid, qty, def }) => {
                    const rawPrice = node.marketPrices?.[gid] || def.basePrice;
                    const sellPrice = Math.round(rawPrice * 0.94 * sellBonus);
                    return (
                      <div key={gid} className="item-card compact">
                        <div className="item-head">
                          <div className="item-title">
                            <span className="emoji">{def.icon}</span>
                            <div>
                              <strong>{def.name} ×{qty}</strong>
                              <small>Bu pazardaki alış fiyatı: {sellPrice}🪙</small>
                            </div>
                          </div>
                          <button
                            className="btn-sm primary"
                            onClick={() => {
                              onSellGood(gid, sellPrice);
                              pushFeedback(`💰 1x ${def.name} satıldı (+${sellPrice}🪙)`, 'sell');
                            }}
                          >
                            1 Sat +{sellPrice}🪙
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- 5B. DEDICATED RECRUIT SHEET (ASKER OCAĞI — PAZARDAN TAMAMEN AYRI!) ---------- */
export const RecruitSheet: React.FC<{
  state: GameState;
  node: MapNode;
  onRecruit: (role: SoldierRole, fromOwnOba: boolean) => void;
  onClose: () => void;
}> = ({ state, node, onRecruit, onClose }) => {
  const [recruitFeedback, setRecruitFeedback] = useState<{ msg: string; key: number } | null>(null);
  const [lastRecruitedRole, setLastRecruitedRole] = useState<SoldierRole | null>(null);
  const isOwnOba = node.id === 'player_oba' || node.type === 'oba';
  const cap = getSquadCap(state);
  const kislaLv = state.buildings.kisla || 0;
  const recruitQuota = getSettlementRecruitQuota(state, node.id);

  // Own Oba offers ALL 7 unit classes (most loyal & harmonious!); other settlements offer limited regional pools
  const recruitableRoles: SoldierRole[] = isOwnOba
    ? ['acemi', 'alp', 'kemankes', 'usta_kemankes', 'akinci', 'sipahi', 'bolukbasi']
    : node.tribeId === 'bozok'
      ? ['acemi', 'akinci']
      : node.tribeId === 'kizilkaya'
        ? ['acemi', 'alp']
        : node.tribeId === 'yaylaci'
          ? ['acemi', 'kemankes']
          : node.type === 'city'
            ? ['acemi', 'alp', 'kemankes']
            : ['acemi', 'alp'];

  const handleRecruitClick = (rid: SoldierRole) => {
    const def = SOLDIER_ROLES[rid];
    const cost = getEffectiveRecruitCost(state, rid, isOwnOba);
    onRecruit(rid, isOwnOba);
    setLastRecruitedRole(rid);
    const key = Date.now();
    setRecruitFeedback({
      key,
      msg: isOwnOba
        ? `✓ +1 ${def.name} kendi obandan birliğe katıldı (-${cost}🪙 • ⛺ Sadık Er: +10 Can, +2 Saldırı, +2 Dirlik)`
        : `✓ +1 ${def.name} birliğe katıldı (-${cost}🪙)!`,
    });
    window.setTimeout(() => {
      setLastRecruitedRole((cur) => (cur === rid ? null : cur));
    }, 650);
    window.setTimeout(() => {
      setRecruitFeedback((cur) => (cur?.key === key ? null : cur));
    }, 2400);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">
              ⚔️ ASKER OCAĞI • {isOwnOba ? 'KENDİ OBANIN KIŞLASI' : node.name.toLocaleUpperCase('tr-TR')}
            </div>
            <h2>Asker Topla</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill">🪙 {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-treasury-strip">
          <span>🪙 Hazinen: <strong>{state.akce} Akçe</strong></span>
          <span>🛡️ Bölük: <strong>{state.soldiers.length}/{cap}</strong></span>
          <span>
            {recruitQuota.onCooldown ? (
              <>⏳ Bekleme: <strong className="neg">{recruitQuota.daysUntilReset}g</strong></>
            ) : (
              <>📋 Kontenjan: <strong className="pos">{recruitQuota.remaining}/{recruitQuota.maxBatch}</strong></>
            )}
          </span>
        </div>

        {/* Live Army Class Composition Breakdown while Recruiting */}
        {(() => {
          const heroMounted = getRankDef(state.rank).mapMounted || !!state.equipped.mount;
          let infCount = 0;
          let arcCount = 0;
          let cavCount = 0;
          for (const s of state.soldiers) {
            if (s.isNonCombatant) continue;
            const kind = getUnitTypeMeta(s.role, s.isHero, heroMounted).kind;
            if (kind === 'archer') arcCount += 1;
            else if (kind === 'cavalry') cavCount += 1;
            else infCount += 1;
          }
          return (
            <div className="recruit-class-strip">
              <span><SwordIcon size={12} /> Piyade: <strong>{infCount}</strong></span>
              <span><BowIcon size={12} /> Okçu: <strong>{arcCount}</strong></span>
              <span><HorseIcon size={12} /> Süvari: <strong>{cavCount}</strong></span>
            </div>
          );
        })()}

        {recruitQuota.onCooldown && (
          <div className="res-highlight warn" style={{ fontSize: 11.5, marginBottom: 4 }}>
            ⏳ <strong>Asker Kontenjanı Doldu:</strong> Bu yerleşkedeki hazır gönüllüleri topladın. Yeni askerlerin toplanması için <strong>{recruitQuota.daysUntilReset} oyun günü</strong> bekle (veya başka bir yerleşkeye git)!
          </div>
        )}

        {recruitFeedback && (
          <div key={recruitFeedback.key} className="res-highlight good feedback-pop" style={{ marginBottom: 4 }}>
            {recruitFeedback.msg}
          </div>
        )}

        <div className="scroll-list">
          <div className={`info-note ${recruitFeedback ? 'cap-pulse' : ''}`}>
            {isOwnOba ? (
              <div className="oba-recruit-bonus">
                ⛺ <strong>YURT ALPİ OCAĞI (Kışla Sv.{kislaLv}/3):</strong> Tüm birlik türleri • <strong>-%15 Alım</strong> • <strong>-%25 Günlük Ulufe</strong> • <strong>+10 Can/+2 ATK</strong> • <strong>Düşük Dirlik’te Firar Etmez & +%8 Savaş Direnci!</strong>
                <div style={{ marginTop: 3, opacity: 0.92 }}>
                  🏕️ Rütbeli asker hazır bulunma şansı: Orta sınıf <strong>%{getRankedRecruitChance(state, 'alp', true)}</strong> • Elit sınıf <strong>%{getRankedRecruitChance(state, 'sipahi', true)}</strong> (Kışla yükseldikçe artar!)
                </div>
              </div>
            ) : (
              <div className="other-recruit-note">
                🪙 <strong>Paralı / Yöresel Gönüllüler ({recruitableRoles.length} tür):</strong> Alım <strong>+%12</strong>, günlük ulufe <strong>+%20</strong> daha pahalıdır ve Dirlik çökerse firar edebilirler. En ucuz, sadık ve dirençli <strong>Yurt Alpleri</strong> kendi obandan toplanır!
              </div>
            )}
          </div>

          {recruitableRoles.map((rid) => {
            const def = SOLDIER_ROLES[rid];
            const unitMeta = getUnitTypeMeta(rid);
            const cost = getEffectiveRecruitCost(state, rid, isOwnOba);
            const rankLocked = !hasReachedRank(state.rank, def.minRank);
            const reqRankDef = def.minRank ? getRankDef(def.minRank) : null;
            const bldLocked =
              !!def.requiresBuilding && (state.buildings[def.requiresBuilding.id] || 0) < def.requiresBuilding.level;
            const availableToday = isRankedRecruitAvailableToday(state, node.id, rid);
            const availChance = getRankedRecruitChance(state, rid, isOwnOba);
            const full = state.soldiers.length >= cap;
            const bonusAtk = isOwnOba ? def.atk + 2 : def.atk;
            const bonusDef = isOwnOba ? def.def + 1 : def.def;
            const bonusHp = isOwnOba ? def.maxHp + 10 : def.maxHp;
            return (
              <div
                key={rid}
                className={`item-card ${lastRecruitedRole === rid ? 'recruited-flash' : ''}`}
                style={rankLocked || !availableToday ? { opacity: 0.72 } : undefined}
              >
                <div className="item-head">
                  <div>
                    <strong>
                      {def.name}
                      {isOwnOba && <span className="loyal-tag">⛺ Sadık</span>}
                      {rid !== 'acemi' && (
                        <span className="loyal-tag" style={{ marginLeft: 4 }}>
                          %{availChance}
                        </span>
                      )}
                    </strong>
                    <small>
                      {unitMeta.icon} {bonusAtk} • 🛡 {bonusDef} • ❤️ {bonusHp} • {def.upkeepAkce}🪙/gün
                    </small>
                  </div>
                  <button
                    className="btn-sm primary"
                    disabled={full || rankLocked || bldLocked || !availableToday || recruitQuota.onCooldown || state.akce < cost}
                    onClick={() => handleRecruitClick(rid)}
                  >
                    {recruitQuota.onCooldown
                      ? `⏳ ${recruitQuota.daysUntilReset}g Bekle`
                      : rankLocked && reqRankDef
                        ? `🔒 ${reqRankDef.title}`
                        : bldLocked
                          ? `${BUILDINGS[def.requiresBuilding!.id].name} gerek`
                          : !availableToday
                            ? 'Bugün Yok'
                            : full
                              ? 'Dolu'
                              : lastRecruitedRole === rid
                                ? '✓ Alındı!'
                                : `Al ${cost} 🪙`}
                  </button>
                </div>
                <p className="item-desc">
                  {rankLocked && reqRankDef ? `🔒 ${reqRankDef.icon} ${reqRankDef.title} (${reqRankDef.minNam} Nam) gerek. ` : ''}
                  {!rankLocked && !bldLocked && !availableToday
                    ? `🏕️ Bugün talim meydanında hazır rütbeli ${def.name} yok (Oba Kışlasını yükselterek %${availChance} şansı artırabilir veya ertesi gün tekrar bakabilirsin). `
                    : ''}
                  {def.roleHint}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------- 6. LIVING WORLD & FACE-TO-FACE DIPLOMACY SHEET ---------- */
export const DiplomacySheet: React.FC<{
  state: GameState;
  onAction: (tribeId: TribeId, action: 'gift' | 'pact' | 'feast') => void;
  onClose: () => void;
}> = ({ state, onAction, onClose }) => {
  const [tab, setTab] = useState<'obas' | 'beyliks' | 'enemies' | 'news'>('obas');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const activeNode = state.nodes.find((n) => n.id === (state.insideNodeId || state.currentNodeId));
  const hereTribeId = activeNode?.tribeId || null;
  const worldFactions = { ...INITIAL_WORLD_FACTIONS, ...(state.worldFactions || {}) };
  const factionFx = getWorldFactionEffects(state);
  const news = state.worldNews || [];

  const anatolianPowers: WorldFactionId[] = ['ahiler', 'selcuklu', 'germiyan', 'karaman'];
  const enemyFactions: WorldFactionId[] = ['haramiler', 'katalan', 'bizans', 'ilhanli'];

  const stanceMeta: Record<'baris' | 'gergin' | 'savas' | 'muttefik', { label: string; color: string }> = {
    muttefik: { label: 'Müttefik', color: '#4ade80' },
    baris: { label: 'Barış', color: '#60a5fa' },
    gergin: { label: 'Gergin', color: '#fbbf24' },
    savas: { label: 'Savaşta', color: '#f87171' },
  };

  const getDynamicStrength = (fid: WorldFactionId, baseStr: number) => {
    if (fid === 'haramiler') {
      const left = state.nodes.filter(
        (n) => (n.id === 'kizildere_haydut' || n.id === 'sarpkaya_eskiya') && n.controlledBy === 'enemy'
      ).length;
      return left === 2 ? baseStr : left === 1 ? 32 : 0;
    }
    if (fid === 'katalan') {
      const left = state.nodes.filter(
        (n) =>
          (n.id === 'karadag_maden' || n.id === 'demirkapi_kale' || n.id === 'galata_iskelesi') &&
          n.controlledBy === 'enemy'
      ).length;
      return left >= 3 ? baseStr : left === 2 ? Math.round(baseStr * 0.72) : left === 1 ? 35 : 0;
    }
    if (fid === 'bizans') {
      const left = state.nodes.filter(
        (n) =>
          (n.id === 'iznik_hisar' ||
            n.id === 'demirkapi_kale' ||
            n.id === 'bogaz_hisari' ||
            n.id === 'halic_zinciri' ||
            n.id === 'kostantiniye_sur') &&
          n.controlledBy === 'enemy'
      ).length;
      return left === 0 ? 0 : Math.max(20, Math.round((baseStr * left) / 5));
    }
    if (fid === 'ilhanli') {
      const mogolLeft = state.nodes.some((n) => n.id === 'mogol_karargah' && n.controlledBy === 'enemy');
      return mogolLeft ? baseStr : 10;
    }
    return baseStr;
  };

  const renderCompactFaction = (fid: WorldFactionId) => {
    const f = worldFactions[fid];
    if (!f) return null;
    const sm = stanceMeta[f.stance];
    const badge = factionFx.perFactionBadge[fid];
    const liveStr = getDynamicStrength(fid, f.strength);
    const isOpen = expandedId === fid;

    return (
      <div
        key={fid}
        className={`item-card faction-mini-card ${isOpen ? 'expanded' : ''}`}
        onClick={() => setExpandedId(isOpen ? null : fid)}
      >
        <div className="item-head">
          <div className="item-title">
            <span className="emoji">{f.icon}</span>
            <div>
              <strong>{f.name}</strong>
              <small>{f.leaderName} • Güç {liveStr}/100</small>
            </div>
          </div>
          <span className="pill-badge" style={{ borderColor: sm.color, color: sm.color }}>
            {liveStr === 0 ? 'Dağıldı' : `${sm.label} ${f.relationWithPlayer >= 0 ? '+' : ''}${f.relationWithPlayer}`}
          </span>
        </div>

        {badge && (
          <div className={`faction-effect-pill tone-${badge.tone}`}>
            ⚡ {badge.text}
          </div>
        )}

        {isOpen && (
          <div className="faction-expand-body">
            <p className="item-desc">{f.description}</p>
            <small className="faction-status-line">📍 Durum: {f.activeStatus}</small>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">3 OBA • 4 BEYLİK • 4 DÜŞMAN</div>
            <h2>🏛️ Taraflar</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill">🪙 {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="tab-strip">
          <button
            className={tab === 'obas' ? 'active' : ''}
            onClick={() => { if (tab !== 'obas') { sound.playTabSwitch(); setTab('obas'); } }}
          >
            🤝 Obalar (3)
          </button>
          <button
            className={tab === 'beyliks' ? 'active' : ''}
            onClick={() => { if (tab !== 'beyliks') { sound.playTabSwitch(); setTab('beyliks'); } }}
          >
            👑 Beylik (4)
          </button>
          <button
            className={tab === 'enemies' ? 'active' : ''}
            onClick={() => { if (tab !== 'enemies') { sound.playTabSwitch(); setTab('enemies'); } }}
          >
            ⚔️ Düşman (4)
          </button>
          <button
            className={tab === 'news' ? 'active' : ''}
            onClick={() => { if (tab !== 'news') { sound.playTabSwitch(); setTab('news'); } }}
          >
            🌍 Haber
          </button>
        </div>

        {tab === 'obas' && (
          <div key="obas" className="scroll-list tab-pane-anim">
            {(Object.keys(state.tribes) as TribeId[]).map((tid) => {
              const t = state.tribes[tid];
              const rel = getRelationLabel(t.relation);
              const isHere = hereTribeId === tid;
              const isOpen = expandedId === tid;
              const tNode = state.nodes.find((n) => n.id === t.nodeId);
              const pactInc = getTribeTradePactIncome(state, tid);
              const pactShort =
                tid === 'bozok'
                  ? `+${pactInc.akce}🪙/gün`
                  : tid === 'kizilkaya'
                    ? `+${pactInc.akce}🪙 +1⛓️/gün`
                    : `+${pactInc.akce}🪙 +4🍞/gün`;

              return (
                <div
                  key={tid}
                  className={`item-card faction-mini-card ${isHere ? 'hero-card' : ''}`}
                  onClick={() => setExpandedId(isOpen ? null : tid)}
                >
                  <div className="item-head">
                    <div className="item-title">
                      <span className="banner-dot" style={{ background: t.bannerColor }} />
                      <div>
                        <strong>{t.name}</strong>
                        <small>{t.beyName}</small>
                      </div>
                    </div>
                    <span className="pill-badge" style={{ borderColor: rel.color, color: rel.color }}>
                      {rel.label} ({t.relation})
                    </span>
                  </div>

                  <div className={`faction-effect-pill tone-${t.relation >= 60 || t.tradePact ? 'good' : 'neutral'}`}>
                    ⚡ {t.relation >= 60
                      ? `Müttefik: Savaşta çağrılır (+${getEffectiveAllyBonusPower(state, t)} Güç) & Dost Devriye`
                      : t.tradePact
                        ? `Anlaşmalı: ${pactShort} • -%18 Pazar (60+ Müttefik)`
                        : `25+ Ticaret (${pactShort}) • 60+ Savaş Desteği`}
                  </div>

                  {isHere && (
                    <div className="promo-row" onClick={(e) => e.stopPropagation()}>
                      <button className="btn-sm secondary" disabled={state.akce < 45} onClick={() => onAction(tid, 'gift')}>
                        🎁 Hediye (45🪙)
                      </button>
                      <button className="btn-sm secondary" disabled={state.azik < 12} onClick={() => onAction(tid, 'feast')}>
                        🔥 Toy (12🍞)
                      </button>
                      {!t.tradePact && (
                        <button
                          className="btn-sm primary"
                          disabled={t.relation < 25 || state.akce < 60}
                          onClick={() => onAction(tid, 'pact')}
                        >
                          📜 Anlaşma (60🪙)
                        </button>
                      )}
                    </div>
                  )}

                  {isOpen && (
                    <div className="faction-expand-body">
                      <p className="item-desc">{t.description}</p>
                      {!isHere && (
                        <small className="faction-status-line">
                          📍 Görüşmek için {tNode?.name || t.name} içine girip {t.beyName} ile konuş.
                        </small>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'beyliks' && (
          <div key="beyliks" className="scroll-list tab-pane-anim">
            {anatolianPowers.map(renderCompactFaction)}
            <small className="faction-tap-tip">💡 Detay görmek için herhangi bir tarafa dokun.</small>
          </div>
        )}

        {tab === 'enemies' && (
          <div key="enemies" className="scroll-list tab-pane-anim">
            <div className="section-mini-title">
              ☠️ Büyük Düşman Komutanları (
              {ENEMY_WARLORDS.filter((w) => isWarlordDefeated(state, w)).length}/{ENEMY_WARLORDS.length} Bertaraf)
            </div>
            {ENEMY_WARLORDS.map((wl) => {
              const defeated = isWarlordDefeated(state, wl);
              const wlNode = state.nodes.find((n) => n.id === wl.nodeId);
              const wlRegion = REGIONS.find((r) => r.id === wl.regionId);
              const liveStrength = wlNode && !defeated ? getEffectiveNodeStrength(state, wlNode) : null;
              const isOpen = expandedId === wl.id;
              return (
                <div
                  key={wl.id}
                  className={`item-card faction-mini-card warlord-dossier-card ${defeated ? 'defeated' : ''} ${isOpen ? 'expanded' : ''}`}
                  onClick={() => setExpandedId(isOpen ? null : wl.id)}
                >
                  <div className="item-head">
                    <div className="item-title">
                      <img src={PORTRAIT_PATHS[wl.portrait]} alt={wl.name} className="warlord-dossier-avatar" />
                      <div>
                        <strong>{wl.name}</strong>
                        <small>{wl.epithet}</small>
                        <small className="warlord-loc-line">
                          📍 {wlNode?.name || 'Sınır Boyu'} ({wlRegion?.name.split(' ')[0]})
                          {liveStrength ? ` • ⚔ Güç ${liveStrength.power}` : ''}
                        </small>
                      </div>
                    </div>
                    {defeated ? (
                      <span className="warlord-stamp defeated">✓ BERTARAF</span>
                    ) : (
                      <span className="warlord-stamp active">{wl.threatLabel}</span>
                    )}
                  </div>

                  <div className={`faction-effect-pill tone-${defeated ? 'good' : 'bad'}`}>
                    {defeated ? `🏆 ${wl.defeatEpitaph}` : `⚡ Uzmanlık: ${wl.specialty}`}
                  </div>

                  {isOpen && (
                    <div className="faction-expand-body">
                      <p className="item-desc">{wl.bio}</p>
                      {!defeated && <small className="warlord-quote-line">{wl.taunt}</small>}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="section-mini-title" style={{ marginTop: 6 }}>⚔️ Düşman Güçleri & Örgütler</div>
            {enemyFactions.map(renderCompactFaction)}
            <small className="faction-tap-tip">💡 Detay görmek için komutanlara veya düşman taraflara dokun.</small>
          </div>
        )}

        {tab === 'news' && (
          <div key="news" className="scroll-list tab-pane-anim">
            {news.length === 0 ? (
              <p className="empty-msg">Henüz yeni ulak haberi yok.</p>
            ) : (
              news.map((n) => (
                <div key={n.id} className={`item-card world-news-card tone-${n.tone}`}>
                  <div className="item-head">
                    <strong>{n.icon} {n.headline}</strong>
                    <span className="lv-pill">Gün {n.day}</span>
                  </div>
                  <p className="item-desc">{n.detail}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- 8. MEANINGFUL INVENTORY: USABLE ITEMS, LOOT CHESTS & EQUIPMENT LOADOUT ---------- */
export const InventorySheet: React.FC<{
  state: GameState;
  onEquip: (itemId: string) => void;
  onUnequip: (slot: 'weapon' | 'armor' | 'helmet' | 'mount') => void;
  onUseConsumable: (id: ConsumableId) => string;
  onClose: () => void;
}> = ({
  state,
  onEquip,
  onUnequip,
  onUseConsumable,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'usable' | 'gear' | 'cargo'>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const hero = state.soldiers.find((s) => s.isHero);
  const { used, cap } = getCargoWeightAndCap(state);
  const weightPct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));
  const cons = { ...EMPTY_CONSUMABLES, ...(state.consumables || {}) };
  const totalConsumables = Object.values(cons).reduce((a, b) => a + b, 0);
  const activeBook = state.activeBookReading || null;

  const handleUse = (cid: ConsumableId) => {
    const msg = onUseConsumable(cid);
    if (msg) {
      setFeedback(msg);
      setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 2600);
    }
  };

  const eqAtk =
    (state.equipped.weapon?.atkBonus || 0) +
    (state.equipped.armor?.atkBonus || 0) +
    (state.equipped.helmet?.atkBonus || 0) +
    (state.equipped.mount?.atkBonus || 0);
  const eqDef =
    (state.equipped.weapon?.defBonus || 0) +
    (state.equipped.armor?.defBonus || 0) +
    (state.equipped.helmet?.defBonus || 0) +
    (state.equipped.mount?.defBonus || 0);

  const slotMeta: { key: 'weapon' | 'armor' | 'helmet' | 'mount'; label: string; icon: string }[] = [
    { key: 'helmet', label: 'Miğfer / Börk', icon: '🪖' },
    { key: 'weapon', label: 'Silah', icon: '⚔️' },
    { key: 'armor', label: 'Zırh', icon: '🛡️' },
    { key: 'mount', label: 'Binek Atı', icon: '🐎' },
  ];

  const cargoEntries = (Object.keys(TRADE_GOODS) as TradeGoodId[])
    .map((id) => ({ id, qty: state.cargo[id], def: TRADE_GOODS[id] }))
    .filter((x) => x.qty > 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">BEY KUŞANIMI & HEYBE</div>
            <h2>Envanter</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill"><AkceIcon size={13} /> {state.akce}</span>
            <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="sheet-treasury-strip">
          <span><AkceIcon size={13} /> Akçe: <strong>{state.akce}</strong></span>
          <span><KeresteIcon size={13} /> Kereste: <strong>{state.kereste}</strong></span>
          <span><DemirIcon size={13} /> Demir: <strong>{state.demir}</strong></span>
        </div>

        {/* M&B Paper-Doll Hero Equipment Panel */}
        <div className="mb-doll-box">
          <div className="mb-hero-col">
            <img src={PORTRAIT_PATHS.hero} alt={state.playerName} className="mb-portrait" />
            <strong>{state.playerName}</strong>
            <div className="mb-stats-mini">
              <span>⚔ {(hero?.atk || 13) + eqAtk}</span>
              <span>🛡 {(hero?.def || 8) + eqDef}</span>
            </div>
          </div>
          <div className="mb-slots-grid">
            {slotMeta.map(({ key, label, icon }) => {
              const it = state.equipped[key];
              const qMeta = it ? (EQUIPMENT_QUALITY_META[it.rarity] || EQUIPMENT_QUALITY_META.siradan) : null;
              return (
                <div key={key} className={`mb-slot ${it ? `rarity-${it.rarity}` : 'empty'}`}>
                  <div className="mb-slot-top">
                    <span>{icon} {label}</span>
                    {it && (
                      <button
                        className="mb-unequip"
                        onClick={() => onUnequip(key)}
                        title="Heybeye çıkar"
                      >
                        Çıkar
                      </button>
                    )}
                  </div>
                  <strong>{it ? it.name : 'Boş Yuva'}</strong>
                  {it && qMeta && (
                    <span
                      className="eq-quality-badge compact"
                      style={{ color: qMeta.color, background: qMeta.bg, borderColor: qMeta.color }}
                    >
                      {qMeta.stars} {qMeta.label}
                    </span>
                  )}
                  {it && (
                    <small className="pos">
                      {it.atkBonus > 0 ? `+${it.atkBonus}⚔ ` : ''}
                      {it.defBonus > 0 ? `+${it.defBonus}🛡 ` : ''}
                      {it.moraleBonus > 0 ? `+${it.moraleBonus}🔥` : ''}
                    </small>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="info-note" style={{ fontSize: 10.8 }}>
          ⚒️ Zırh ve silahlara <strong>artı (+) basma</strong> yalnızca obandaki <strong>Demirci Ocağı</strong>’nda yapılır (Demirci Sv.{state.buildings.demirci || 0}/3 → Azami +{getMaxForgeLevel(state.buildings.demirci || 0)}).
        </div>

        {feedback && <div className="res-highlight good" style={{ textAlign: 'center' }}>{feedback}</div>}

        {(state.battleBuffs?.atkBoost || (state.battleBuffs?.startKpBonus || 0) > 0) && (
          <div className="info-note" style={{ borderColor: 'rgba(251,191,36,0.5)', color: '#fde68a' }}>
            ✨ Aktif Savaş Hazırlığı:
            {state.battleBuffs?.atkBoost ? ' 🪨 Bileme (+%25 Hasar)' : ''}
            {(state.battleBuffs?.startKpBonus || 0) > 0 ? ` 📯 Boru (+${state.battleBuffs.startKpBonus} KP)` : ''}
          </div>
        )}

        {/* M&B Carry Weight / Heybe Capacity Bar */}
        <div className="rank-bar-box">
          <div className="rank-row">
            <span>🎒 Heybe & Yük Ağırlığı</span>
            <strong className={weightPct > 90 ? 'neg' : ''}>{used} / {cap} Yük</strong>
          </div>
          <div className="xp-track">
            <div
              className="xp-fill"
              style={{
                width: `${weightPct}%`,
                background: weightPct > 90 ? '#ef4444' : 'linear-gradient(90deg, #b45309, #fbbf24)',
              }}
            />
          </div>
        </div>

        <div className="tab-strip">
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
            Tümü
          </button>
          <button className={filter === 'usable' ? 'active' : ''} onClick={() => setFilter('usable')}>
            🌿 Kullan ({totalConsumables})
          </button>
          <button className={filter === 'gear' ? 'active' : ''} onClick={() => setFilter('gear')}>
            ⚔️ Silah ({state.inventory.length})
          </button>
          <button className={filter === 'cargo' ? 'active' : ''} onClick={() => setFilter('cargo')}>
            📦 Erzak
          </button>
        </div>

        <div className="scroll-list">
          {(filter === 'all' || filter === 'usable') && (
            <>
              {activeBook && (
                <div className="item-card promo-ready-card book-reading-card">
                  <div className="build-progress-box">
                    <div className="build-prog-row">
                      <span>
                        📖 Okunuyor: <strong>{activeBook.title}</strong>{' '}
                        <span className="cengname-stat-badge">{activeBook.statTag}</span>
                      </span>
                      <strong className="pos">⏳ {activeBook.daysRemaining}/{activeBook.totalDays} gün kaldı</strong>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill xp"
                        style={{
                          width: `${Math.max(12, Math.round(((activeBook.totalDays - activeBook.daysRemaining) / Math.max(1, activeBook.totalDays)) * 100))}%`,
                        }}
                      />
                    </div>
                    <small style={{ color: '#d6c7ae', fontSize: 10.5 }}>
                      Günler ilerledikçe (sefer veya dinlenme ile) kitap tamamlanır ve özelliği kalıcı eklenir!
                    </small>
                  </div>
                </div>
              )}

              <div className="section-label">Kullanılabilir Eşyalar, Cengname Kitapları & Sandıklar</div>
              {totalConsumables === 0 ? (
                <p className="empty-msg">Şu an kullanılabilir eşyan yok. Haritadaki düşman birliklerini yenerek Ganimet Sandığı veya pazardan Cengname kitapları ve Merhem alabilirsin!</p>
              ) : (
                ([
                  'cengname_kilic',
                  'cengname_kalkan',
                  'cengname_okculuk',
                  'cengname_komuta',
                  'cengname_tip',
                  'cengname',
                  'sandik',
                  'merhem',
                  'bileme',
                  'kimiz',
                  'boru',
                ] as ConsumableId[])
                  .filter((cid) => (cons[cid] || 0) > 0)
                  .map((cid) => {
                    const cdef = CONSUMABLES[cid];
                    const isBook = !!cdef.isBook;
                    const blockedByReading = isBook && !!activeBook;
                    return (
                      <div key={cid} className={`item-card ${cid === 'sandik' || isBook ? 'ready-card' : ''}`}>
                        <div className="item-head">
                          <div className="item-title">
                            <span className="emoji">{cdef.icon}</span>
                            <div>
                              <strong>
                                {cdef.name} ×{cons[cid]}
                              </strong>
                              <small>
                                {cdef.statTag ? <span className="cengname-stat-badge">{cdef.statTag}</span> : null}
                                {cdef.statTag ? ' ' : ''}
                                {cdef.description}
                              </small>
                            </div>
                          </div>
                          <button
                            className="btn-sm primary"
                            disabled={blockedByReading}
                            onClick={() => handleUse(cid)}
                          >
                            {blockedByReading ? 'Okuma Sürüyor' : cdef.useLabel}
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </>
          )}
          {(filter === 'all' || filter === 'cargo') && (
            <>
              <div className="section-label">Erzak & İnşa Malzemeleri</div>
              <div className="inv-res-grid">
                <div className="inv-res-cell">
                  <span>🍞 Azık</span>
                  <strong>{state.azik}</strong>
                  <small>Günlük tüketim</small>
                </div>
                <div className="inv-res-cell">
                  <span>🪵 Kereste</span>
                  <strong>{state.kereste}</strong>
                  <small>Oba & Kış odunu</small>
                </div>
                <div className="inv-res-cell">
                  <span>⛓️ Demir</span>
                  <strong>{state.demir}</strong>
                  <small>Demirci & Hisar</small>
                </div>
              </div>

              <div className="section-label">Ticaret Yükü (Pazarlarda Satılabilir)</div>
              {cargoEntries.length === 0 ? (
                <p className="empty-msg">Heybende ticaret malı yok. Kervansaray ve obalardan ucuza alıp kârla satabilirsin.</p>
              ) : (
                cargoEntries.map(({ id, qty, def }) => (
                  <div key={id} className="item-card compact">
                    <div className="item-head">
                      <div className="item-title">
                        <span className="emoji">{def.icon}</span>
                        <div>
                          <strong>{def.name} ×{qty}</strong>
                          <small>{def.hint}</small>
                        </div>
                      </div>
                      <span className="lv-pill">~{def.basePrice * qty}🪙</span>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {(filter === 'all' || filter === 'gear') && (
            <>
              <div className="section-label">Heybedeki Silah, Zırh, Miğfer & Atlar</div>
              <div className="info-note" style={{ fontSize: 10.8 }}>
                💰 Ekipman satmak için bir şehir, boy veya kervansaray pazarındaki <strong>«Sat»</strong> sekmesini kullan.
              </div>
              {state.inventory.length === 0 ? (
                <p className="empty-msg">Heybende yedek ekipman yok. Şehir ve oba pazarlarındaki «Ekipman» sekmesinden satın alabilirsin.</p>
              ) : (
                state.inventory.map((item, idx) => {
                  const curInSlot = state.equipped[item.slot];
                  const atkDiff = item.atkBonus - (curInSlot?.atkBonus || 0);
                  const defDiff = item.defBonus - (curInSlot?.defBonus || 0);
                  const qMeta = EQUIPMENT_QUALITY_META[item.rarity] || EQUIPMENT_QUALITY_META.siradan;
                  return (
                    <div key={`${item.id}_${idx}`} className={`item-card rarity-${item.rarity}`}>
                      <div className="item-head">
                        <div>
                          <div className="eq-title-row">
                            <strong>{item.name}</strong>
                            <span
                              className="eq-quality-badge"
                              style={{ color: qMeta.color, background: qMeta.bg, borderColor: qMeta.color }}
                            >
                              {qMeta.stars} {qMeta.label}
                            </span>
                          </div>
                          <small>
                            +{item.atkBonus}⚔ +{item.defBonus}🛡 • Ağırlık: {item.weight}
                            {atkDiff !== 0 && (
                              <span className={atkDiff > 0 ? 'pos' : 'neg'}>
                                {' '}({atkDiff > 0 ? `+${atkDiff}` : atkDiff}⚔)
                              </span>
                            )}
                            {defDiff !== 0 && (
                              <span className={defDiff > 0 ? 'pos' : 'neg'}>
                                {' '}({defDiff > 0 ? `+${defDiff}` : defDiff}🛡)
                              </span>
                            )}
                          </small>
                        </div>
                        <div className="trade-btns">
                          <button className="btn-sm primary" onClick={() => onEquip(item.id)}>
                            Kuşan
                          </button>
                        </div>
                      </div>
                      <p className="item-desc">{item.description}</p>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 7. PROGRESSIVE QUEST SHEET (ANA SEFER, KARAKTER, BİTENLER, GÜNLÜK) ---------- */
export const QuestSheet: React.FC<{
  state: GameState;
  initialTab?: 'main' | 'npc' | 'done' | 'log';
  onClaim: (questId: string) => void;
  onFocusQuestNode?: (nodeId: string) => void;
  onResetGame: () => void;
  onClose: () => void;
}> = ({ state, initialTab = 'main', onClaim, onFocusQuestNode, onResetGame, onClose }) => {
  const [tab, setTab] = useState<'main' | 'npc' | 'done' | 'log'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const activeMainQuests = state.quests
    .filter((q) => q.category === 'main' && !q.claimed && isQuestUnlocked(state, q))
    .sort((a, b) => Number(b.completed) - Number(a.completed));
  const lockedMainCount = state.quests.filter(
    (q) => q.category === 'main' && !q.claimed && !isQuestUnlocked(state, q)
  ).length;

  const activeNpcQuests = state.quests
    .filter((q) => q.category === 'npc' && q.accepted && !q.claimed && !q.failed)
    .sort((a, b) => Number(b.completed) - Number(a.completed));
  const availableNpcLeads = state.quests.filter(
    (q) => q.category === 'npc' && !q.accepted && !q.claimed && !q.failed && isQuestUnlocked(state, q)
  );
  const lockedNpcCount = state.quests.filter(
    (q) => q.category === 'npc' && !q.accepted && !q.claimed && !q.failed && !isQuestUnlocked(state, q)
  ).length;

  const completedQuests = state.quests.filter((q) => q.claimed || q.failed);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sheet-card tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <div className="eyebrow">HİKAYE & KARAKTER FERMANLARI</div>
            <h2>Görevler ve İlerleme</h2>
          </div>
          <button className="icon-btn-sm" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="tab-strip">
          <button
            className={tab === 'main' ? 'active' : ''}
            onClick={() => { if (tab !== 'main') { sound.playTabSwitch(); setTab('main'); } }}
          >
            👑 Sefer ({activeMainQuests.length})
          </button>
          <button
            className={tab === 'npc' ? 'active' : ''}
            onClick={() => { if (tab !== 'npc') { sound.playTabSwitch(); setTab('npc'); } }}
          >
            🤝 Karakter ({activeNpcQuests.length})
          </button>
          <button
            className={tab === 'done' ? 'active' : ''}
            onClick={() => { if (tab !== 'done') { sound.playTabSwitch(); setTab('done'); } }}
          >
            ✓ Biten ({completedQuests.length})
          </button>
          <button
            className={tab === 'log' ? 'active' : ''}
            onClick={() => { if (tab !== 'log') { sound.playTabSwitch(); setTab('log'); } }}
          >
            📖 Günlük
          </button>
        </div>

        {tab === 'main' && (
          <div key="main" className="scroll-list tab-pane-anim">
            <div className="info-note">
              Ana Sefer bölümleri ilerledikçe açılır; seni adsız bir alpten <strong>Anadolu’nun Uç Beyi</strong> olmaya taşır.
            </div>
            {activeMainQuests.length === 0 ? (
              <p className="empty-msg">🏆 Tüm Ana Sefer bölümlerini tamamladın — Anadolu’nun Uç Beyi sensin!</p>
            ) : (
              activeMainQuests.map((q) => (
                <div key={q.id} className={`item-card ${q.completed ? 'ready-card' : ''}`}>
                  <div className="item-head">
                    <div className="item-title">
                      <img src={PORTRAIT_PATHS[q.portrait]} alt={q.giverName} className="quest-avatar" />
                      <div>
                        <strong>{q.title}</strong>
                        <small>{q.shortObjective}</small>
                      </div>
                    </div>
                    <span className="lv-pill">{q.progress}/{q.targetCount}</span>
                  </div>
                  <p className="item-desc">{q.description}</p>
                  <div className="item-foot">
                    <div className="quest-reward-chips">
                      <span className="qr-chip gold">🪙 +{q.rewardAkce}</span>
                      <span className="qr-chip nam">👑 +{q.rewardNam} Nam</span>
                      {q.rewardItemId && (() => {
                        const rItem = EQUIPMENT_CATALOG.find((e) => e.id === q.rewardItemId);
                        return rItem ? <span className="qr-chip item">🎁 {rItem.name}</span> : null;
                      })()}
                      {q.rewardTribeId && q.rewardRelation ? (
                        <span className="qr-chip rel">🤝 +{q.rewardRelation} {state.tribes[q.rewardTribeId]?.name}</span>
                      ) : null}
                    </div>
                    {q.completed && (
                      <button className="btn-sm primary" onClick={() => onClaim(q.id)}>Ödülü Al!</button>
                    )}
                  </div>
                </div>
              ))
            )}
            {lockedMainCount > 0 && (
              <div className="info-note" style={{ opacity: 0.85 }}>
                🔒 Sırada <strong>{lockedMainCount} yeni destan bölümü</strong> daha var — mevcut bölümü bitirince otomatik açılır!
              </div>
            )}
          </div>
        )}

        {tab === 'npc' && (
          <div key="npc" className="scroll-list tab-pane-anim">
            <div className="info-note">
              Şehir ve Obaların <strong>içine girip</strong> Beylerle konuşarak özel görevler al; görev bitirdikçe yenileri açılır!
            </div>

            {activeNpcQuests.length > 0 && (
              <>
                <div className="section-label">Devam Eden Karakter Görevleri</div>
                {activeNpcQuests.map((q) => {
                  const turnInNodeId =
                    q.kind === 'deliver_letter' && q.targetNodeId ? q.targetNodeId : q.giverNodeId;
                  const turnInNode = state.nodes.find((n) => n.id === turnInNodeId);
                  const turnInWho =
                    q.kind === 'deliver_letter' && turnInNode?.lordName ? turnInNode.lordName : q.giverName;
                  const daysLeft = q.deadlineDay ? Math.max(0, q.deadlineDay - state.day) : null;
                  return (
                    <div key={q.id} className={`item-card ${q.completed ? 'ready-card' : ''}`}>
                      <div className="item-head">
                        <div className="item-title">
                          <img src={PORTRAIT_PATHS[q.portrait]} alt={q.giverName} className="quest-avatar" />
                          <div>
                            <strong>{q.title}</strong>
                            <small>
                              {q.giverName} ({q.giverRole})
                              {daysLeft !== null && (
                                <span className={`deadline-pill ${daysLeft <= 3 ? 'urgent' : ''}`}>
                                  ⏳ {daysLeft}g kaldı
                                </span>
                              )}
                            </small>
                          </div>
                        </div>
                        <span className="lv-pill">{q.completed ? 'Teslime Hazır' : `${q.progress}/${q.targetCount}`}</span>
                      </div>
                      <p className="item-desc">{q.shortObjective}</p>
                      <div className="item-foot">
                        <div className="quest-reward-chips">
                          <span className="qr-chip gold">🪙 +{q.rewardAkce}</span>
                          <span className="qr-chip nam">👑 +{q.rewardNam} Nam</span>
                          {q.rewardItemId && (() => {
                            const rItem = EQUIPMENT_CATALOG.find((e) => e.id === q.rewardItemId);
                            return rItem ? <span className="qr-chip item">🎁 {rItem.name}</span> : null;
                          })()}
                          {q.rewardTribeId && q.rewardRelation ? (
                            <span className="qr-chip rel">🤝 +{q.rewardRelation} {state.tribes[q.rewardTribeId]?.name}</span>
                          ) : null}
                        </div>
                        {q.completed && (
                          <button
                            className="btn-sm primary"
                            onClick={() => {
                              if (onFocusQuestNode && turnInNodeId) {
                                onFocusQuestNode(turnInNodeId);
                              } else {
                                onClose();
                              }
                            }}
                          >
                            🗣️ {turnInWho} ({turnInNode?.name || 'Yerleşke'})
                          </button>
                        )}
                      </div>
                      {q.completed && (
                        <small style={{ color: '#86efac', fontSize: 10.5 }}>
                          📍 Ödülü teslim almak için <strong>{turnInNode?.name}</strong> içine girip <strong>{turnInWho}</strong> ile yüz yüze konuş!
                        </small>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {availableNpcLeads.length > 0 && (
              <>
                <div className="section-label">Yeni Görev Veren Büyükler (İçeri Girip Konuş)</div>
                {availableNpcLeads.map((q) => {
                  const giverNode = state.nodes.find((n) => n.id === q.giverNodeId);
                  return (
                    <div key={q.id} className="item-card compact">
                      <div className="item-head">
                        <div className="item-title">
                          <img src={PORTRAIT_PATHS[q.portrait]} alt={q.giverName} className="quest-avatar" />
                          <div>
                            <strong>{q.giverName} — {q.title}</strong>
                            <small>📍 {giverNode?.name} — İçeri girip yanına yürü</small>
                          </div>
                        </div>
                        <span className="lv-pill">! Yeni</span>
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {activeNpcQuests.length === 0 && availableNpcLeads.length === 0 && (
              <p className="empty-msg">Şu an aktif karakter görevin yok. Yeni görevler ilerledikçe açılacak!</p>
            )}

            {lockedNpcCount > 0 && (
              <div className="info-note" style={{ opacity: 0.85 }}>
                🔒 İlerledikçe ve mevcut fermanları bitirdikçe beylerden <strong>+{lockedNpcCount} yeni karakter görevi</strong> daha açılacak!
              </div>
            )}
          </div>
        )}

        {tab === 'done' && (
          <div key="done" className="scroll-list tab-pane-anim">
            <div className="info-note">
              Tamamlayıp ödülünü aldığın tüm <strong>Ana Sefer</strong> ve <strong>Karakter</strong> görevleri burada arşivlenir.
            </div>
            {completedQuests.length === 0 ? (
              <p className="empty-msg">Henüz tamamlanmış görevin yok. İlk görevini bitirdiğinde burada şanla yerini alacak!</p>
            ) : (
              completedQuests.map((q) => (
                <div key={q.id} className="item-card compact" style={{ opacity: q.failed ? 0.78 : 0.86 }}>
                  <div className="item-head">
                    <div className="item-title">
                      <img src={PORTRAIT_PATHS[q.portrait]} alt={q.giverName} className="quest-avatar" />
                      <div>
                        <strong>{q.title}</strong>
                        <small>{q.category === 'main' ? '👑 Ana Sefer' : `🤝 ${q.giverName}`} • {q.shortObjective}</small>
                      </div>
                    </div>
                    {q.failed ? (
                      <span className="lv-pill failed-pill">✗ Süresi Doldu</span>
                    ) : (
                      <span className="lv-pill done-text">Tamam ✓</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'log' && (
          <div key="log" className="scroll-list tab-pane-anim">
            <div className="stats-summary">
              <span>Zafer: <strong>{state.battlesWon}</strong></span>
              <span>Yenilgi: <strong>{state.battlesLost}</strong></span>
              <span>Şehit: <strong>{state.totalFallen}</strong></span>
            </div>
            {state.logs.map((l) => (
              <div key={l.id} className={`log-line ${l.kind}`}>
                <span className="log-day">Gün {l.day}</span>
                <span>{l.text}</span>
              </div>
            ))}
            <button className="btn-danger-outline" onClick={onResetGame}>
              Yeni Sefer Başlat (Kaydı Sıfırla)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
