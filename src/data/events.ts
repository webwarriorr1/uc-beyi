import {
  CompanionId,
  DialogueChoice,
  DialogueEvent,
  GameState,
  MapNode,
  Quest,
  RoamingEntity,
  WorldFaction,
  WorldFactionId,
  WorldNewsEntry,
} from '../types/game';
import { BUILDINGS, COMPANIONS, EQUIPMENT_CATALOG, getRankDef, getRankIndex, INITIAL_WORLD_FACTIONS } from './worldData';

export interface DirlikEffects {
  tier: 'coskulu' | 'dengeli' | 'huzursuz' | 'bozgun';
  label: string;
  color: string;
  combatMult: number;
  incomeMult: number;
  xpMult: number;
  startKpBonus: number;
  desertionChance: number;
  summary: string;
}

export function getDirlikEffects(moral: number): DirlikEffects {
  if (moral >= 80) {
    return {
      tier: 'coskulu',
      label: 'Coşkulu',
      color: '#4ade80',
      combatMult: 1.18,
      incomeMult: 1.2,
      xpMult: 1.25,
      startKpBonus: 1,
      desertionChance: 0,
      summary: '+%18 Güç • +%20 Vergi • +%25 XP • +1 Başlangıç KP',
    };
  }
  if (moral >= 55) {
    return {
      tier: 'dengeli',
      label: 'Dengeli',
      color: '#fbbf24',
      combatMult: 1.06,
      incomeMult: 1.0,
      xpMult: 1.0,
      startKpBonus: 0,
      desertionChance: 0,
      summary: '+%6 Güç • Normal Vergi & Tecrübe',
    };
  }
  if (moral >= 30) {
    return {
      tier: 'huzursuz',
      label: 'Huzursuz',
      color: '#fb923c',
      combatMult: 0.88,
      incomeMult: 0.85,
      xpMult: 0.85,
      startKpBonus: 0,
      desertionChance: 0,
      summary: '-%12 Güç • -%15 Vergi • -%15 Tecrübe',
    };
  }
  return {
    tier: 'bozgun',
    label: 'Bozgun Eşiğinde!',
    color: '#f87171',
    combatMult: 0.74,
    incomeMult: 0.65,
    xpMult: 0.7,
    startKpBonus: 0,
    desertionChance: 0.25,
    summary: '-%26 Güç • -%35 Vergi • Günlük Asker Firar Riski!',
  };
}

export function computeQuickSquadPower(state: GameState): number {
  const smithAtk =
    (state.buildings.demirci === 1 ? 3 : state.buildings.demirci === 2 ? 6 : state.buildings.demirci >= 3 ? 10 : 0) +
    (state.companions?.includes('turgut') ? 3 : 0);
  const smithDef =
    (state.buildings.demirci === 1 ? 2 : state.buildings.demirci === 2 ? 4 : state.buildings.demirci >= 3 ? 7 : 0) +
    (state.companions?.includes('balaban') ? 3 : 0);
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

  let total = 0;
  let activeCount = 0;
  for (const s of state.soldiers) {
    if (s.isNonCombatant) continue;
    if (s.woundedDays > 0 && !s.isHero) continue;
    activeCount += 1;
    const hpRatio = Math.max(0.25, s.hp / s.maxHp);
    const tierMult = s.isHero
      ? 1.04 + Math.min(5, getRankIndex(state.rank)) * 0.05
      : s.role === 'acemi'
        ? 0.72
        : s.role === 'alp' || s.role === 'kemankes'
          ? 1.0
          : 1.24;
    const atk = s.atk + smithAtk + (s.isHero ? eqAtk : 0);
    const def = s.def + smithDef + (s.isHero ? eqDef : 0);
    total += (atk * 0.86 + def * 0.62 + s.maxHp * 0.08) * hpRatio * tierMult;
  }
  const moraleMult = getDirlikEffects(state.moral).combatMult;
  const rankMult = 1 + getRankDef(state.rank).powerBonusPct / 100;
  const charterMult = state.beylikCharter === 'akin' ? 1.15 : 1.0;
  const effectiveGlobalMult = 0.55 + (moraleMult * rankMult * charterMult) * 0.45;
  const lineDepthFactor = 0.82 + Math.min(0.28, activeCount * 0.032);
  return Math.round(total * effectiveGlobalMult * lineDepthFactor);
}

/** Calculates surrender probability (0.05..0.88) smoothly from player-to-enemy power ratio. */
export function computeSurrenderChance(
  playerPower: number,
  enemyPower: number,
  isElite = false
): number {
  const ratio = playerPower / Math.max(1, enemyPower);
  let chance = 0.06;
  if (ratio >= 0.85) {
    chance = 0.08 + (ratio - 0.85) * 0.54;
  }
  if (isElite) chance -= 0.24;
  return Math.max(0.05, Math.min(0.88, Math.round(chance * 100) / 100));
}

/** Calculates intimidation probability (0.24..0.84) from Nam & power — never automatic 100%! */
export function computeIntimidateChance(
  nam: number,
  playerPower: number,
  enemyPower: number
): number {
  const namRatio = nam / Math.max(1, enemyPower);
  const powRatio = playerPower / Math.max(1, enemyPower);
  const raw = 0.22 + (namRatio - 1.0) * 0.26 + (powRatio - 0.8) * 0.28;
  return Math.max(0.22, Math.min(0.84, Math.round(raw * 100) / 100));
}

export function buildPreBattleParley(state: GameState, node: MapNode): DialogueEvent {
  const leader = node.enemyLeaderName || 'Düşman Komutanı';
  const enemyPow = node.enemyPower || 45;
  const toll = Math.max(25, Math.round(enemyPow * 0.65));
  const playerPower = computeQuickSquadPower(state);
  const canIntimidate = state.nam >= enemyPow * 1.15 && !node.isBoss;
  const canOfferSurrender = !node.isBoss && playerPower >= enemyPow * 0.85;
  const surrenderChance = computeSurrenderChance(playerPower, enemyPow, false);
  const intimidateChance = computeIntimidateChance(state.nam, playerPower, enemyPow);
  const hero = state.soldiers.find((s) => s.isHero);
  const heroAtk = (hero?.atk || 13) + (state.equipped.weapon?.atkBonus || 0) + state.buildings.demirci * 3;
  const canDuel = !node.isBoss && hero && hero.woundedDays === 0;

  const rankIdx = getRankIndex(state.rank);
  const rankDef = getRankDef(state.rank);
  let intro = '';
  if (node.type === 'bandit') {
    if (rankIdx === 0) {
      intro = `"Hah! Yaya kılıklı adsız bir er mi yolumuza çıktı? ${node.name} bizim toprağımız! Ya ${toll} akçe bırakırsın ya da çizmelerimizi öpersin!"`;
    } else if (rankIdx >= 4) {
      intro = `"Eyvah, gelen ${rankDef.title} ${state.playerName}! ${node.name} bizim sığınağımız ama senin sancağını görünce adamların eli titriyor... Ya çarpışırız ya çekilirsin!"`;
    } else {
      intro = `"Dur bakalım ${rankDef.honorific}! ${node.name} bizim toprağımız. Ya ${toll} akçe yol haracı bırakırsın, ya da kılıçlar konuşur!"`;
    }
  } else if (node.type === 'fortress') {
    intro =
      rankIdx >= 5
        ? `"${rankDef.title} ${state.playerName}... Surlarımın önüne kadar geldin demek! ${node.enemyTitle} son nefesine kadar direnecek!"`
        : `"Surlarımın dibine kadar gelme cüreti ha? ${node.enemyTitle} bölüğünü toz eder. Geri dön ya da çelik tadına bak!"`;
  } else if (node.type === 'mongol') {
    intro =
      rankIdx >= 4
        ? `"Anadolu’da adın dağları aşmış ${rankDef.title}! Görelim bakalım sancağın bozkır fırtınasına dayanabilecek mi!"`
        : `"Bozkırın fırtınası önünde kim durabilmiş? Sancağını indirip itaat et, yoksa bütün sınır boyu yanar!"`;
  } else {
    intro = `"${node.name} geçidi kapalı! Sancağın ne olursa olsun buradan kılıçsız geçit yok."`;
  }

  const choices: DialogueChoice[] = [
    {
      id: 'fight',
      label: 'Kılıçları Çekin! (Meydan Savaşı)',
      hint: `Senin Gücün: ~${playerPower} • Düşman: ${node.enemyPower}`,
      tone: 'bold',
      action: 'start_battle',
    },
  ];

  if (canDuel) {
    choices.push({
      id: 'duel',
      label: 'Komutana Teke Tek Meydan Oku',
      hint: `Bey Saldırı: ${heroAtk} — Kazanırsan kansız zafer, kaybedersen ağır yara!`,
      tone: 'danger',
      action: 'duel',
    });
  }

  if (canOfferSurrender) {
    choices.push({
      id: 'offer_surrender_node',
      label: '🏳️ Komutana Teslim Olma Teklifi Et',
      hint: `Güç farkına göre teslim ihtimali: ~%${Math.round(surrenderChance * 100)} — Reddederse savaş başlar!`,
      tone: 'diplomatic',
      action: 'offer_surrender',
      surrenderChance,
    });
  }

  if (canIntimidate) {
    choices.push({
      id: 'intimidate',
      label: '👑 Namınla Gözdağı Ver',
      hint: `Sindirme ihtimali: ~%${Math.round(intimidateChance * 100)} — Her zaman tutmaz; reddederse çarpışma çıkar!`,
      tone: 'quest',
      action: 'intimidate',
      surrenderChance: intimidateChance,
    });
  }

  if (!node.isBoss) {
    choices.push({
      id: 'pay',
      label: `Haraç Öde & Çekil (${toll} Akçe)`,
      hint: state.akce >= toll ? 'Savaşmadan güvenli çekilme' : 'Yeterli akçen yok',
      tone: 'neutral',
      disabled: state.akce < toll,
      action: 'pay_toll',
    });
  }

  choices.push({
    id: 'retreat_before',
    label: 'Geri Dön (Savaşa Girme)',
    hint: 'Önceki konuma geri çekil',
    tone: 'neutral',
    action: 'close',
  });

  return {
    id: `parley_${node.id}_${state.day}`,
    title: `${node.name} — Karşılaşma`,
    speakerName: leader,
    speakerRole: node.enemyTitle || 'Düşman Komutanı',
    portrait: 'komutan',
    text: intro,
    choices,
    battleNodeId: node.id,
  };
}

/** Dynamically tailors Aksakallı's quests to the player's CURRENT state so they are NEVER pre-completed on accept! */
export function buildDynamicBilgeQuestPatch(
  state: GameState,
  q: Quest
): Partial<
  Pick<
    Quest,
    | 'title'
    | 'description'
    | 'shortObjective'
    | 'kind'
    | 'targetBuildingId'
    | 'targetCount'
    | 'startValue'
    | 'rewardAkce'
    | 'rewardNam'
  >
