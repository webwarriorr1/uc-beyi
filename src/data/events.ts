import { CompanionId, DialogueChoice, DialogueEvent, GameState, MapNode, Quest, RoamingEntity } from '../types/game';
import { COMPANIONS, getRankDef, getRankIndex } from './worldData';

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
  for (const s of state.soldiers) {
    if (s.woundedDays > 0 && !s.isHero) continue;
    const hpRatio = Math.max(0.25, s.hp / s.maxHp);
    const atk = s.atk + smithAtk + (s.isHero ? eqAtk : 0);
    const def = s.def + smithDef + (s.isHero ? eqDef : 0);
    total += (atk * 1.3 + def * 0.85 + s.hp * 0.12) * hpRatio;
  }
  const moraleMult = getDirlikEffects(state.moral).combatMult;
  const rankMult = 1 + getRankDef(state.rank).powerBonusPct / 100;
  const charterMult = state.beylikCharter === 'akin' ? 1.15 : 1.0;
  return Math.round(total * moraleMult * rankMult * charterMult);
}

export function buildPreBattleParley(state: GameState, node: MapNode): DialogueEvent {
  const leader = node.enemyLeaderName || 'Düşman Komutanı';
  const toll = Math.max(25, Math.round((node.enemyPower || 45) * 0.65));
  const playerPower = computeQuickSquadPower(state);
  const canIntimidate = state.nam >= (node.enemyPower || 45) * 1.15 && !node.isBoss;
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

  if (canIntimidate) {
    choices.push({
      id: 'intimidate',
      label: 'Namınla Gözdağı Ver',
      hint: 'Yüksek namınla düşmanı savaşmadan dağıt',
      tone: 'diplomatic',
      action: 'intimidate',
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
): Partial<Pick<Quest, 'title' | 'description' | 'shortObjective' | 'kind' | 'targetCount' | 'startValue' | 'rewardAkce' | 'rewardNam'>> {
  const rankDef = getRankDef(state.rank);
  const otagBonus =
    state.buildings.otag === 1 ? 2 : state.buildings.otag === 2 ? 4 : state.buildings.otag >= 3 ? 7 : 0;
  const squadCap = rankDef.baseCap + otagBonus;
  const totalBuildings = Object.values(state.buildings).reduce((a, b) => a + b, 0);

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
      rewardNam: 28,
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
        rewardNam: 30,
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
        rewardNam: 34,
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
      rewardNam: 38,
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
            hint: canAfford ? `Kalıcı bonus: ${def.perkTitle}` : `Yeterli akçe yok (${state.akce}/${def.recruitCost} Akçe)`,
            tone: 'quest',
            disabled: !canAfford,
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
    const bilgeQuest = state.quests.find(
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
        hint: `Ödül: +${shownAkce} Akçe, +${shownNam} Nam`,
        tone: 'quest',
        action: 'accept_quest',
        questId: bilgeQuest.id,
        dynamicQuestPatch: Object.keys(dynPatch).length > 0 ? dynPatch : undefined,
      });
    }

    bilgeChoices.push(
      {
        id: 'bilge_heal',
        label: 'Birlik İçin Şifa ve Dirlik İste',
        hint: 'Yaralılar şifa bulur, +8 Moral',
        tone: 'diplomatic',
        action: 'event_effect',
        effect: {
          healAll: true,
          moral: 8,
          logText: 'Aksakallı Dede’nin duası ve merhemi birliğe dirlik verdi (+8 Moral).',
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
  const npcQuest = state.quests.find(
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
        hint: `Ödül: +${npcQuest.rewardAkce} Akçe, +${npcQuest.rewardNam} Nam${npcQuest.rewardItemId ? ' + Özel Ekipman' : ''}`,
        tone: 'quest',
        action: 'accept_quest',
        questId: npcQuest.id,
      });
    } else if (npcQuest.completed && !npcQuest.claimed) {
      text = `"Sözünü tuttun ${state.playerName}! ${npcQuest.title} görevini alnının akıyla tamamladın. İşte hakkın olan ödül!"`;
      choices.push({
        id: 'claim_npc_q',
        label: `Ödülü Al (+${npcQuest.rewardAkce} Akçe, +${npcQuest.rewardNam} Nam)`,
        tone: 'quest',
        action: 'claim_quest',
        questId: npcQuest.id,
      });
    } else {
      text = `"Verdiğim görevi unutmadın değil mi? ${npcQuest.shortObjective}. Başardığında bana dön, ödülün hazır!"`;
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
 * Intercepting a live Roaming Warband on the regional map -> launches the FULL 40–60s Battle Arena!
 */
export function buildRoamingWarbandParley(state: GameState, entity: RoamingEntity): DialogueEvent {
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
  // Deterministic per-warband courage hash: ~45% of weaker warbands are proud/defiant and REFUSE to kneel!
  let idHash = 0;
  for (let i = 0; i < entity.id.length; i++) {
    idHash = (idHash * 31 + entity.id.charCodeAt(i)) % 1000;
  }
  const isWeaker = (playerPower >= warbandPower * 1.45 || (rIdx >= 3 && warbandPower <= 75)) && !entity.isElite;
  const isDefiant = isWeaker && idHash % 100 < 45;
  const canSurrender = isWeaker && !isDefiant;
  const surrenderAkce = Math.round(28 + warbandPower * 0.48);
  const surrenderNam = Math.round(8 + warbandPower * 0.12);

  const roamText = canSurrender
    ? `"Aman ${rDef.honorific}! ${rDef.title} ${state.playerName} olduğunu bilmiyorduk! ${entity.name} olarak karşında duracak halimiz yok; canımızı bağışla, ganimetimizi bırakıp dağılalım!"`
    : isDefiant
      ? `"Ünün büyük olabilir ${rDef.title} ${state.playerName}, ama ${entity.name} kimseye diz çöküp baş eğmez! Sayımız az olsa da ölürüz de kılıcımızı bırakmayız — gel bakalım!"`
      : rIdx === 0
        ? `"Haha, atı bile olmayan yaya bir acemi! ${entity.name} topraklarında ne arıyorsun? Kılıcın varsa meydana çık!"`
        : entity.isElite
          ? `"Demek namı yürüyen ${rDef.title} ${state.playerName} sensin! ${entity.name} senin gibi beyleri çok gördü — çeliğini konuştur!"`
          : rIdx >= 4
            ? `"Durun! Gelen ${rDef.title} ${state.playerName}! ${entity.name} olarak geri adım atmayız ama bu iş kanlı olacak!"`
            : `"Dur bakalım ${rDef.honorific}! ${entity.name} topraklarında izinsiz dolaşıyorsun. Kılıçların keskinse meydana çık, yoksa toz ol!"`;

  const choices: DialogueChoice[] = [];
  if (canSurrender) {
    choices.push({
      id: 'surrender_roaming',
      label: `👑 Sancağınla Sindir & Teslim Al (+${surrenderAkce} Akçe, +${surrenderNam} Nam)`,
      hint: 'Kan dökmeden haracını al ve birliği haritadan dağıt!',
      tone: 'quest',
      action: 'event_effect',
      effect: {
        akce: surrenderAkce,
        nam: surrenderNam,
        moral: 4,
        removeRoamingId: entity.id,
        logText: `${entity.name} şanından ürküp silah bıraktı (+${surrenderAkce} Akçe, +${surrenderNam} Nam)!`,
      },
    });
  }

  choices.push(
    {
      id: 'fight_roaming',
      label: entity.isElite
        ? '⚔️ Elit Meydan Muharebesine Gir! (Yüksek Ganimet)'
        : '⚔️ Meydan Muharebesine Gir! (Canlı Savaş)',
      hint: `Senin Gücün: ${playerPower} vs Düşman: ${warbandPower} • ${verdict}`,
      tone: 'bold',
      action: 'start_skirmish',
      skirmish: {
        id: `sk_${entity.id}`,
        name: entity.name,
        leaderName: entity.isElite ? 'Alay Komutanı' : 'Çete Başı',
        terrain: regionTerrain,
        enemyPower: warbandPower,
        enemyCount: Math.max(5, Math.min(16, Math.round(warbandPower / 11))),
        rewardAkce: Math.round((entity.isElite ? 75 : 45) + warbandPower * 0.78),
        rewardNam: Math.round((entity.isElite ? 22 : 14) + warbandPower * 0.22),
        roamingId: entity.id,
      },
    },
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
      label: 'Atları Sür & Uzaklaş',
      action: 'close',
    }
  );

  return {
    id: `roam_war_${entity.id}`,
    title: entity.isElite ? `🦅 ${entity.name} — Seçkin Ordu` : `${entity.name} — Yol Kesme`,
    speakerName: entity.isElite ? 'Düşman Alay Komutanı' : 'Çete Başı',
    speakerRole: entity.isElite ? 'Üst Kademe Sınır Ordusu' : 'Gezen Düşman Birliği',
    portrait: 'komutan',
    text: roamText,
    choices,
  };
}

export function rollRoadEvent(state: GameState, guaranteed = false): DialogueEvent | null {
  if (!guaranteed && Math.random() > 0.42) return null;

  const playerPower = computeQuickSquadPower(state);
  const ambushPower = Math.max(32, Math.round(playerPower * (0.78 + Math.random() * 0.24)));
  const regionTerrain =
    state.activeRegionId === 'ic_bozkir'
      ? 'bozkir'
      : state.activeRegionId === 'kuzey_sinir'
        ? 'dag'
        : 'orman';

  const pool: (() => DialogueEvent)[] = [
    // 1. Real Mid-Road Bandit / Tekfur Ambush -> Full 2D Tactical Battle!
    () => ({
      id: `evt_ambush_${Date.now()}`,
      title: '1300’ler Anadolu Yolu — Pusu!',
      speakerName: 'Tekfur Öncüsü',
      speakerRole: 'Yol Kesen Müfreze',
      portrait: 'komutan',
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
            enemyCount: Math.max(5, Math.min(12, Math.round(ambushPower / 10))),
            rewardAkce: Math.round(52 + ambushPower * 0.65),
            rewardNam: Math.round(16 + ambushPower * 0.2),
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
    // 2. Stranded Silk Road Caravan
    () => ({
      id: `evt_caravan_${Date.now()}`,
      title: 'Çamura Saplanan İpek Kervanı',
      speakerName: 'Kervanbaşı Hacı Yunus',
      speakerRole: 'Anadolu Tüccarı',
      portrait: 'elci',
      text: '"Beyim! Kağnı dingili kırıldı, uzaktan çapulcu sesleri geliyor. Bize yardım edersen hem kesemi açarım hem şifa merhemi veririm!"',
      choices: [
        {
          id: 'help_caravan',
          label: 'Kervanı Kurtar (-2 Kereste)',
          hint: '+65 Akçe, +1 Şifa Merhemi, +14 Nam',
          tone: 'diplomatic',
          disabled: state.kereste < 2,
          action: 'event_effect',
          effect: {
            kereste: -2,
            akce: 65,
            nam: 14,
            moral: 6,
            giveConsumableId: 'merhem',
            logText: 'Kervanı kurtardın! Tüccar 65 Akçe ve 1 Şifa Merhemi hediye etti.',
          },
        },
        {
          id: 'escort_caravan_food',
          label: 'Askerlerinle Kağnıyı Çek (-2 Azık)',
          hint: '+50 Akçe, +10 Nam, +5 Dirlik',
          tone: 'bold',
          disabled: state.azik < 2,
          action: 'event_effect',
          effect: {
            azik: -2,
            akce: 50,
            nam: 10,
            moral: 5,
            logText: 'Askerlerin kağnıyı çamurdan çıkardı (+50 Akçe, +10 Nam).',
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
    // 3. Wounded Seljuk Veteran on the Road
    () => ({
      id: `evt_wounded_alp_${Date.now()}`,
      title: 'Yol Kenarında Yaralı Selçuklu Alpi',
      speakerName: 'Yaralı Alp Sungur',
      speakerRole: 'Dağılmış Sınır Müfrezesi',
      portrait: 'hero',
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
          hint: '+12 Nam, +6 Dirlik',
          tone: 'diplomatic',
          disabled: state.akce < 15,
          action: 'event_effect',
          effect: {
            akce: -15,
            nam: 12,
            moral: 6,
            logText: 'Yaralı yiğide harçlık verip güvenli obaya gönderdin (+12 Nam).',
          },
        },
      ],
    }),
    // 4. Abandoned Battle Wreckage / Scavenge
    () => ({
      id: `evt_wreck_${Date.now()}`,
      title: 'Terk Edilmiş Çarpışma Meydanı',
      speakerName: 'Turgut',
      speakerRole: 'Sadık Yoldaşın',
      portrait: 'hero',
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
          hint: '+14 Nam, +10 Dirlik, +2 Demir',
          tone: 'diplomatic',
          action: 'event_effect',
          effect: {
            demir: 2,
            nam: 14,
            moral: 10,
            logText: 'Şehitleri hürmetle defnettin; birliğin morali yükseldi (+14 Nam, +10 Dirlik).',
          },
        },
      ],
    }),
    // 5. Wandering Anatolian Dervish & Ozan
    () => ({
      id: `evt_dervish_${Date.now()}`,
      title: 'Gezgin Anadolu Dervişi & Ozan',
      speakerName: 'Derviş Yunus',
      speakerRole: 'Horasan Ereni',
      portrait: 'bilge',
      text: '"Selam olsun Uç Beyine! Uzun yolda yorulmuşsunuz. Soframıza buyurun; hem kopuz çalıp gönlünüzü açalım hem yaralarınızı saralım."',
      choices: [
        {
          id: 'dervish_feast',
          label: 'Sofra Kur & Hayır Duası Al (-15 Akçe)',
          hint: 'Tüm birlik tam iyileşir + 1 Kımız & Bal + 12 Nam!',
          tone: 'diplomatic',
          disabled: state.akce < 15,
          action: 'event_effect',
          effect: {
            akce: -15,
            healAll: true,
            nam: 12,
            moral: 10,
            giveConsumableId: 'kimiz',
            logText: 'Dervişin duası ve kopuzu birliğe şifa oldu (+1 Kımız & Bal, Tam İyileşme)!',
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
    // 6. Mountain Pass Storm / River Flood
    () => ({
      id: `evt_storm_${Date.now()}`,
      title: state.season === 'kis' ? 'Sert Bozkır Tipisi Bastırdı!' : 'Taşkın Nehir & Dağ Fırtınası',
      speakerName: 'Turgut',
      speakerRole: 'Sadık Yoldaşın',
      portrait: 'hero',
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
  ];

  return pool[Math.floor(Math.random() * pool.length)]();
}

/**
 * Royal Beylik / Saltanat Divanı Council Petitions (unlocks at Oba Beyi & scales up to Anadolu Sultanı!)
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
  ];

  return petitions[Math.floor(Math.random() * petitions.length)]();
}