> {
  const rankDef = getRankDef(state.rank);
  const otagBonus =
    state.buildings.otag === 1 ? 2 : state.buildings.otag === 2 ? 4 : state.buildings.otag >= 3 ? 7 : 0;
  const kislaLv = state.buildings.kisla || 0;
  const kislaBonus = kislaLv === 1 ? 3 : kislaLv === 2 ? 6 : kislaLv >= 3 ? 10 : 0;
  const squadCap = rankDef.baseCap + otagBonus + kislaBonus;
  const totalBuildings = Object.values(state.buildings).reduce((a, b) => a + b, 0);

  // Prevent Oba construction quests from ever being pre-completed if player already built ahead!
  if (q.kind === 'build_oba') {
    if (q.targetBuildingId) {
      const curLv = state.buildings[q.targetBuildingId] || 0;
      const bDef = BUILDINGS[q.targetBuildingId];
      if (curLv >= q.targetCount) {
        if (bDef && curLv < bDef.maxLevel) {
          const nextLv = curLv + 1;
          return {
            targetBuildingId: q.targetBuildingId,
            targetCount: nextLv,
            title: `Oba Gelişimi: ${bDef.name} (Sv.${nextLv})`,
            shortObjective: `Obanda ${bDef.name} yapısını ${nextLv}. seviyeye yükselt (Mevcut: Sv.${curLv})`,
            description: `"Maşallah evlat, ${bDef.name} şimdiden ${curLv}. seviyede! Şimdi ustaları çağırıp onu ${nextLv}. seviyeye yükselterek obamızı daha da sağlamlaştır."`,
            rewardAkce: q.rewardAkce + 30,
            rewardNam: q.rewardNam + 2,
          };
        }
        const nextTotal = totalBuildings + 2;
        return {
          targetBuildingId: undefined,
          targetCount: nextTotal,
          title: `Oba Gelişimi: ${nextTotal} Yapı Seviyesi`,
          shortObjective: `Obandaki toplam bina seviyesini ${nextTotal}’ye çıkar (Mevcut: ${totalBuildings})`,
          description: `"${bDef?.name || 'O yapı'} zaten zirveye ulaşmış evlat! Şimdi Bey Otağı’ndan başka yapılar ekleyip obamızı toplam ${nextTotal} yapı seviyesine çıkar."`,
          rewardAkce: q.rewardAkce + 40,
          rewardNam: q.rewardNam + 4,
        };
      }
    } else if (totalBuildings >= q.targetCount) {
      const nextTotal = totalBuildings + 2;
      return {
        targetBuildingId: undefined,
        targetCount: nextTotal,
        title: `Oba Gelişimi: ${nextTotal} Yapı Seviyesi`,
        shortObjective: `Obandaki toplam bina seviyesini ${nextTotal}’ye çıkar (Mevcut: ${totalBuildings})`,
        description: `"Oban şimdiden ${totalBuildings} yapı seviyesine ulaşmış, helal olsun! Durmak yok — 2 yapı seviyesi daha ekleyip obamızı ${nextTotal} seviyesine taşı!"`,
        rewardAkce: q.rewardAkce + 40,
        rewardNam: q.rewardNam + 4,
      };
    }
  }

  if (q.id === 'npc_bilge_fame') {
    const neededGain = Math.max(55, Math.round(45 + getRankIndex(state.rank) * 18));
    const targetNam = Math.max(115, Math.ceil((state.nam + neededGain) / 5) * 5);
    return {
      kind: 'reach_nam',
      targetCount: targetNam,
      startValue: undefined,
      title: `Bilgenin İmtihanı: ${targetNam} Nam Hedefi`,
      shortObjective: `Namını ${targetNam} seviyesine çıkar (Mevcut: ${state.nam})`,
      description: `"Oğul, şimdiden ${state.nam} Nam topladın ama büyük beyler henüz adını fısıldar. Yeni zaferler, turnuvalar ve imarla Namını ${targetNam}’e çıkar ki atalarının duası göğe ulaşsın!"`,
      rewardAkce: 150 + getRankIndex(state.rank) * 25,
      rewardNam: 14,
    };
  }

  if (q.id === 'npc_bilge_warband') {
    // If player still has room to grow their squad meaningfully, ask for +2 more troops
    if (state.soldiers.length + 2 <= squadCap) {
      const targetSize = Math.max(5, state.soldiers.length + 2);
      return {
        kind: 'reach_squad_size',
        targetCount: targetSize,
        startValue: undefined,
        title: `Sancak Altında ${targetSize} Yiğit`,
        shortObjective: `Bölüğünü en az ${targetSize} askere çıkar (Mevcut: ${state.soldiers.length})`,
        description: `"Bölüğün şu an ${state.soldiers.length} kişidir evlat; büyük kalelere yürümek için safları sıklaştır. Kendi obandan veya şehirlerden yiğit toplayıp bölüğünü ${targetSize} askere çıkar!"`,
        rewardAkce: 170,
        rewardNam: 15,
      };
    }
    // If squad is already full/large, pivot to an uncompleted Oba building or Battle Victory trial!
    if (totalBuildings < 12) {
      const targetBld = totalBuildings + 2;
      return {
        kind: 'build_oba',
        targetCount: targetBld,
        startValue: undefined,
        title: 'Bilgenin İmtihanı: Obanı Tahkim Et',
        shortObjective: `Obandaki toplam bina seviyesini ${targetBld}’ye çıkar (Mevcut: ${totalBuildings})`,
        description: `"Bölüğün şimdiden kalabalıklaşmış evlat, ne güzel! Şimdi arkandaki ocağı sağlamlaştır: Bey Otağı’ndan 2 yapı seviyesi daha inşa edip obanı ${targetBld}. seviyeye yükselt!"`,
        rewardAkce: 185,
        rewardNam: 16,
      };
    }
    return {
      kind: 'win_battles',
      targetCount: 3,
      startValue: state.battlesWon,
      title: 'Bilgenin İmtihanı: Üç Meydan Zaferi',
      shortObjective: 'Bundan sonra 3 yeni muharebe zaferi kazan',
      description: `"Ordun da oban da kemâle ermiş evlat! Şimdi çeliğini sınama vakti: bundan sonra 3 yeni muharebe zaferi kazan ki sınır boyu huzur bulsun."`,
      rewardAkce: 210,
      rewardNam: 18,
    };
  }

  return {};
}

export function buildCompanionRecruitDialogue(
  state: GameState,
  companionId: CompanionId
): DialogueEvent {
  const def = COMPANIONS[companionId];
  const owned = (state.companions || []).includes(companionId);
  const canAfford = state.akce >= def.recruitCost;
  const otagBonus =
    state.buildings.otag === 1 ? 2 : state.buildings.otag === 2 ? 4 : state.buildings.otag >= 3 ? 7 : 0;
  const kislaLv = state.buildings.kisla || 0;
  const kislaBonus = kislaLv === 1 ? 3 : kislaLv === 2 ? 6 : kislaLv >= 3 ? 10 : 0;
  const squadCap = getRankDef(state.rank).baseCap + otagBonus + kislaBonus;
  const squadFull = state.soldiers.length >= squadCap;
  const node = state.nodes.find((n) => n.id === def.recruitNodeId);

  return {
    id: `npc_comp_${companionId}_${state.day}`,
    title: `${def.name} — ${def.title}`,
    speakerName: def.name,
    speakerRole: `Özel Yoldaş • ${node?.name || 'Anadolu'}`,
    portrait: def.portrait,
    text: owned
      ? `${def.quote}\n\n"Zaten sancağının altındayım Beyim! (${def.perkTitle})"`
      : `${def.quote}\n\n✨ Yetenek: ${def.perkTitle}\n${def.perkDesc}`,
    choices: owned
      ? [{ id: 'comp_ok', label: 'Yolun açık olsun yoldaş', action: 'close' }]
      : [
          {
            id: `recruit_${companionId}`,
            label: `🤝 Yoldaş Olarak Bölüğüne Kat (-${def.recruitCost} Akçe)`,
            hint: squadFull
              ? `Bölük kapasitesi dolu (${state.soldiers.length}/${squadCap}) — Otağ veya Kışla yükselt!`
              : canAfford
                ? `${def.isCombatant ? '⚔️ Savaşta aktif çarpışır • ' : '⛺ Cephe gerisi destek • '}Kalıcı bonus: ${def.perkTitle}`
                : `Yeterli akçe yok (${state.akce}/${def.recruitCost} Akçe)`,
            tone: 'quest',
            disabled: !canAfford || squadFull,
            action: 'recruit_companion',
            companionId,
          },
          {
            id: 'comp_later',
            label: 'Şimdilik bekle, sonra dönerim',
            action: 'close',
          },
        ],
  };
}

/**
 * Mount & Blade style NPC conversation inside walkable Cities & Obalar!
 * Offers NPC quests to accept, lets you claim completed quests, or grants wisdom/rumors.
 */
export function buildSettlementNpcDialogue(
  state: GameState,
  node: MapNode,
  npcType: 'lord' | 'bilge' | 'turgut' | 'crier'
): DialogueEvent {
  if (npcType === 'crier') {
    return {
      id: `npc_crier_${node.id}_${state.day}`,
      title: `${node.name} — Meydan Tellalı`,
      speakerName: 'Meydan Tellalı',
      speakerRole: 'Çarşı & Yol Habercisi',
      portrait: 'elci',
      text: '"Duyduk duymadık demeyin! Han-ı Kebir’de Şark Baharatı ve Tuz ucuzladı, Yaylacı Obası kürk ve halıyı ucuza verirken Karahisar çarşısı yüksek akçe ödüyor! Kızılkaya’nın demiri ise Bozok’ta altın kıymetinde!"',
      choices: [
        {
          id: 'crier_tip',
          label: 'Tellala Bahşiş Ver (-10 Akçe)',
          hint: '+8 Nam, +4 Dirlik (Halk seni sever)',
          tone: 'diplomatic',
          disabled: state.akce < 10,
          action: 'event_effect',
          effect: {
            akce: -10,
            nam: 8,
            moral: 4,
            logText: 'Meydan tellalına bahşiş verdin; adın şehirde cömert bey diye anıldı (+8 Nam).',
          },
        },
        {
          id: 'crier_close',
          label: 'Haberler için sağ ol',
          action: 'close',
        },
      ],
    };
  }
  if (npcType === 'bilge') {
    const isUnlocked = (q: GameState['quests'][number]) => {
      if (q.accepted || q.claimed) return true;
      if (q.unlockAfterQuestId) {
        const req = state.quests.find((x) => x.id === q.unlockAfterQuestId);
        if (req && !req.claimed) return false;
      }
      if (q.minNam && state.nam < q.minNam) return false;
      if (q.minBattlesWon && state.battlesWon < q.minBattlesWon) return false;
      return true;
    };
    const bilgeQuest =
      state.quests.find(
        (q) =>
          q.category === 'npc' &&
          q.giverNodeId === 'player_oba' &&
          q.accepted &&
          q.completed &&
          !q.claimed
      ) ||
      state.quests.find(
        (q) => q.category === 'npc' && q.giverNodeId === 'player_oba' && !q.claimed && isUnlocked(q)
      );
    const bilgeChoices: DialogueChoice[] = [];
    let bilgeText =
      state.season === 'sonbahar'
        ? '"Oğul, kuzey rüzgârı sertleşti. Kış gelmeden ambarı doldur, Yaylacı Obası ile dost ol. Şimdi gönlün ne diler?"'
        : '"Güçlü bir Uç Beyi sadece kılıçla değil, ticaret ve müttefik obalarla yükselir. Şehirlerdeki beylerle konuşup fermanlarını al, namın yayılsın."';

    if (bilgeQuest && bilgeQuest.accepted && bilgeQuest.completed) {
      bilgeText = `"Maşallah oğul! '${bilgeQuest.title}' imtihanını hakkıyla geçtin. Ödülün ve hayır duam senindir!"`;
      bilgeChoices.push({
        id: 'bilge_claim',
        label: `Görevi Teslim Et (${bilgeQuest.title})`,
        hint: `+${bilgeQuest.rewardAkce} Akçe, +${bilgeQuest.rewardNam} Nam`,
        tone: 'quest',
        action: 'claim_quest',
        questId: bilgeQuest.id,
      });
    } else if (bilgeQuest && !bilgeQuest.accepted) {
      const dynPatch = buildDynamicBilgeQuestPatch(state, bilgeQuest);
      const shownTitle = dynPatch.title || bilgeQuest.title;
      const shownDesc = dynPatch.description || bilgeQuest.description;
      const shownAkce = dynPatch.rewardAkce ?? bilgeQuest.rewardAkce;
      const shownNam = dynPatch.rewardNam ?? bilgeQuest.rewardNam;
      bilgeText = shownDesc;
      bilgeChoices.push({
        id: 'bilge_accept',
        label: `Görevi Kabul Et: ${shownTitle}`,
        hint: `Ödül: +${shownAkce} Akçe, +${shownNam} Nam • ⏳ Süre: ${bilgeQuest.durationDays || 10} gün`,
        tone: 'quest',
        action: 'accept_quest',
        questId: bilgeQuest.id,
        dynamicQuestPatch: Object.keys(dynPatch).length > 0 ? dynPatch : undefined,
      });
    }

    const bilgeHealUsed =
      state.dailyActionCounts?.day === state.day && (state.dailyActionCounts?.bilgeHeal || 0) >= 1;
    bilgeChoices.push(
      {
        id: 'bilge_heal',
        label: bilgeHealUsed
          ? 'Birlik İçin Şifa ve Dirlik İste (Bugün Kullanıldı)'
          : 'Birlik İçin Şifa ve Dirlik İste (Günde 1 Kez)',
        hint: bilgeHealUsed
          ? 'Bugün şifa & dirlik aldın — yarın tekrar uğra'
          : 'Kısmi şifa: Her askere +22 Can, -1g yara, +6 Dirlik (Canı tam doldurmaz)',
        tone: 'diplomatic',
        disabled: bilgeHealUsed,
        action: 'event_effect',
        effect: {
          partialHeal: 22,
          moral: 6,
          trackBilgeHeal: true,
          logText: 'Aksakallı Dede’nin duası ve merhemi birliğe şifa oldu (+22 Can, +6 Dirlik).',
        },
      },
      {
        id: 'bilge_close',
        label: 'Sağ olasın Dede, yola koyulayım',
        action: 'close',
      }
    );

    return {
      id: `npc_bilge_${state.day}_${bilgeQuest?.id || 'base'}`,
      title: bilgeQuest ? bilgeQuest.title : 'Aksakallı ile Sohbet',
      speakerName: 'Aksakallı Dede',
      speakerRole: 'Sınır Bilgesi',
      portrait: 'bilge',
      text: bilgeText,
      choices: bilgeChoices,
    };
  }

  if (npcType === 'turgut') {
    const activeMain = state.quests.find((q) => q.category === 'main' && !q.claimed);
    return {
      id: `npc_turgut_${state.day}`,
      title: 'Yoldaşınla İstişare',
      speakerName: 'Turgut',
      speakerRole: 'Sadık Yoldaşın',
      portrait: 'hero',
      text: activeMain
        ? `"Beyim, sıradaki ana hedefimiz belli: ${activeMain.shortObjective}. Birliğimizi güçlendirip atlara binelim mi?"`
        : '"Beyim, sınır boyu sancağımızın altında huzur buldu! Emrin olursa yeni seferlere hazırız."',
      choices: [
        {
          id: 'turgut_ok',
          label: 'Hazır ol Turgut, yola çıkıyoruz!',
          tone: 'bold',
          action: 'close',
        },
      ],
    };
  }

  // Special Chapter I Story Introduction with Subaşı Hasan Bey in Söğüt!
  const activeTalkMain = state.quests.find(
    (q) =>
      q.kind === 'talk_npc' &&
      q.accepted &&
      !q.completed &&
      !q.claimed &&
      q.targetNodeId === node.id
  );
  if (activeTalkMain && node.id === 'sogut_sehri') {
    return {
      id: `story_hasan_intro_${state.day}`,
      title: `${activeTalkMain.title} — Subaşı Hasan Bey`,
      speakerName: node.lordName || 'Subaşı Hasan Bey',
      speakerRole: node.lordTitle || 'Söğüt Şehir Beyi',
      portrait: 'elci',
      eventVisual: 'envoy',
      text:
        `"Dur hele genç yiğit... Bu sancak, bu omuz duruşu... Sen merhum beyimizin ocağından ${state.playerName} değil misin?!\n\n` +
        `Ataların Horasan’dan bu uç boylarına adaletle geldi; Selçuklu’nun gölgesi çekilirken Anadolu yeniden yürekli bir Uç Beyi arar. Söğüt’ün kapıları da gönlü de sana açıktır evlat — ancak bil ki yollar eşkıya doludur, tekfurlar ise kuzeyden fırsat kollar. Önce bölüğünü büyüt, çevrenin güvenliğini sağla, sonra atalarının hayalini bu topraklarda dirilt!"`,
      choices: [
        {
          id: 'complete_sogut_story',
          label: '🗣️ Atalarımın vasiyetini omuzladım Hasan Bey — bu yoldan dönmem!',
          hint: `Bölüm I tamamlanır • +${activeTalkMain.rewardAkce} Akçe, +${activeTalkMain.rewardNam} Nam`,
          tone: 'quest',
          action: 'complete_talk_quest',
          questId: activeTalkMain.id,
        },
        {
          id: 'story_later',
          label: 'Şehri biraz daha gezip döneyim',
          tone: 'neutral',
          action: 'close',
        },
      ],
    };
  }

  // City Lord or Tribal Bey — M&B style Progressive Quest Giver!
  const isNpcQuestUnlocked = (q: GameState['quests'][number]) => {
    if (q.accepted || q.claimed) return true;
    if (q.unlockAfterQuestId) {
      const req = state.quests.find((x) => x.id === q.unlockAfterQuestId);
      if (req && !req.claimed) return false;
    }
    if (q.minNam && state.nam < q.minNam) return false;
    if (q.minBattlesWon && state.battlesWon < q.minBattlesWon) return false;
    return true;
  };
  const npcQuest =
    state.quests.find(
      (q) =>
        q.category === 'npc' &&
        q.giverNodeId === node.id &&
        q.kind !== 'deliver_letter' &&
        q.accepted &&
        q.completed &&
        !q.claimed
    ) ||
    state.quests.find(
      (q) => q.category === 'npc' && q.giverNodeId === node.id && !q.claimed && isNpcQuestUnlocked(q)
    );

  // Also check if player has a delivery quest targeted AT this city!
  const deliveryHere = state.quests.find(
    (q) =>
      q.accepted &&
      !q.claimed &&
      q.kind === 'deliver_letter' &&
      q.targetNodeId === node.id
  );

  const speakerName = node.lordName || 'Şehir Beyi';
  const speakerRole = node.lordTitle || node.subtitle;
  const portrait =
    node.tribeId === 'yaylaci' || speakerName.includes('Hatun')
      ? 'hatun'
      : node.type === 'tribe'
        ? 'komutan'
        : 'elci';

  const rankDef = getRankDef(state.rank);
  const rankIdx = getRankIndex(state.rank);
  const choices: DialogueChoice[] = [];
  let text =
    rankIdx === 0
      ? `"Hoş geldin genç er ${state.playerName}. Henüz adsız bir savaşçısın ama gözlerinde ateş var. ${node.name} hanında yiğit bulabilir, çarşıda rızkını arayabilirsin."`
      : rankIdx === 1
        ? `"Sefalar getirdin Komutan ${state.playerName}! Artık bölüğünle adını duyurmaya başladın. ${node.name} kapıları yiğitlere her daim açıktır."`
        : rankIdx >= 5
          ? `"Hürmetler olsun ${rankDef.honorific}, ${rankDef.title} ${state.playerName}! ${node.name} şehri ve tüm halkımız emrinizdedir!"`
          : rankIdx >= 3
            ? `"Şeref verdin ${rankDef.honorific} ${state.playerName}! Sancağının gölgesi ${node.name} yollarına güven veriyor. Buyur, ne emredersin?"`
            : `"Hoş geldin Beyim ${state.playerName}! ${node.name} kapıları ve çarşısı sancağının dostudur. Ticaret yapabilir, gönüllü toplayabilirsin."`;

  if (deliveryHere && deliveryHere.completed) {
    text = `"Demek Subaşı Hasan Bey’in mühürlü fermanını sağ salim getirdin! Aferin genç bey, sözümüz sözdür — ödülün hazır."`;
    choices.push({
      id: 'claim_delivery',
      label: `Fermanı Teslim Et (+${deliveryHere.rewardAkce} Akçe, +${deliveryHere.rewardNam} Nam)`,
      tone: 'quest',
      action: 'claim_quest',
      questId: deliveryHere.id,
    });
  }

  if (npcQuest) {
    if (!npcQuest.accepted) {
      text = npcQuest.description;
      choices.push({
        id: 'accept_npc_q',
        label: `Görevi Kabul Et: ${npcQuest.title}`,
        hint: `Ödül: +${npcQuest.rewardAkce} Akçe, +${npcQuest.rewardNam} Nam${npcQuest.rewardItemId ? ' + Özel Ekipman' : ''} • ⏳ Süre: ${npcQuest.durationDays || 10} gün`,
        tone: 'quest',
        action: 'accept_quest',
        questId: npcQuest.id,
      });
    } else if (npcQuest.completed && !npcQuest.claimed && npcQuest.kind !== 'deliver_letter') {
      text = `"Sözünü tuttun ${state.playerName}! ${npcQuest.title} görevini alnının akıyla tamamladın. İşte hakkın olan ödül!"`;
      choices.push({
        id: 'claim_npc_q',
        label: `Ödülü Al (+${npcQuest.rewardAkce} Akçe, +${npcQuest.rewardNam} Nam)`,
        tone: 'quest',
        action: 'claim_quest',
        questId: npcQuest.id,
      });
    } else if (npcQuest.kind === 'deliver_letter') {
      const destNode = npcQuest.targetNodeId
        ? state.nodes.find((n) => n.id === npcQuest.targetNodeId)
        : undefined;
      text = `"Mühürlü fermanı vakit kaybetmeden ${destNode?.name || 'hedef şehre'} ulaştırıp ${destNode?.lordName || 'Vali’ye'} bizzat teslim et evlat!"`;
    } else {
      text = `"Verdiğim görevi unutmadın değil mi? ${npcQuest.shortObjective}. Başardığında bana dön, ödülün hazır!"`;
    }
  } else if (state.worldNews && state.worldNews.length > 0 && Math.random() < 0.75) {
    text = `${text}\n\n"Duydun mu? ${state.worldNews[0].headline} Anadolu’da dengeler her gün yeniden kuruluyor."`;
  }

  // Face-to-Face Diplomacy directly with this settlement's Tribal Leader!
  if (node.type === 'tribe' && node.tribeId) {
    const tr = state.tribes[node.tribeId];
    if (tr) {
      choices.push(
        {
          id: `face_gift_${tr.id}`,
          label: `🎁 ${speakerName}’a Hediye Sun (-45 Akçe)`,
          hint: `Yüz yüze diplomasi: +18 İlişki (Mevcut: ${tr.relation})`,
          tone: 'diplomatic',
          disabled: state.akce < 45,
          action: 'tribe_diplo',
          tribeDiplo: { tribeId: tr.id, action: 'gift' },
        },
        {
          id: `face_feast_${tr.id}`,
          label: `🍖 ${tr.name} ile Ortak Toy Kur (-12 Azık)`,
          hint: `+22 İlişki & +6 Dirlik (Müttefik eşiği: 60)`,
          tone: 'diplomatic',
          disabled: state.azik < 12,
          action: 'tribe_diplo',
          tribeDiplo: { tribeId: tr.id, action: 'feast' },
        }
      );
      if (!tr.tradePact) {
        choices.push({
          id: `face_pact_${tr.id}`,
          label: `📜 Ticaret Anlaşması İmzala (-60 Akçe)`,
          hint: tr.relation >= 25 ? 'Kalıcı günlük gelir & çarşı indirimi (+15 İlişki)' : 'En az 25 İlişki (Dost) gerekir',
          tone: 'bold',
          disabled: tr.relation < 25 || state.akce < 60,
          action: 'tribe_diplo',
          tribeDiplo: { tribeId: tr.id, action: 'pact' },
        });
      }
    }
  }

  choices.push({
    id: 'lord_close',
    label: 'Görüşmek üzere, selametle.',
    tone: 'neutral',
    action: 'close',
  });

  return {
    id: `npc_lord_${node.id}_${state.day}`,
    title: `${node.name} — Huzur`,
    speakerName,
    speakerRole,
    portrait,
    text,
    choices,
  };
}

/**
 * Interactive Thank-You & Reaction Dialogue shown whenever ANY quest (main story, ferman delivery,
 * Oba construction, tournament, or NPC contract) is turned in / completed!
 */
export function buildQuestCompletionDialogue(state: GameState, q: Quest): DialogueEvent {
  const deliveryNode =
    q.kind === 'deliver_letter' && q.targetNodeId
      ? state.nodes.find((n) => n.id === q.targetNodeId)
      : undefined;

  const speakerName = deliveryNode?.lordName || q.giverName;
  const speakerRole = deliveryNode?.lordTitle || q.giverRole;
  const portrait = deliveryNode ? 'elci' : q.portrait;
  const itemDef = q.rewardItemId ? EQUIPMENT_CATALOG.find((e) => e.id === q.rewardItemId) : undefined;
  const tribeName = q.rewardTribeId ? state.tribes[q.rewardTribeId]?.name : undefined;

  const rewardParts: string[] = [`+${q.rewardAkce}🪙 Akçe`, `+${q.rewardNam}👑 Nam`, '+8🔥 Dirlik'];
  if (itemDef) rewardParts.push(`🎁 ${itemDef.name}`);
  if (tribeName && q.rewardRelation) rewardParts.push(`🤝 ${tribeName} (+${q.rewardRelation} İlişki)`);

  let reaction = '';
  let eventVisual: DialogueEvent['eventVisual'] = 'envoy';

  switch (q.id) {
    case 'main_1_sogut':
      reaction =
        `"Sözün eriymişsin ${state.playerName}! Atalarının gözündeki o kararlılığı sende yeniden gördüm. Buyur, Söğüt çarşısından bölüğüne ilk harçlık olsun — şimdi kendi obana ya da şehrimizin Asker Ocağı’na uğrayıp yanına sağlam yiğitler topla!"`;
      break;
    case 'main_1b_recruit':
      reaction =
        `"İşte şimdi bir beyin bölüğüne benzedik Beyim! Erlerimizin gözü pek, kılıçları keskin. Aksakallı Dede obada seni bekler — doğrudan inlere dalmadan önce çevrenin güvenliğini sağlamamızı isteyecektir."`;
      break;
    case 'main_2a_patrols':
      reaction =
        `"Helal olsun evlat! Haritada cirit atan düşman birliklerini kırıp yolları yeniden emniyete aldın. Eşkıyaların gözü korktu, dış destekleri dağıldı — artık Kızıl Dere İni’nin üstüne yürüyüp Kör İshak’ın defterini dürme vaktidir!"`;
      break;
    case 'main_2_bandit':
      reaction =
        `"Müjdeler olsun! Kızıl Dere İni düştü, Söğüt yolları yeniden hürdür! Halk senin adını fısıldamaya başladı evlat. Şimdi ganimetle kendi obamızı ayağa kaldırma zamanıdır!"`;
      break;
    case 'main_3_oba':
      reaction =
        `"Şu yükselen direklere, tüten ocaklara bak Beyim! Küllenmiş ateş yeniden harlandı, obamız artık düşmana korku dosta güven veren bir yurda dönüşüyor!"`;
      break;
    case 'main_3b_companions':
      reaction =
        `"Yanına sadık ve mahir yoldaşlar katmak büyük bir beyliğin temelidir Beyim! Artık hem seferde hem obada omuz omuza yürüyecek seçkin erlerimiz var."`;
      break;
    case 'main_3c_caravan':
      eventVisual = 'caravan';
      reaction =
        `"Kervanımız hayırla yola çıktı evlat! Artık kılıcın kadar ticaretin de güçlüdür; İpek Yolu’nun bereketi obamızın hazinesine akacak."`;
      break;
    case 'main_3d_alliance':
      reaction =
        `"Altı zaferle çeliğin de ordun da pişti evlat! Artık kuzeydeki büyük tekfur kalelerine yürümeye hazırsın; Allah kılıcını keskin eylesin!"`;
      break;
    case 'main_4_iznik':
      reaction =
        `"İznik surlarında Türkmen sancağı dalgalanıyor! Bizans’ın sınır kilidi kırıldı — artık önünde yalnızca son büyük imtihan, Kızıl Bozkır Ordugâhı kaldı!"`;
      break;
    case 'main_5_final':
      reaction =
        `"Atalarının asırlık duası kabul oldu ${state.playerName}! Kızıl Bozkır dağıldı, sınır boyunda senin adaletin ve sancağın hüküm sürecek!"`;
      break;
    case 'npc_hasan_letter':
      eventVisual = 'envoy';
      reaction =
        `"Mühür kırılmadan elime ulaştı! *Emir Alâeddin balmumunu açıp fermanı dikkatle okur ve başını kaldırır.* Subaşı Hasan Bey’in bu uyarısı Karahisar için hayati kıymettedir ${state.playerName}. Eşkıya dolu yollardan sağ salim getirdiğin için sana minnettarım — hakkın olan kese ve övgü senindir!"`;
      break;
    case 'npc_hasan_tournament':
      reaction =
        `"Meydanda kılıcını konuşturduğunu gözlerimle gördüm ${state.playerName}! Söğüt halkı hâlâ senin adını haykırıyor. Şampiyonluk hakkındır — işte vaat ettiğim ödül!"`;
      break;
    case 'npc_alaeddin_grand_tourney':
      reaction =
        `"Bileği bükülmeyen gerçek bir cengâvermişsin ${state.playerName}! Karahisar divanı önünde adını övgüyle andık; bu bey tolgası ancak senin gibi bir yiğide yakışır."`;
      break;
    case 'npc_selcan_pact':
      reaction =
        `"Yaylacı Obası’yla kardeşlik ve ticaret bağımız hayırlı olsun ${state.playerName}! Obanın bereketi daim olsun, binek atımız da seferlerinde rüzgâr gibi uçsun!"`;
      break;
    case 'npc_selcan_winter_stock':
      reaction =
        `"Aferin yiğidim, kilerini kış gelmeden doldurmuşsun! Tedbirli bey ne fırtınadan korkar ne kıtlıktan. Sözüm sözdür, işte ödülün!"`;
      break;
    case 'npc_oba_kisla':
      reaction =
        `"Kışlamızın çatı kirişleri yükseldi, talim meydanından kılıç sesleri geliyor evlat! Artık daha kalabalık ve seçkin bir bölük besleyebiliriz. Elin dert görmesin!"`;
      break;
    case 'npc_oba_demirci':
      reaction =
        `"Örsün sesi obanın dört bir yanında yankılanıyor! Demirci Ocağı sayesinde erlerimizin kılıçları artık daha keskin, zırhları daha sağlam olacak. Hayırlı olsun evlat!"`;
      break;
    case 'npc_oba_fortify':
      reaction =
        `"Oban artık derme çatma bir konak değil, surları ve ocaklarıyla müstahkem bir Türkmen yurdudur! Atalarının ruhu şad oldu evlat — bu zırhı gururla kuşan!"`;
      break;
    case 'npc_oba_citadel':
      reaction =
        `"Şu ihtişama bak ${state.playerName}! Küçük bir ateşten koskoca bir Uç Beyliği merkezi kurdun. Dört bir yandan tüccarlar ve yiğitler artık bizim obamıza akın edecek!"`;
      break;
    case 'npc_alaeddin_bandits':
      reaction =
        `"Kara Rüstem’in Sarpkaya belasını temizledin ya, Karahisar kervanları rahat nefes aldı ${state.playerName}! Minnettarım — işte altın kesen ve örme zincir zırhın!"`;
      break;
    case 'npc_oguz_mine':
      reaction =
        `"Karadağ ocağımız yeniden Türkmen çekiçleriyle çınlıyor ${state.playerName}! Kızılkaya Obası bu iyiliğini asla unutmaz — bundan böyle ebedî müttefikiniz!"`;
      break;
    case 'npc_oguz_treasury':
      reaction =
        `"Hazineyi doldurup ticaretin hakkını vermişsin Beyim! Hem kılıçta hem hesapta usta olan beyin sırtı yere gelmez. Buyur payın!"`;
      break;
    case 'npc_timur_fortress':
      reaction =
        `"Demirkapı Hisarı düştü, Tekfur Leon’un kibri yerle bir oldu! Bozok atlıları bundan sonra nerede sancak açarsan yanında dörtnala koşacaktır ${state.playerName}!"`;
      break;
    case 'npc_timur_five_wins':
      reaction =
        `"Beş muharebeden alnının akıyla çıktın ${state.playerName}! Biz Bozoklar gerçek savaşçıya hürmet ederiz — ganimet payın ve dostluğumuz senindir!"`;
      break;
    default: {
      if (q.kind === 'build_oba') {
        reaction = `"Obamızın yeni yapıları tamamlandı evlat! Her yükselen çatı, atalarının mirasını biraz daha ölümsüz kılıyor. Emeklerin için teşekkürler — ödülün hazır!"`;
      } else if (q.kind === 'deliver_letter') {
        reaction = `"Fermanı vaktiyle ve eksiksiz ulaştırdığın için çok teşekkür ederim ${state.playerName}! Güvenirliğini ispatladın — işte vaat edilen ödülün!"`;
      } else if (q.kind === 'capture_node') {
        reaction = `"Düşman sığınağını dağıttığını duyduk ${state.playerName}! Bölge halkı sana duacıdır. Sözümüz sözdür — işte hakkın olan ödül!"`;
      } else if (q.kind === 'win_tournament') {
        reaction = `"Meydandaki zaferin dilden dile dolaşıyor ${state.playerName}! Tebrikler şampiyon — işte ödülün!"`;
      } else {
        reaction = `"Sözünü tuttun ve «${q.title}» görevini alnının akıyla tamamladın ${state.playerName}! Emeklerin için teşekkür ederim — ödülün hayırlı olsun!"`;
      }
      break;
    }
  }

  return {
    id: `quest_done_${q.id}_${state.day}_${Date.now()}`,
    title: `✅ GÖREV TAMAMLANDI: ${q.title}`,
    speakerName,
    speakerRole,
    portrait,
    eventVisual,
    text: `${reaction}\n\n🏆 Teslim Alınan Ödül: ${rewardParts.join(' • ')}`,
    choices: [
      {
        id: 'quest_done_ack',
        label: 'Sağ olasın — Yola Devam!',
        tone: 'quest',
        action: 'close',
      },
    ],
  };
}

/**
 * Intercepting a live Roaming Warband on the regional map -> launches the FULL 40–60s Battle Arena!
 */
export function buildRoamingWarbandParley(
  state: GameState,
  entity: RoamingEntity,
  intercepted = false
): DialogueEvent {
  const playerPower = computeQuickSquadPower(state);
  const warbandPower = entity.power || Math.max(30, Math.round(playerPower * 0.85));
  const verdict =
    playerPower >= warbandPower * 1.15
      ? 'Üstünlük sende — harika ganimet & XP fırsatı!'
      : playerPower >= warbandPower * 0.82
        ? 'Denk çarpışma — canlı taktiklerle kazanabilirsin!'
        : 'Tehlikeli birlik — kalkan & kanat kuşatması şart!';

  const regionTerrain =
    state.activeRegionId === 'ic_bozkir'
      ? 'bozkir'
      : state.activeRegionId === 'kuzey_sinir'
        ? 'dag'
        : 'orman';

  const rDef = getRankDef(state.rank);
  const rIdx = getRankIndex(state.rank);
  const surrenderChance = computeSurrenderChance(playerPower, warbandPower, !!entity.isElite);
  const surrenderAkce = Math.round(28 + warbandPower * 0.48);
  const surrenderNam = Math.round(7 + warbandPower * 0.1);
  const skirmishObj = {
    id: `sk_${entity.id}`,
    name: entity.name,
    leaderName: entity.isElite ? 'Alay Komutanı' : 'Çete Başı',
    terrain: regionTerrain as 'bozkir' | 'orman' | 'dag',
    enemyPower: warbandPower,
    enemyCount: Math.max(4, Math.min(16, Math.round(warbandPower / 15))),
    rewardAkce: Math.round((entity.isElite ? 75 : 45) + warbandPower * 0.78),
    rewardNam: Math.round((entity.isElite ? 22 : 14) + warbandPower * 0.22),
    roamingId: entity.id,
  };

  const roamText = intercepted
    ? `"Nereye kaçıyorsun ${rDef.honorific}?! ${entity.name} yolunu kesti, etrafın sarıldı! Ya kılıç çeker meydana çıkarsın ya da canının bedelini ağır ödeyip çemberden sıyrılırsın — bedelsiz geçiş yok!"`
    : rIdx === 0
      ? `"Haha, atı bile olmayan yaya bir acemi! ${entity.name} topraklarında ne arıyorsun? Kılıcın varsa meydana çık!"`
      : entity.isElite
        ? `"Demek namı yürüyen ${rDef.title} ${state.playerName} sensin! ${entity.name} senin gibi beyleri çok gördü — çeliğini konuştur!"`
        : playerPower >= warbandPower * 1.45
          ? `"Durun... Gelen ${rDef.title} ${state.playerName}! ${entity.name} olarak sayımız az ama kılıcımız hâlâ belimizde — ne dilersin?"`
          : rIdx >= 4
            ? `"Durun! Gelen ${rDef.title} ${state.playerName}! ${entity.name} olarak geri adım atmayız ama bu iş kanlı olacak!"`
            : `"Dur bakalım ${rDef.honorific}! ${entity.name} topraklarında izinsiz dolaşıyorsun. Kılıçların keskinse meydana çık, yoksa toz ol!"`;

  const choices: DialogueChoice[] = [];
  if (playerPower >= warbandPower * 0.8) {
    choices.push({
      id: 'offer_surrender_roaming',
      label: '🏳️ Komutana Teslim Olma Teklifi Et',
      hint: `Güç farkına göre teslim ihtimali: ~%${Math.round(surrenderChance * 100)} (Kabul: +${surrenderAkce}🪙, +${surrenderNam} Nam • Red: Savaş!)`,
      tone: 'diplomatic',
      action: 'offer_surrender',
      surrenderChance,
      surrenderReward: { akce: surrenderAkce, nam: surrenderNam, removeRoamingId: entity.id },
      skirmish: skirmishObj,
    });
  }

  choices.push({
    id: 'fight_roaming',
    label: entity.isElite
      ? '⚔️ Elit Meydan Muharebesine Gir! (Yüksek Ganimet)'
      : '⚔️ Meydan Muharebesine Gir! (Canlı Savaş)',
    hint: `Senin Gücün: ${playerPower} vs Düşman: ${warbandPower} • ${verdict}`,
    tone: 'bold',
    action: 'start_skirmish',
    skirmish: skirmishObj,
  });

  if (intercepted) {
    // Intercepted on the road -> NO FREE ESCAPE! Must pay ransom, drop gear/supplies, or sacrifice a rearguard!
    const ransomAkce = Math.max(35, Math.round(warbandPower * 0.55));
    const hasInvItem = state.inventory.length > 0;
    const hasRegularSoldier = state.soldiers.some(
      (s) => !s.isHero && !s.isCompanion && s.name !== 'Turgut'
    );

    choices.push({
      id: 'intercept_ransom',
      label: `🪙 Kurtulmalık Öde & Çekil (-${ransomAkce} Akçe)`,
      hint:
        state.akce >= ransomAkce
          ? `Canını kurtarmak için ${ransomAkce} Akçe ve -5 Dirlik verip sıyrıl`
          : `Yeterli akçen yok (${ransomAkce}🪙 gerekli)`,
      tone: 'neutral',
      disabled: state.akce < ransomAkce,
      action: 'event_effect',
      effect: {
        akce: -ransomAkce,
        moral: -5,
        logText: `🚨 Yolun kesildi! ${entity.name} birliğine ${ransomAkce} Akçe kurtulmalık ödeyip kurtuldun (-5 Dirlik).`,
      },
    });

    choices.push({
      id: 'intercept_drop_loot',
      label: hasInvItem
        ? '🎒 Heybeden 1 Eşya & 4 Azık Bırakıp Sıyrıl'
        : '🍞 Erzak Bırakıp Sıyrıl (-10 Azık, -6 Dirlik)',
      hint: hasInvItem
        ? 'Düşman eşyaya üşüşürken çemberden çık (1 ekipman + 4 Azık kaybedilir)'
        : state.azik >= 6
          ? 'Yükünü arkada bırakıp at sür (-10 Azık, -6 Dirlik)'
          : 'Bırakacak yeterli eşya/azığın yok',
      tone: 'neutral',
      disabled: !hasInvItem && state.azik < 6,
      action: 'event_effect',
      effect: hasInvItem
        ? {
            sacrificeRandomItem: true,
            azik: -4,
            moral: -6,
            logText: `🚨 ${entity.name} çemberinden çıkmak için heybeden eşya ve erzak bıraktın!`,
          }
        : {
            azik: -10,
            moral: -6,
            logText: `🚨 ${entity.name} çemberinden kaçarken -10 Azık arkada kaldı (-6 Dirlik)!`,
          },
    });

    choices.push({
      id: 'intercept_rearguard',
      label: hasRegularSoldier
        ? '🛡️ Artçı Bırakıp Çemberi Yar (1 Asker Kayıp!)'
        : '🩸 Yaralanarak Çemberi Yar (Ağır Hasar, -12 Dirlik)',
      hint: hasRegularSoldier
        ? '1 askerin arkada kalarak düşmanı oyalar — kaçarsın ama 1 asker kaybedersin (-10 Dirlik)'
        : 'Sıyrılırken tüm birlik ağır yara alır ve -6 Nam kaybedersin',
      tone: 'danger',
      action: 'event_effect',
      effect: hasRegularSoldier
        ? {
            sacrificeRegularSoldier: true,
            moral: -10,
            nam: -4,
            logText: `🚨 ${entity.name} çemberini yarmak için 1 artçı asker feda edildi (-10 Dirlik, -4 Nam)!`,
          }
        : {
            damageSquad: 28,
            moral: -12,
            nam: -6,
            logText: `🚨 ${entity.name} kuşatmasını yararken ağır yaralandın (-12 Dirlik, -6 Nam)!`,
          },
    });
  } else {
    choices.push(
      {
        id: 'bribe_roaming',
        label: 'Yol Hakkı Verip Sıyrıl (-20 Akçe)',
        hint: state.akce >= 20 ? 'Savaşmadan yoluna devam et' : 'Yeterli akçen yok',
        tone: 'neutral',
        disabled: state.akce < 20,
        action: 'event_effect',
        effect: {
          akce: -20,
          logText: `${entity.name} birliğine 20 Akçe bırakıp çatışmadan uzaklaştın.`,
        },
      },
      {
        id: 'avoid_roaming',
        label: 'Geri Çekil & Uzaklaş',
        action: 'close',
      }
    );
  }

  return {
    id: `roam_war_${entity.id}`,
    title: intercepted
      ? `🚨 YOLUN KESİLDİ! ${entity.name}`
      : entity.isElite
        ? `🦅 ${entity.name} — Seçkin Ordu`
        : `${entity.name} — Yol Kesme`,
    speakerName: entity.isElite ? 'Düşman Alay Komutanı' : 'Çete Başı',
    speakerRole: intercepted
      ? 'Yolda Yakalandın — Bedelsiz Kaçış Yok!'
      : entity.isElite
        ? 'Üst Kademe Sınır Ordusu'
        : 'Gezen Düşman Birliği',
    portrait: 'komutan',
    eventVisual: entity.isElite ? 'envoy' : 'ambush',
    text: roamText,
    choices,
  };
}

export function rollRoadEvent(state: GameState, guaranteed = false): DialogueEvent | null {
  const allyCount = Object.values(state.tribes).filter((t) => t.relation >= 60).length;
  const soloAmbushBump = getRankIndex(state.rank) >= 3 && allyCount === 0 ? 0.1 : 0;
  if (!guaranteed && Math.random() > 0.42 + soloAmbushBump) return null;

  const playerPower = computeQuickSquadPower(state);
  const ambushPower = Math.max(32, Math.round(playerPower * (0.78 + Math.random() * 0.24)));
  const regionTerrain =
    state.activeRegionId === 'ic_bozkir'
      ? 'bozkir'
      : state.activeRegionId === 'kuzey_sinir'
        ? 'dag'
        : 'orman';

  interface RoadEventTemplate {
    key: string;
    isUnique?: boolean;
    weight?: number;
    build: () => DialogueEvent;
  }

  const pool: RoadEventTemplate[] = [
    // 1. Real Mid-Road Bandit / Tekfur Ambush -> Full 2D Tactical Battle!
    {
      key: 'ambush_pass',
      build: () => ({
        id: `evt_ambush_${Date.now()}`,
        eventTemplateId: 'ambush_pass',
        title: '1300’ler Anadolu Yolu — Pusu!',
        speakerName: 'Tekfur Öncüsü',
        speakerRole: 'Yol Kesen Müfreze',
        portrait: 'komutan',
        eventVisual: 'ambush',
        text: '"Geçit tutuldu! Atlılarımız tepeyi sardı; ya tüm keseni bırakırsın ya da bu dar geçitte kılıçlar konuşur!"',
        choices: [
          {
            id: 'fight_ambush',
            label: '⚔️ Pusuyu Yar! (Canlı Meydan Savaşı)',
            hint: `Gücün: ${playerPower} vs Pusu: ${ambushPower} • Ganimet Sandığı + Akçe!`,
            tone: 'bold',
            action: 'start_skirmish',
            skirmish: {
              id: `sk_amb_${Date.now()}`,
              name: 'Geçit Pususu',
              leaderName: 'Tekfur Öncüsü',
              terrain: regionTerrain,
              enemyPower: ambushPower,
              enemyCount: Math.max(4, Math.min(12, Math.round(ambushPower / 15))),
              rewardAkce: Math.round(52 + ambushPower * 0.65),
              rewardNam: Math.round(12 + ambushPower * 0.14),
            },
          },
          {
            id: 'pay_ambush',
            label: 'Geçit Haracı Öde (-28 Akçe)',
            hint: state.akce >= 28 ? 'Kan dökmeden geç' : 'Yeterli akçen yok',
            tone: 'neutral',
            disabled: state.akce < 28,
            action: 'event_effect',
            effect: {
              akce: -28,
              moral: -4,
              logText: 'Geçit pususuna 28 Akçe bırakıp yoluna devam ettin.',
            },
          },
          {
            id: 'sneak_ambush',
            label: 'Sarp Patikadan Sıyrıl (-3 Azık)',
            hint: state.azik >= 3 ? 'Savaşmadan dolaş, zaman & azık gider' : 'Yeterli azık yok',
            tone: 'diplomatic',
            disabled: state.azik < 3,
            action: 'event_effect',
            effect: {
              azik: -3,
              nam: 4,
              logText: 'Sarp keçi yolundan dolaşarak pusuyu atlattınız.',
            },
          },
        ],
      }),
    },
    // 2. Stranded Silk Road Caravan
    {
      key: 'mud_caravan',
      build: () => ({
        id: `evt_caravan_${Date.now()}`,
        eventTemplateId: 'mud_caravan',
        title: 'Çamura Saplanan İpek Kervanı',
        speakerName: 'Kervanbaşı Hacı Yunus',
        speakerRole: 'Anadolu Tüccarı',
        portrait: 'elci',
        eventVisual: 'caravan',
        text: '"Beyim! Kağnı dingili kırıldı, uzaktan çapulcu sesleri geliyor. Bize yardım edersen hem kesemi açarım hem şifa merhemi veririm!"',
        choices: [
          {
            id: 'help_caravan',
            label: 'Kervanı Kurtar (-2 Kereste)',
            hint: '+65 Akçe, +1 Şifa Merhemi, +10 Nam',
            tone: 'diplomatic',
            disabled: state.kereste < 2,
            action: 'event_effect',
            effect: {
              kereste: -2,
              akce: 65,
              nam: 10,
              moral: 6,
              giveConsumableId: 'merhem',
              logText: 'Kervanı kurtardın! Tüccar 65 Akçe ve 1 Şifa Merhemi hediye etti.',
            },
          },
          {
            id: 'escort_caravan_food',
            label: 'Askerlerinle Kağnıyı Çek (-2 Azık)',
            hint: '+50 Akçe, +7 Nam, +5 Dirlik',
            tone: 'bold',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              akce: 50,
              nam: 7,
              moral: 5,
              logText: 'Askerlerin kağnıyı çamurdan çıkardı (+50 Akçe, +7 Nam).',
            },
          },
          {
            id: 'raid_caravan',
            label: 'Kervanı Yağmala!',
            hint: '+95 Akçe, +1 Ganimet Sandığı ama -16 Nam, -10 Dirlik',
            tone: 'danger',
            action: 'event_effect',
            effect: {
              akce: 95,
              nam: -16,
              moral: -10,
              giveConsumableId: 'sandik',
              logText: 'Kervanı yağmaladın (+95 Akçe, +1 Ganimet Sandığı, -16 Nam).',
            },
          },
        ],
      }),
    },
    // 3. Wounded Seljuk Veteran on the Road
    {
      key: 'wounded_alp',
      build: () => ({
        id: `evt_wounded_alp_${Date.now()}`,
        eventTemplateId: 'wounded_alp',
        title: 'Yol Kenarında Yaralı Selçuklu Alpi',
        speakerName: 'Yaralı Alp Sungur',
        speakerRole: 'Dağılmış Sınır Müfrezesi',
        portrait: 'hero',
        eventVisual: 'wounded',
        text: '"Beyim... Eşkıyalar birliğimizi bastı. Yarama bir lokma azık ve sargı verirsen kılıcımla ömür boyu sancağının altında dururum!"',
        choices: [
          {
            id: 'save_alp',
            label: 'Yarasını Sar & Bölüğüne Al (-2 Azık)',
            hint: 'Kapasiten varsa ücretsiz 1 asker katılır (+1 Kılıç Bileme Taşı!)',
            tone: 'bold',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              addRecruit: true,
              moral: 7,
              giveConsumableId: 'bileme',
              logText: 'Yaralı alpi kurtardın — bölüğüne katıldı ve sana Bileme Taşı verdi!',
            },
          },
          {
            id: 'send_oba',
            label: 'Harçlık Verip Obaya Yolla (-15 Akçe)',
            hint: '+9 Nam, +6 Dirlik',
            tone: 'diplomatic',
            disabled: state.akce < 15,
            action: 'event_effect',
            effect: {
              akce: -15,
              nam: 9,
              moral: 6,
              logText: 'Yaralı yiğide harçlık verip güvenli obaya gönderdin (+9 Nam).',
            },
          },
        ],
      }),
    },
    // 4. Abandoned Battle Wreckage / Scavenge
    {
      key: 'battle_wreck',
      build: () => ({
        id: `evt_wreck_${Date.now()}`,
        eventTemplateId: 'battle_wreck',
        title: 'Terk Edilmiş Çarpışma Meydanı',
        speakerName: 'Turgut',
        speakerRole: 'Sadık Yoldaşın',
        portrait: 'hero',
        eventVisual: 'wreck',
        text: '"Beyim, burada birkaç gün önce bir kervan çarpışması olmuş. Kırık kalkanlar, demir külçeleri ve kilitli bir sandık duruyor!"',
        choices: [
          {
            id: 'scavenge_all',
            label: 'Meydanı Tara & Ganimeti Topla',
            hint: '+3 Demir, +2 Kereste, +1 Ganimet Sandığı!',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              demir: 3,
              kereste: 2,
              giveConsumableId: 'sandik',
              logText: 'Terk edilmiş meydandan +3 Demir, +2 Kereste ve 1 Ganimet Sandığı topladın!',
            },
          },
          {
            id: 'bury_fallen',
            label: 'Önce Şehitleri Defnet, Sonra Demir Al',
            hint: '+10 Nam, +10 Dirlik, +2 Demir',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              demir: 2,
              nam: 10,
              moral: 10,
              logText: 'Şehitleri hürmetle defnettin; birliğin morali yükseldi (+10 Nam, +10 Dirlik).',
            },
          },
        ],
      }),
    },
    // 5. Wandering Anatolian Dervish & Ozan
    {
      key: 'wandering_dervish',
      build: () => ({
        id: `evt_dervish_${Date.now()}`,
        eventTemplateId: 'wandering_dervish',
        title: 'Gezgin Anadolu Dervişi & Ozan',
        speakerName: 'Derviş Yunus',
        speakerRole: 'Horasan Ereni',
        portrait: 'bilge',
        eventVisual: 'dervish',
        text: '"Selam olsun Uç Beyine! Uzun yolda yorulmuşsunuz. Soframıza buyurun; hem kopuz çalıp gönlünüzü açalım hem yaralarınızı saralım."',
        choices: [
          {
            id: 'dervish_feast',
            label: 'Sofra Kur & Hayır Duası Al (-15 Akçe)',
            hint: 'Kısmi şifa (+25 Can) + 1 Kımız & Bal + 8 Nam!',
            tone: 'diplomatic',
            disabled: state.akce < 15,
            action: 'event_effect',
            effect: {
              akce: -15,
              partialHeal: 25,
              nam: 8,
              moral: 10,
              giveConsumableId: 'kimiz',
              logText: 'Dervişin duası ve kopuzu birliğe şifa oldu (+25 Can, +1 Kımız & Bal)!',
            },
          },
          {
            id: 'dervish_talk',
            label: 'Sohbet Et & Yoluna Devam Et',
            hint: '+8 Dirlik',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              moral: 8,
              logText: 'Dervişin hikmetli sözleri birliğe ferahlık verdi (+8 Dirlik).',
            },
          },
        ],
      }),
    },
    // 6. Mountain Pass Storm / River Flood
    {
      key: 'pass_storm',
      build: () => ({
        id: `evt_storm_${Date.now()}`,
        eventTemplateId: 'pass_storm',
        title: state.season === 'kis' ? 'Sert Bozkır Tipisi Bastırdı!' : 'Taşkın Nehir & Dağ Fırtınası',
        speakerName: 'Turgut',
        speakerRole: 'Sadık Yoldaşın',
        portrait: 'hero',
        eventVisual: 'storm',
        text: '"Beyim, göz gözü görmüyor, geçit çamura döndü! Odun yakıp fırtınanın dinmesini mi bekleyelim, yoksa atları sürüp geçelim mi?"',
        choices: [
          {
            id: 'camp_storm',
            label: 'Kuytuda Ateş Yak & Bekle (-2 Kereste, -2 Azık)',
            hint: 'Birlik zarar görmez (+6 Dirlik)',
            tone: 'diplomatic',
            disabled: state.azik < 2 || state.kereste < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              kereste: -2,
              moral: 6,
              logText: 'Fırtınayı sıcak ateş başında sağ salim atlattınız (+6 Dirlik).',
            },
          },
          {
            id: 'push_storm',
            label: 'Durmak Yok, Yürü!',
            hint: 'Kaynak harcanmaz ama birlik yorulur (-8 Dirlik, hafif yara)',
            tone: 'danger',
            action: 'event_effect',
            effect: {
              moral: -8,
              damageSquad: 10,
              logText: 'Fırtınaya karşı yürüdünüz; birlik yoruldu.',
            },
          },
        ],
      }),
    },
    // 7. ONE-TIME Unique Discovery: Ancient Seljuk Vault (NEVER repeats!)
    {
      key: 'vault_keykubad',
      isUnique: true,
      build: () => ({
        id: `evt_vault_${Date.now()}`,
        eventTemplateId: 'vault_keykubad',
        isUniqueEvent: true,
        title: '✨ Kadim Selçuklu Mahzeni — Gizemli Keşif',
        speakerName: 'Mahzen Bekçisi İhtiyar',
        speakerRole: 'Eski Selçuklu Hazinedarı',
        portrait: 'bilge',
        eventVisual: 'mystery',
        text: '"Dur yolcu... Bu taş kemerin ardında Alâeddin Keykubad devrinden kalma mühürlü bir savaş risalesi ve çelik sandık yatar. Yalnızca atalarının sözünü unutmayan hakiki bir beye açılır!"',
        choices: [
          {
            id: 'vault_honor',
            label: 'Ataların Adıyla Yemin Et & Risaleyi İste (-3 Azık)',
            hint: '+1 📜 Cengname (Gizli Savaş Taktiği!) +10 Nam',
            tone: 'quest',
            disabled: state.azik < 3,
            action: 'event_effect',
            effect: {
              azik: -3,
              nam: 10,
              moral: 8,
              giveConsumableId: 'cengname',
              logText: 'Kadim Selçuklu mahzeninden gizli bir Cengname Risalesi çıkardın (+10 Nam)!',
            },
          },
          {
            id: 'vault_steel',
            label: 'Bekçiye Azık Bırak & Sandığı Aç (-2 Azık)',
            hint: '+1 Ganimet Sandığı, +4 Demir, +6 Dirlik',
            tone: 'diplomatic',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              demir: 4,
              moral: 6,
              giveConsumableId: 'sandik',
              logText: 'Kadim mahzen bekçisi sana +4 Demir ve mühürlü 1 Ganimet Sandığı emanet etti!',
            },
          },
        ],
      }),
    },
    // 8. Night Frontier Spy / Rival Beylik Secret
    {
      key: 'frontier_spy',
      build: () => ({
        id: `evt_spy_${Date.now()}`,
        eventTemplateId: 'frontier_spy',
        title: '🦅 Gece Sınır Casusu — Gizli İstihbarat',
        speakerName: 'Peçeli Ulak',
        speakerRole: 'Bilinmeyen Anadolu Muhbiri',
        portrait: 'elci',
        eventVisual: 'envoy',
        text: '"Sessiz ol Beyim... Bizans Tekfurları ile Germiyan öncülerinin gizli buluşmasını gördüm. Bu haberi savaş meydanında lehine çevirebilir ya da Karahisar tüccarlarına satabilirsin."',
        choices: [
          {
            id: 'spy_tactic',
            label: 'İstihbaratı Ordun İçin Kullan (-20 Akçe)',
            hint: '+1 📯 Altın Savaş Borusu (+4 KP), +10 Nam!',
            tone: 'bold',
            disabled: state.akce < 20,
            action: 'event_effect',
            effect: {
              akce: -20,
              nam: 10,
              giveConsumableId: 'boru',
              logText: 'Sınır casusunun gizli istihbaratıyla +1 Altın Savaş Borusu ve +10 Nam kazandın!',
            },
          },
          {
            id: 'spy_sell',
            label: 'Haberi Kervancılara Sat',
            hint: '+70 Akçe',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              akce: 70,
              logText: 'Gizli sınır haberini tüccarlara satarak +70 Akçe kazandın.',
            },
          },
        ],
      }),
    },
    // 9. Steppe Wolf Pack
    {
      key: 'wolf_pack',
      build: () => ({
        id: `evt_wolf_${Date.now()}`,
        eventTemplateId: 'wolf_pack',
        title: '🐺 Bozkır Kurt Sürüsü Yolu Kesti',
        speakerName: 'Kılavuz İzcisi',
        speakerRole: 'Öncü Gözcü',
        portrait: 'komutan',
        eventVisual: 'storm',
        text: '"Beyim! Aç bir bozkır kurt sürüsü atların kokusunu aldı, çalıların arasından gözleri parlıyor. Yaylarla sürüye karşılık mı verelim, yoksa meşaleyle uzaklaştıralım mı?"',
        choices: [
          {
            id: 'hunt_wolves',
            label: '🏹 Sürüyü Avla & Kürkleri Topla',
            hint: '+2 Kürk ticaret malı, +4 Azık, hafif yara riski',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              azik: 4,
              giveCargo: { id: 'kurk', qty: 2 },
              damageSquad: 6,
              nam: 5,
              logText: 'Kurt sürüsünü dağıttınız (+2 Kürk, +4 Azık, +5 Nam)!',
            },
          },
          {
            id: 'torch_wolves',
            label: '🔥 Meşale Yakıp Sürüyü Korkut (-1 Kereste)',
            hint: 'Kayıpsız geç (+5 Dirlik)',
            tone: 'diplomatic',
            disabled: state.kereste < 1,
            action: 'event_effect',
            effect: {
              kereste: -1,
              moral: 5,
              logText: 'Meşale ateşi kurtları ürküttü, birlik yara almadan geçti (+5 Dirlik).',
            },
          },
          {
            id: 'toss_meat',
            label: 'Azık Atıp Geç (-3 Azık)',
            hint: 'Sürü oyalanırken yoluna devam et',
            tone: 'neutral',
            disabled: state.azik < 3,
            action: 'event_effect',
            effect: {
              azik: -3,
              logText: 'Kurtlara et parçaları bırakarak olaysız geçtiniz (-3 Azık).',
            },
          },
        ],
      }),
    },
    // 10. Ahi Guild Artisans on the Road
    {
      key: 'ahi_guild',
      build: () => ({
        id: `evt_ahi_${Date.now()}`,
        eventTemplateId: 'ahi_guild',
        title: '⚒️ Gezgin Ahi Zanaatkâr Kolu',
        speakerName: 'Ahi Baba Veli',
        speakerRole: 'Anadolu Ahi Loncası',
        portrait: 'bilge',
        eventVisual: 'caravan',
        text: '"Selam olsun Beyim! Çıraklarımızla yeni dövülmüş çeliği Söğüt’e taşırız. Kılıçlarınızı bileyelim yahut ucuza demir külçesi verelim ister misiniz?"',
        choices: [
          {
            id: 'ahi_sharpen',
            label: '⚔️ Silahları Bilettir (-22 Akçe)',
            hint: '+1 Kılıç Bileme Taşı, +6 Dirlik, +6 Nam',
            tone: 'diplomatic',
            disabled: state.akce < 22,
            action: 'event_effect',
            effect: {
              akce: -22,
              nam: 6,
              moral: 6,
              giveConsumableId: 'bileme',
              logText: 'Ahi ustaları kılıçlarınızı biledi (+1 Bileme Taşı, +6 Dirlik)!',
            },
          },
          {
            id: 'ahi_iron',
            label: '⛓️ Kelepir Demir Al (-30 Akçe)',
            hint: '+5 Demir + 1 Demir Külçesi yükü',
            tone: 'quest',
            disabled: state.akce < 30,
            action: 'event_effect',
            effect: {
              akce: -30,
              demir: 5,
              giveCargo: { id: 'demir_kulce', qty: 1 },
              logText: 'Ahi kolundan ucuza +5 Demir ve 1 Demir Külçesi aldın.',
            },
          },
          {
            id: 'ahi_blessing',
            label: 'Hayır Duasıyla Uğurla',
            hint: '+5 Dirlik',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              moral: 5,
              logText: 'Ahi ustaları yolunuzu açık diledi (+5 Dirlik).',
            },
          },
        ],
      }),
    },
    // 11. Broken Wooden Bridge over Gorge
    {
      key: 'broken_bridge',
      build: () => ({
        id: `evt_bridge_${Date.now()}`,
        eventTemplateId: 'broken_bridge',
        title: '🌉 Yıkık Ahşap Köprü & Tüccar Kuyruğu',
        speakerName: 'Köy Kâhyası',
        speakerRole: 'Geçit Ahalisi',
        portrait: 'elci',
        eventVisual: 'wreck',
        text: '"Beyim, sel köprünün direklerini kopardı! Köylüler ve tüccarlar karşıya geçemiyor. Biraz kereste ve el gücüyle onarsan tüm yöre adını hayırla anar!"',
        choices: [
          {
            id: 'fix_bridge',
            label: '🪵 Köprüyü Onar (-3 Kereste)',
            hint: '+55 Akçe bahşiş, +12 Nam, +8 Dirlik!',
            tone: 'diplomatic',
            disabled: state.kereste < 3,
            action: 'event_effect',
            effect: {
              kereste: -3,
              akce: 55,
              nam: 12,
              moral: 8,
              logText: 'Yıkık köprüyü onardın! Köylü ve tüccarlar +55 Akçe ve +12 Nam kazandırdı!',
            },
          },
          {
            id: 'ford_river',
            label: 'Sığ Geçitten Atları Sür',
            hint: 'Kereste harcamazsın (-2 Azık ıslanır)',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              azik: -Math.min(2, state.azik),
              logText: 'Derin sudan geçerken biraz erzak ıslandı ama yoluna devam ettin.',
            },
          },
        ],
      }),
    },
    // 12. Lost Shepherd & Stray Flock
    {
      key: 'stray_flock',
      build: () => ({
        id: `evt_flock_${Date.now()}`,
        eventTemplateId: 'stray_flock',
        title: '🐑 Vadide Kayıp Koyun Sürüsü',
        speakerName: 'Genç Çoban',
        speakerRole: 'Türkmen Yaylacısı',
        portrait: 'elci',
        eventVisual: 'dervish',
        text: '"Beyim! Sis yüzünden sürüm ikiye bölündü, az ötede eşkıya izi var. Kuzuları obama götürmeme yardım edersen sana taze azık ve tuz ikram ederim!"',
        choices: [
          {
            id: 'escort_flock',
            label: '🛡️ Sürüyü Güvenle Obasına Ulaştır',
            hint: '+8 Azık, +1 Tuz yükü, +9 Nam, +6 Dirlik',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              azik: 8,
              nam: 9,
              moral: 6,
              giveCargo: { id: 'tuz', qty: 1 },
              logText: 'Çobanın sürüsünü sağ salim ulaştırdın (+8 Azık, +1 Tuz, +9 Nam)!',
            },
          },
          {
            id: 'buy_sheep',
            label: '🪙 Yoldan Taze Koyun Satın Al (-18 Akçe)',
            hint: '+14 Azık, +4 Dirlik',
            tone: 'quest',
            disabled: state.akce < 18,
            action: 'event_effect',
            effect: {
              akce: -18,
              azik: 14,
              moral: 4,
              logText: 'Çobandan ucuz yolluk aldın (+14 Azık, +4 Dirlik).',
            },
          },
        ],
      }),
    },
    // 13. Exiled Veteran Sipahi Sparring Challenge
    {
      key: 'exiled_sipahi',
      build: () => ({
        id: `evt_sipahi_${Date.now()}`,
        eventTemplateId: 'exiled_sipahi',
        title: '🐎 Sürgün Sipahi ile Kılıç Talimi',
        speakerName: 'Kıdemli Sipahi Kara Ali',
        speakerRole: 'Eski Uç Savaşçısı',
        portrait: 'komutan',
        eventVisual: 'envoy',
        text: '"Hey genç bey! Gözün pek görünüyor. Erlerinle kısa bir talim yapalım; hem eski bozkır vuruşlarını göstereyim hem bileğini sınayayım."',
        choices: [
          {
            id: 'spar_sipahi',
            label: '⚔️ Talime Çık (-2 Azık ikram)',
            hint: '+10 Nam, +8 Dirlik, +1 Bileme Taşı!',
            tone: 'bold',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              nam: 10,
              moral: 8,
              giveConsumableId: 'bileme',
              logText: 'Kıdemli Sipahi ile yapılan talim birliğe şevk ve ustalık kattı (+10 Nam, +1 Bileme Taşı)!',
            },
          },
          {
            id: 'ask_advice',
            label: 'Savaş Tecrübesini Dinle (-10 Akçe)',
            hint: '+7 Nam, +5 Dirlik',
            tone: 'diplomatic',
            disabled: state.akce < 10,
            action: 'event_effect',
            effect: {
              akce: -10,
              nam: 7,
              moral: 5,
              logText: 'Eski sipahinin sınır hikâyeleri birliğe moral verdi (+7 Nam).',
            },
          },
        ],
      }),
    },
    // 14. Ancient Stone Cistern & Cool Spring
    {
      key: 'stone_cistern',
      build: () => ({
        id: `evt_cistern_${Date.now()}`,
        eventTemplateId: 'stone_cistern',
        title: '💧 Eski Taş Sarnıç & Buz Gibi Pınar',
        speakerName: 'Turgut',
        speakerRole: 'Sadık Yoldaşın',
        portrait: 'hero',
        eventVisual: 'mystery',
        text: '"Beyim, kayalıkların dibinde eski bir kervan sarnıcı ve buz gibi su kaynağı bulduk! Atları sulayıp matara doldurabilir ya da yıkık kemerin altını araştırabiliriz."',
        choices: [
          {
            id: 'rest_cistern',
            label: '💧 Suları Doldur & Kısa Soluklan',
            hint: '+18 Can (kısmi şifa), +8 Dirlik, +4 Azık',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              partialHeal: 18,
              moral: 8,
              azik: 4,
              logText: 'Serin pınar başında soluklandınız (+18 Can, +8 Dirlik, +4 Azık).',
            },
          },
          {
            id: 'search_cistern',
            label: '🔦 Kemer Altını Araştır',
            hint: '+35 Akçe, +2 Demir (dikkat: hafif yorgunluk)',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              akce: 35,
              demir: 2,
              moral: -2,
              logText: 'Eski sarnıç kovuğundan unutulmuş akçe kesesi ve demir çıktı (+35 Akçe, +2 Demir)!',
            },
          },
        ],
      }),
    },
    // 15. Unjust Tax Collector vs Villagers
    {
      key: 'tax_dispute',
      build: () => ({
        id: `evt_tax_${Date.now()}`,
        eventTemplateId: 'tax_dispute',
        title: '⚖️ Zorba Mültezim & Sınır Köylüleri',
        speakerName: 'Köy İhtiyarı',
        speakerRole: 'Çaresiz Sınır Köyü',
        portrait: 'bilge',
        eventVisual: 'envoy',
        text: '"Beyim yetiş! Tekfur’un vergi tahsildarı aynı haracı ikinci kez kesmeye kalktı, ambarımızdaki son buğdayı alıyorlar!"',
        choices: [
          {
            id: 'defend_villagers',
            label: '🛡️ Köylüyü Koru & Zorbayı Kov!',
            hint: '+12 Nam, +10 Dirlik, +5 Azık (köylü şükrü)',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              nam: 12,
              moral: 10,
              azik: 5,
              logText: 'Zorba tahsildarı kovdun! Köylüler hayır duası ve +5 Azık sundu (+12 Nam).',
            },
          },
          {
            id: 'mediate_tax',
            label: '⚖️ Adil Uzlaşma Sağla (-12 Akçe)',
            hint: '+8 Nam, +6 Dirlik, tüm obalarla +4 İlişki',
            tone: 'diplomatic',
            disabled: state.akce < 12,
            action: 'event_effect',
            effect: {
              akce: -12,
              nam: 8,
              moral: 6,
              allTribesRelationDelta: 4,
              logText: 'Adil aracılığın tüm komşu obalarda duyuldu (+8 Nam, +4 tüm oba ilişkisi).',
            },
          },
          {
            id: 'ignore_tax',
            label: 'Karışmadan Yoluna Devam Et',
            hint: '-4 Dirlik',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              moral: -4,
              logText: 'Köydeki tartışmaya karışmadan yoluna devam ettin (-4 Dirlik).',
            },
          },
        ],
      }),
    },
    // 16. Rival Beylik Scouts Patrol
    {
      key: 'rival_scouts',
      build: () => ({
        id: `evt_rival_scout_${Date.now()}`,
        eventTemplateId: 'rival_scouts',
        title: '🚩 Komşu Beylik Öncü Müfrezesi',
        speakerName: 'Sınır Subaşısı',
        speakerRole: 'Germiyan / Karaman Öncüsü',
        portrait: 'komutan',
        eventVisual: 'envoy',
        text: '"Durun yiğitler! Bu vadiye bizden önce kimse sancak çekmedi. Dostane selamla bilgi mi paylaşalım, yoksa sınırda kimin sözü geçer görelim mi?"',
        choices: [
          {
            id: 'scout_trade_info',
            label: '🤝 Dostça Selamlaş & Harita Paylaş (-1 Azık)',
            hint: '+7 Nam, +5 Dirlik, +25 Akçe hediye',
            tone: 'diplomatic',
            disabled: state.azik < 1,
            action: 'event_effect',
            effect: {
              azik: -1,
              akce: 25,
              nam: 7,
              moral: 5,
              logText: 'Komşu beylik öncüleriyle dostane selamlaştınız (+25 Akçe, +7 Nam).',
            },
          },
          {
            id: 'scout_clash',
            label: '⚔️ Sınır Üstünlüğünü Göster (Çarpışma!)',
            hint: `Gücün: ${playerPower} vs Öncü: ${Math.max(30, Math.round(ambushPower * 0.9))} • Yüksek Nam & Ganimet`,
            tone: 'bold',
            action: 'start_skirmish',
            skirmish: {
              id: `sk_rival_${Date.now()}`,
              name: 'Rakip Beylik Öncüleri',
              leaderName: 'Sınır Subaşısı',
              terrain: regionTerrain,
              enemyPower: Math.max(30, Math.round(ambushPower * 0.9)),
              enemyCount: Math.max(4, Math.min(11, Math.round((ambushPower * 0.9) / 15))),
              rewardAkce: Math.round(60 + ambushPower * 0.6),
              rewardNam: Math.round(14 + ambushPower * 0.14),
            },
          },
        ],
      }),
    },
  ];

  // Strict anti-repeat filtering:
  // 1. Unique events (like Alaaddin Keykubat's Vault) NEVER trigger twice!
  // 2. Any event in the last 9 road events (recentRoadEventIds) is excluded until plenty of fresh events have played!
  const seenUnique = new Set(state.seenUniqueRoadEventIds || []);
  const recentSet = new Set(state.recentRoadEventIds || []);

  const nonUniqueBlocked = pool.filter((item) => !(item.isUnique && seenUnique.has(item.key)));
  const freshCandidates = nonUniqueBlocked.filter((item) => !recentSet.has(item.key));
  const finalPool = freshCandidates.length > 0 ? freshCandidates : nonUniqueBlocked;

  const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
  return picked.build();
}

/**
 * Royal Beylik / Saltanat Divanı Council Petitions — rendered with Live Visual Divan Gathering!
 */
export function rollDivanPetition(state: GameState): DialogueEvent {
  const rDef = getRankDef(state.rank);
  const honor = rDef.honorific;
  const petitions: (() => DialogueEvent)[] = [
    () => ({
      id: `divan_tax_${state.day}`,
      title: `📜 ${rDef.title} Divanı — Köylü Arzuhali`,
      speakerName: 'Köy İhtiyarı',
      speakerRole: 'Sınır Ahalisi Temsilcisi',
      portrait: 'bilge',
      sceneKind: 'divan',
      text: `"${honor}, bu yıl ekinler kurak geçti. Eğer bu mevsim vergiyi affedip ambardan azık dağıtırsan bütün köyler dualarını ve yiğitlerini sancağına gönderir."`,
      choices: [
        {
          id: 'div_mercy',
          label: 'Vergiyi Affet & Azık Dağıt (-8 Azık)',
          hint: '+22 Nam, +12 Dirlik + 1 Gönüllü Asker!',
          tone: 'quest',
          disabled: state.azik < 8,
          action: 'event_effect',
          effect: {
            azik: -8,
            nam: 22,
            moral: 12,
            addRecruit: true,
            logText: 'Divanda adaletle hükmettin; köylüler şükranla 1 yiğit gönderdi (+22 Nam, +12 Dirlik)!',
          },
        },
        {
          id: 'div_collect',
          label: 'Hazineye Akçe Lazım, Vergiyi Topla',
          hint: '+95 Akçe ama -8 Dirlik, -6 Nam',
          tone: 'danger',
          action: 'event_effect',
          effect: {
            akce: 95,
            moral: -8,
            nam: -6,
            logText: 'Divan emriyle ağır vergi toplandı (+95 Akçe, -8 Dirlik).',
          },
        },
        {
          id: 'div_half',
          label: 'Orta Yol: Yarım Vergi Al',
          hint: '+40 Akçe, +6 Nam',
          tone: 'diplomatic',
          action: 'event_effect',
          effect: {
            akce: 40,
            nam: 6,
            logText: 'Dengeli vergi fermanı yayınladın (+40 Akçe, +6 Nam).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_book_${state.day}`,
      title: `📜 ${rDef.title} Divanı — Gezgin Alim`,
      speakerName: 'Müneccim & Alim İdris',
      speakerRole: 'Horasan Seyyahı',
      portrait: 'bilge',
      sceneKind: 'divan',
      text: `"${honor}, Şam ve Konya medreselerinden kadim bir Cengname — büyük komutanların gizli meydan taktiklerini içeren bir kitap getirdim. Divanına armağan etmek isterim!"`,
      choices: [
        {
          id: 'div_buy_book',
          label: 'Alimi Ağırlayıp Cengname’yi Al (-75 Akçe)',
          hint: '+1 📜 Cengname (Envanterde okuyup yeni savaş taktiği öğren!) & +14 Nam',
          tone: 'quest',
          disabled: state.akce < 75,
          action: 'event_effect',
          effect: {
            akce: -75,
            nam: 14,
            giveConsumableId: 'cengname',
            logText: 'Gezgin alimden kadim Cengname Risalesi aldın (Envanterden okuyabilirsin)!',
          },
        },
        {
          id: 'div_bless_alim',
          label: 'Yalnızca Hayır Duasını Al',
          hint: '+8 Nam, +6 Dirlik',
          tone: 'diplomatic',
          action: 'event_effect',
          effect: {
            nam: 8,
            moral: 6,
            logText: 'Horasanlı alimi hürmetle uğurladın (+8 Nam, +6 Dirlik).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_guild_${state.day}`,
      title: `📜 ${rDef.title} Divanı — Ahiler & Lonca`,
      speakerName: 'Ahi Evran Temsilcisi',
      speakerRole: 'Anadolu Esnaf Loncası',
      portrait: 'elci',
      sceneKind: 'divan',
      text: `"${honor}, çarşı yolları sayende güven buldu. Ahiler olarak demirci ocaklarına destek verelim mi, yoksa hazinene ticaret bağışı mı sunalım?"`,
      choices: [
        {
          id: 'div_guild_steel',
          label: 'Orduya Çelik & Silah Desteği İste',
          hint: '+7 Demir, +6 Kereste, +1 Bileme Taşı!',
          tone: 'quest',
          action: 'event_effect',
          effect: {
            demir: 7,
            kereste: 6,
            giveConsumableId: 'bileme',
            logText: 'Ahiler orduna +7 Demir, +6 Kereste ve 1 Bileme Taşı yolladı!',
          },
        },
        {
          id: 'div_guild_gold',
          label: 'Hazineye Lonca Bağışı Kabul Et',
          hint: '+110 Akçe, +12 Nam',
          tone: 'diplomatic',
          action: 'event_effect',
          effect: {
            akce: 110,
            nam: 12,
            logText: 'Anadolu esnaf loncası hazinene +110 Akçe bağışladı (+12 Nam)!',
          },
        },
      ],
    }),
    () => ({
      id: `divan_tekfur_${state.day}`,
      title: `📜 ${rDef.title} Divanı — Tekfur Elçisi`,
      speakerName: 'Bizans Elçisi',
      speakerRole: 'Sınır Tekfurluğu',
      portrait: 'komutan',
      sceneKind: 'divan',
      text: `"${honor}, efendim Tekfur senin yükselişinden endişeli. Sınırda barış için sana altın sandığı gönderdi — karşılığında obalara yardımı kesmeni ister."`,
      choices: [
        {
          id: 'div_reject_tekfur',
          label: 'Elçiyi Kov! Sınır Türkmenindir!',
          hint: '+28 Nam, +10 Dirlik, Yaylacı +15 İlişki!',
          tone: 'bold',
          action: 'event_effect',
          effect: {
            nam: 28,
            moral: 10,
            relationTribeId: 'yaylaci',
            relationDelta: 15,
            logText: 'Tekfur elçisini sertçe geri çevirdin! Türkmen obaları seni alkışladı (+28 Nam)!',
          },
        },
        {
          id: 'div_take_gold',
          label: 'Altınları Al, Vakit Kazan',
          hint: '+145 Akçe ama -10 Nam, Yaylacı -12 İlişki',
          tone: 'neutral',
          action: 'event_effect',
          effect: {
            akce: 145,
            nam: -10,
            relationTribeId: 'yaylaci',
            relationDelta: -12,
            logText: 'Tekfurun barış altını hazineye girdi (+145 Akçe, -10 Nam).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_refugee_${state.day}`,
      title: `📜 ${rDef.title} Divanı — Göçebe Oymak`,
      speakerName: 'Oymak Aksakalı',
      speakerRole: 'Doğudan Gelen Türkmenler',
      portrait: 'elci',
      sceneKind: 'divan',
      text: `"${honor}, Moğol akınından kaçan yirmi çadırlık oymağımız sancağına sığındı. Bize yurt ve azık verirsen gençlerimiz kılıç kuşanıp emrine girer!"`,
      choices: [
        {
          id: 'div_welcome_tribe',
          label: 'Yurt Ver & Sancağına Kat (-50 Akçe, -6 Azık)',
          hint: '+1 Asker, +24 Nam, +10 Dirlik, +6 Kereste!',
          tone: 'quest',
          disabled: state.akce < 50 || state.azik < 6,
          action: 'event_effect',
          effect: {
            akce: -50,
            azik: -6,
            kereste: 6,
            nam: 24,
            moral: 10,
            addRecruit: true,
            logText: 'Göçebe oymağa yurt verdin; gençleri bölüğüne katıldı (+24 Nam, +6 Kereste)!',
          },
        },
        {
          id: 'div_pass_tribe',
          label: 'Yol Erzağı Verip Güvenle Uğurla',
          hint: '+10 Nam',
          tone: 'neutral',
          action: 'event_effect',
          effect: {
            nam: 10,
            logText: 'Göçebe oymağı hayır duasıyla uğurladın (+10 Nam).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_germiyan_${state.day}`,
      title: `📜 ${rDef.title} Divanı — Germiyanoğulları Elçisi`,
      speakerName: 'Germiyan Elçisi Alişir',
      speakerRole: 'Kütahya Beyliği Temsilcisi',
      portrait: 'komutan',
      sceneKind: 'divan',
      text: `"${honor}, Kütahya Ulu Beyi Yakup Bey selam eder. Sınırda adın büyür oldu; gel Germiyan sancağıyla ortak ticaret kurup yükünü paylaş, yoksa rekabet çetin olur!"`,
      choices: [
        {
          id: 'div_germiyan_trade',
          label: 'Eşit Beyler Olarak Ticaret Anlaşması Yap (-40 Akçe)',
          hint: '+95 Akçe kervan payı (+55 net), Germiyan +20 İlişki, +14 Nam',
          tone: 'diplomatic',
          disabled: state.akce < 40,
          action: 'event_effect',
          effect: {
            akce: 55,
            nam: 14,
            factionId: 'germiyan',
            factionRelationDelta: 20,
            logText: 'Germiyanoğulları elçisiyle eşit şartlarda ticaret anlaştın (+55 Akçe, Germiyan +20 İlişki)!',
          },
        },
        {
          id: 'div_germiyan_proud',
          label: 'Bağımsız Uç Sancağımızı Bildir',
          hint: '+22 Nam, +8 Dirlik, Germiyan -10 İlişki',
          tone: 'bold',
          action: 'event_effect',
          effect: {
            nam: 22,
            moral: 8,
            factionId: 'germiyan',
            factionRelationDelta: -10,
            logText: 'Germiyan elçisine bağımsız sancağını bildirdin (+22 Nam, +8 Dirlik)!',
          },
        },
      ],
    }),
  ];

  return petitions[Math.floor(Math.random() * petitions.length)]();
}

/**
 * Surprise Story Turning Points — Spark wonder, intrigue & curiosity about what lies ahead!
 */
export function rollTurningPointEvent(state: GameState): { milestoneId: string; event: DialogueEvent } | null {
  const seen = state.triggeredMilestones || [];
  const rankIdx = getRankIndex(state.rank);
  const conqueredCount = state.nodes.filter((n) => n.controlledBy === 'player' && n.id !== 'player_oba').length;

  // 1. Şeyh Edebali's Prophetic Plane Tree Dream (Early Wonder — Day 4+ or 2+ battles)
  if (!seen.includes('tp_edebali_dream') && (state.day >= 4 || state.battlesWon >= 2)) {
    return {
      milestoneId: 'tp_edebali_dream',
      event: {
        id: 'tp_edebali_dream',
        title: '🌿 DÖNÜM NOKTASI — Şeyh Edebali’nin Çınar Rüyası',
        speakerName: 'Şeyh Edebali',
        speakerRole: 'Söğüt & Ahilik Manevi Önderi',
        portrait: 'bilge',
        sceneKind: 'divan',
        divanGuestTag: '🌿 ŞEYH EDEBALİ HUZURUNDA • BÜYÜK İŞARET',
        text:
          `"Dinle evlat ${state.playerName}... Bu gece bir rüya gördüm: senin obanın küllenmiş ocağından bir ulu Çınar filizlendi; dalları üç denize, gölgesi bütün Anadolu’ya uzandı!\n\n` +
          `Önünde uzun, çetin ama kutlu bir yol var. Bizans surları da, Moğol fırtınası da, rakip beylikler de seni sınayacak. Gönlünü hangisine bağlarsın: halkın duasına mı, yoksa zanaat ve kılıcın gücüne mi?"`,
        choices: [
          {
            id: 'tp_edebali_spirit',
            label: '«İnsanı Yaşat ki Devlet Yaşasın!» (Manevi Yol)',
            hint: '+22 Nam, +15 Dirlik, Ahiler +20 İlişki, +1 Şifa Merhemi',
            tone: 'quest',
            action: 'event_effect',
            effect: {
              nam: 22,
              moral: 15,
              factionId: 'ahiler',
              factionRelationDelta: 20,
              giveConsumableId: 'merhem',
              logText: 'Şeyh Edebali’nin Çınar duasını aldın (+22 Nam, +15 Dirlik, Ahiler +20 İlişki)!',
            },
          },
          {
            id: 'tp_edebali_craft',
            label: 'Ahilerle Ocağımızı Çelikle Büyütelim',
            hint: '+65 Akçe, +5 Demir, +5 Kereste, +14 Nam',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              akce: 65,
              demir: 5,
              kereste: 5,
              nam: 14,
              factionId: 'ahiler',
              factionRelationDelta: 12,
              logText: 'Şeyh Edebali ve Ahiler obana destek yolladı (+65 Akçe, +5 Demir, +5 Kereste)!',
            },
          },
        ],
      },
    };
  }

  // 2. Intercepted Byzantine Secret Letter (Mid-Early Intrigue — Bölük Komutanı+ or İç Bozkır)
  if (!seen.includes('tp_secret_seal') && (rankIdx >= 1 || state.activeRegionId === 'ic_bozkir')) {
    return {
      milestoneId: 'tp_secret_seal',
      event: {
        id: 'tp_secret_seal',
        title: '🕯️ SÜRPRİZ KEŞİF — Konstantiniyye’den Mühürlü Sır',
        speakerName: 'Gece Gözcüsü',
        speakerRole: 'Sınır İstihbaratı',
        portrait: 'elci',
        sceneKind: 'turning_point',
        eventVisual: 'mystery',
        text:
          `"Beyim! Sınırda yakaladığımız Bizans ulağının heybesinden imparatorluk mühürlü bir ferman çıktı. İznik Tekfuru Aleksios ile Demirkapı Tekfuru Leon gizlice birbirine düşmüş — kuzey kalelerinin zayıf geçitleri ve eski bir savaş risalesinin yeri yazıyor!\n\n` +
          `Bu sır Anadolu’nun kaderini değiştirebilir. Ne emredersin?"`,
        choices: [
          {
            id: 'tp_seal_cengname',
            label: 'Sırrı İncele & Gizli Taktiği Çöz',
            hint: '+1 📜 Cengname (Yeni Savaş Taktiği!) +18 Nam, Bizans -10',
            tone: 'quest',
            action: 'event_effect',
            effect: {
              nam: 18,
              giveConsumableId: 'cengname',
              factionId: 'bizans',
              factionRelationDelta: -10,
              logText: 'Bizans fermanındaki gizli savaş taktiğini çözdün (+1 Cengname, +18 Nam)!',
            },
          },
          {
            id: 'tp_seal_share',
            label: 'Fermanı Türkmen Obalarına Gönder (Birlik Çağrısı)',
            hint: 'Tüm Türkmen Obalarıyla +16 İlişki, +20 Nam!',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              nam: 20,
              moral: 8,
              allTribesRelationDelta: 16,
              logText: 'Bizans’ın gizli fermanını obalarla paylaştın; tüm Türkmen obaları (+16 İlişki) sana yaklaştı!',
            },
          },
        ],
      },
    };
  }

  // 3. Grand Beyliks Summit: Germiyan & Karaman Envoys (Mid-Game Political Turning Point)
  if (!seen.includes('tp_beylik_kurultay') && (rankIdx >= 2 || state.battlesWon >= 6)) {
    return {
      milestoneId: 'tp_beylik_kurultay',
      event: {
        id: 'tp_beylik_kurultay',
        title: '🦅 BÜYÜK KURULTAY — Germiyan & Karaman Elçileri',
        speakerName: 'Karaman & Germiyan Heyeti',
        speakerRole: 'Anadolu Beylikleri Zirvesi',
        portrait: 'komutan',
        sceneKind: 'divan',
        divanGuestTag: '🦅 ANADOLU BEYLİKLERİ KURULTAYI',
        text:
          `"${getRankDef(state.rank).honorific}, adın Kütahya’dan Konya’ya kadar yayıldı! Germiyanoğulları seni kendi himayesinde güçlü bir sancak olarak görmek ister; Karamanoğulları ise Moğol’a karşı bağımsız bir Türkmen cephesi kurmaya çağırır.\n\n` +
          `Anadolu’nun büyük satrancında hangi tarafta duracaksın?"`,
        choices: [
          {
            id: 'tp_kurultay_karaman',
            label: 'Karamanoğulları ile Bağımsız Cepheyi Destekle',
            hint: 'Karaman +25, Tüm Obalar +10 İlişki, +28 Nam, +1 Altın Savaş Borusu',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              nam: 28,
              moral: 10,
              factionId: 'karaman',
              factionRelationDelta: 25,
              allTribesRelationDelta: 10,
              giveConsumableId: 'boru',
              logText: 'Kurultayda bağımsız Türkmen cephesini seçtin! Karaman (+25) ve tüm obalar (+10) seni selamladı!',
            },
          },
          {
            id: 'tp_kurultay_germiyan',
            label: 'Germiyan ile Ticaret & Silah Anlaşması Yap',
            hint: '+140 Akçe, +8 Demir, Germiyan +25 İlişki',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              akce: 140,
              demir: 8,
              factionId: 'germiyan',
              factionRelationDelta: 25,
              logText: 'Germiyanoğulları ile büyük silah & ticaret paktı kurdun (+140 Akçe, +8 Demir)!',
            },
          },
        ],
      },
    };
  }

  // 4. Ilkhanate Golden Paiza Ultimatum (Late-Game Tension before Final Showdown)
  if (!seen.includes('tp_ilhanli_paiza') && (state.activeRegionId === 'kuzey_sinir' || conqueredCount >= 3)) {
    return {
      milestoneId: 'tp_ilhanli_paiza',
      event: {
        id: 'tp_ilhanli_paiza',
        title: '🐺 DOĞU’NUN FIRTINASI — İlhanlı Altın Paizası',
        speakerName: 'Noyan Elçisi Timurtaş',
        speakerRole: 'İlhanlı Moğol Valiliği',
        portrait: 'komutan',
        sceneKind: 'turning_point',
        eventVisual: 'envoy',
        text:
          `"Altın Paiza adına dinle! Kuzey sınırında kaleler düşürdüğünü, bayrak açtığını duyduk. Ya Baycu Noyan Vekiline itaat edip vergi verirsin, ya da Kızıl Bozkır Ordugâhı bütün Anadolu’yu yakarak üzerine yürür!"`,
        choices: [
          {
            id: 'tp_paiza_defy',
            label: '«Bozkırın Fırtınasına Boyun Eğmeyiz!» (Meydan Oku)',
            hint: '+36 Nam, +15 Dirlik, Tüm Obalar +15 İlişki, +1 Kılıç Bileme Taşı!',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              nam: 36,
              moral: 15,
              allTribesRelationDelta: 15,
              factionId: 'ilhanli',
              factionRelationDelta: -25,
              giveConsumableId: 'bileme',
              logText: 'İlhanlı elçisine meydan okudun! Tüm Anadolu obaları cesaretini konuştu (+36 Nam, +15 Dirlik)!',
            },
          },
          {
            id: 'tp_paiza_stall',
            label: 'Ustaca Vakit Kazan & Hediyelerle Oyalama (-60 Akçe)',
            hint: '+1 Altın Savaş Borusu, +1 Şifa Merhemi, +14 Nam',
            tone: 'diplomatic',
            disabled: state.akce < 60,
            action: 'event_effect',
            effect: {
              akce: -60,
              nam: 14,
              giveConsumableId: 'boru',
              logText: 'İlhanlı elçisini diplomasiyle oyalayıp orduna hazırlık zamanı kazandırdın!',
            },
          },
        ],
      },
    };
  }

  return null;
}

/**
 * Autonomous Living World Simulation — Independent Beyliks, Empires & Tribes act on their own every few days!
 */
export function simulateWorldDiplomacy(state: GameState): {
  worldFactions: Record<WorldFactionId, WorldFaction>;
  newsEntry: WorldNewsEntry;
  tribePatch?: { id: 'bozok' | 'kizilkaya' | 'yaylaci'; relDelta: number };
  playerMoralDelta?: number;
} {
  const baseFactions: Record<WorldFactionId, WorldFaction> = state.worldFactions
    ? JSON.parse(JSON.stringify(state.worldFactions))
    : JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS));

  const scenarios: (() => {
    news: Omit<WorldNewsEntry, 'id' | 'day'>;
    mutate: () => { tribePatch?: { id: 'bozok' | 'kizilkaya' | 'yaylaci'; relDelta: number }; playerMoralDelta?: number };
  })[] = [
    () => ({
      news: {
        icon: '⚔️',
        headline: 'Bizans İznik Tekfurluğu ile Bozok Obası sınırda çarpıştı!',
        detail: 'Tekfur Mikhail’in öncüleri kuzey yaylalarına akın düzenledi; Kara Timur Bey karşılık verdi.',
        tone: 'war',
      },
      mutate: () => {
        baseFactions.bizans.strength = Math.max(55, baseFactions.bizans.strength - 2);
        baseFactions.bizans.activeStatus = 'Bozok Obası ile sınır çatışmasında';
        return { tribePatch: { id: 'bozok', relDelta: 3 } };
      },
    }),
    () => ({
      news: {
        icon: '🤝',
        headline: 'Germiyanoğulları ile Kızılkaya Obası demir ticareti imzaladı!',
        detail: 'Yakup Bey kervanlarını İç Bozkır’a yönlendirdi; Germiyan nüfuzu artıyor.',
        tone: 'pact',
      },
      mutate: () => {
        baseFactions.germiyan.strength = Math.min(98, baseFactions.germiyan.strength + 3);
        baseFactions.germiyan.activeStatus = 'Kızılkaya ile ticaret anlaşması yürüyor';
        return {};
      },
    }),
    () => ({
      news: {
        icon: '🔥',
        headline: 'Karamanoğulları, Konya yolunda İlhanlı devriyesini püskürttü!',
        detail: 'Şemseddin Mehmet Bey’in atlıları Moğol tahsildarlarını dağıttı; Türkmen obalarında umut yükseldi.',
        tone: 'war',
      },
      mutate: () => {
        baseFactions.karaman.strength = Math.min(96, baseFactions.karaman.strength + 3);
        baseFactions.ilhanli.strength = Math.max(68, baseFactions.ilhanli.strength - 3);
        baseFactions.karaman.activeStatus = 'İlhanlı kollarına karşı zafer kazandı';
        return { playerMoralDelta: 3 };
      },
    }),
    () => ({
      news: {
        icon: '🕊️',
        headline: 'Şeyh Edebali ve Ahiler, Söğüt–Karahisar kervan yolunu güvenceye aldı!',
        detail: 'Esnaf loncaları dayanışma ilan etti; çarşılarda huzur ve bereket arttı.',
        tone: 'economy',
      },
      mutate: () => {
        baseFactions.ahiler.strength = Math.min(95, baseFactions.ahiler.strength + 2);
        baseFactions.ahiler.activeStatus = 'Kervan yollarında barış ve adalet gözetiyor';
        return { playerMoralDelta: 3 };
      },
    }),
    () => ({
      news: {
        icon: '🐺',
        headline: 'İlhanlı Valiliği, Anadolu Selçuklu Divanı’ndan ağır vergi talep etti!',
        detail: 'Vezir Emir Pervane güç durumda; uç beylerinin bağımsızlığı daha da belirginleşiyor.',
        tone: 'omen',
      },
      mutate: () => {
        baseFactions.selcuklu.strength = Math.max(35, baseFactions.selcuklu.strength - 3);
        baseFactions.ilhanli.strength = Math.min(98, baseFactions.ilhanli.strength + 2);
        baseFactions.selcuklu.activeStatus = 'İlhanlı baskısı altında zor günler geçiriyor';
        return {};
      },
    }),
    () => ({
      news: {
        icon: '🛡️',
        headline: 'Konstantiniyye’den İznik ve Demirkapı surlarına takviye birlikler ulaştı!',
        detail: 'Bizans Tekfurları kuzey kalelerini güçlendirdi; yalnız saldıran beyleri çetin bir savunma bekliyor.',
        tone: 'war',
      },
      mutate: () => {
        baseFactions.bizans.strength = Math.min(96, baseFactions.bizans.strength + 3);
        baseFactions.bizans.activeStatus = 'Konstantiniyye takviyeleriyle surları pekiştirdi';
        return {};
      },
    }),
    () => ({
      news: {
        icon: '⚖️',
        headline: 'Germiyanoğulları ile Karamanoğulları arasında sınır gerginliği tırmandı!',
        detail: 'İki büyük Türkmen beyliği nüfuz yarışına girdi; tarafsız obalar yeni bir birleştirici lider arıyor.',
        tone: 'omen',
      },
      mutate: () => {
        baseFactions.germiyan.stance = 'gergin';
        baseFactions.karaman.stance = 'gergin';
        baseFactions.germiyan.activeStatus = 'Karamanoğulları ile nüfuz mücadelesinde';
        return {};
      },
    }),
  ];

  const picked = scenarios[Math.floor(Math.random() * scenarios.length)]();
  const extra = picked.mutate();
  const newsEntry: WorldNewsEntry = {
    id: `wn_${state.day}_${Math.random().toString(36).slice(2, 6)}`,
    day: state.day,
    ...picked.news,
  };
  return {
    worldFactions: baseFactions,
    newsEntry,
    ...extra,
  };
}
