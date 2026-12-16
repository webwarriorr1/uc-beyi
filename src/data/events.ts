import { DialogueChoice, DialogueEvent, GameState, MapNode } from '../types/game';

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
  const moraleMult = 0.82 + (state.moral / 100) * 0.32;
  return Math.round(total * moraleMult);
}

export function buildPreBattleParley(state: GameState, node: MapNode): DialogueEvent {
  const leader = node.enemyLeaderName || 'Düşman Komutanı';
  const toll = Math.max(25, Math.round((node.enemyPower || 45) * 0.65));
  const playerPower = computeQuickSquadPower(state);
  const canIntimidate = state.nam >= (node.enemyPower || 45) * 1.15 && !node.isBoss;
  const hero = state.soldiers.find((s) => s.isHero);
  const heroAtk = (hero?.atk || 13) + (state.equipped.weapon?.atkBonus || 0) + state.buildings.demirci * 3;
  const canDuel = !node.isBoss && hero && hero.woundedDays === 0;

  let intro = '';
  if (node.type === 'bandit') {
    intro = `"Dur bakalım genç! ${node.name} bizim toprağımız. Ya ${toll} akçe yol haracı bırakırsın, ya da kılıçlar konuşur!"`;
  } else if (node.type === 'fortress') {
    intro = `"Surlarımın dibine kadar gelme cüreti ha? ${node.enemyTitle} bölüğünü toz eder. Geri dön ya da çelik tadına bak!"`;
  } else if (node.type === 'mongol') {
    intro = `"Bozkırın fırtınası önünde kim durabilmiş? Sancağını indirip itaat et, yoksa bütün sınır boyu yanar!"`;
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
        tone: 'bold',
        action: 'claim_quest',
        questId: bilgeQuest.id,
      });
    } else if (bilgeQuest && !bilgeQuest.accepted) {
      bilgeText = bilgeQuest.description;
      bilgeChoices.push({
        id: 'bilge_accept',
        label: `Görevi Kabul Et: ${bilgeQuest.title}`,
        hint: `Ödül: +${bilgeQuest.rewardAkce} Akçe, +${bilgeQuest.rewardNam} Nam`,
        tone: 'bold',
        action: 'accept_quest',
        questId: bilgeQuest.id,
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
  const portrait = node.type === 'tribe' && node.tribeId !== 'yaylaci' ? 'komutan' : 'elci';

  const choices: DialogueChoice[] = [];
  let text = `"Hoş geldin ${state.playerName}! ${node.name} kapıları yiğitlere her zaman açıktır. Ticaret yapabilir, hanımızdan gönüllü toplayabilirsin."`;

  if (deliveryHere && deliveryHere.completed) {
    text = `"Demek Subaşı Hasan Bey’in mühürlü fermanını sağ salim getirdin! Aferin genç bey, sözümüz sözdür — ödülün hazır."`;
    choices.push({
      id: 'claim_delivery',
      label: `Fermanı Teslim Et (+${deliveryHere.rewardAkce} Akçe, +${deliveryHere.rewardNam} Nam)`,
      tone: 'bold',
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
        tone: 'bold',
        action: 'accept_quest',
        questId: npcQuest.id,
      });
    } else if (npcQuest.completed && !npcQuest.claimed) {
      text = `"Sözünü tuttun ${state.playerName}! ${npcQuest.title} görevini alnının akıyla tamamladın. İşte hakkın olan ödül!"`;
      choices.push({
        id: 'claim_npc_q',
        label: `Ödülü Al (+${npcQuest.rewardAkce} Akçe, +${npcQuest.rewardNam} Nam)`,
        tone: 'bold',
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

export function rollRoadEvent(state: GameState): DialogueEvent | null {
  if (Math.random() > 0.28) return null;

  const pool: (() => DialogueEvent)[] = [
    () => ({
      id: `evt_caravan_${state.day}`,
      title: 'Yolda Mahsur Kalan Kervan',
      speakerName: 'Kervanbaşı Hacı Yunus',
      speakerRole: 'Anadolu Tüccarı',
      portrait: 'elci',
      text: '"Beyim! Tekerimiz kırıldı, kurtlar etrafımızı sardı. Bize yardım edersen kesemi açarım!"',
      choices: [
        {
          id: 'help_caravan',
          label: 'Kervanı Kurtar (-3 Azık)',
          hint: '+60 Akçe, +14 Nam, +6 Moral',
          tone: 'diplomatic',
          disabled: state.azik < 3,
          action: 'event_effect',
          effect: {
            azik: -3,
            akce: 60,
            nam: 14,
            moral: 6,
            logText: 'Kervanı kurtardın! Tüccar 60 Akçe kese bıraktı.',
          },
        },
        {
          id: 'raid_caravan',
          label: 'Yağmala!',
          hint: '+90 Akçe, +10 Azık ama -15 Nam, -10 Moral',
          tone: 'danger',
          action: 'event_effect',
          effect: {
            akce: 90,
            azik: 10,
            nam: -15,
            moral: -10,
            logText: 'Kervanı yağmaladın; kesen doldu ama namın lekelendi.',
          },
        },
        {
          id: 'ignore_caravan',
          label: 'Yoluna Devam Et',
          action: 'close',
        },
      ],
    }),
    () => ({
      id: `evt_volunteer_${state.day}`,
      title: 'Genç Bir Sınır Gönüllüsü',
      speakerName: 'Genç Yiğit',
      speakerRole: 'Gönüllü Er',
      portrait: 'hero',
      text: '"Beyim! Elim kılıç tutar, beni de bölüğüne al. Ekmeğimi bileğimin hakkıyla kazanayım!"',
      choices: [
        {
          id: 'accept_vol',
          label: 'Sancağıma Katıl! (Ücretsiz Acemi)',
          hint: 'Kapasiten varsa ücretsiz 1 Yaya Acemi katılır',
          tone: 'bold',
          action: 'event_effect',
          effect: {
            addRecruit: true,
            moral: 6,
            logText: 'Genç gönüllü bölüğüne katıldı!',
          },
        },
        {
          id: 'give_coin',
          label: 'Harçlık Ver (-15 Akçe)',
          hint: '+10 Nam, +5 Moral',
          tone: 'diplomatic',
          disabled: state.akce < 15,
          action: 'event_effect',
          effect: {
            akce: -15,
            nam: 10,
            moral: 5,
            logText: 'Gence harçlık verip obaya yönlendirdin (+10 Nam).',
          },
        },
      ],
    }),
    () => ({
      id: `evt_storm_${state.day}`,
      title: state.season === 'kis' ? 'Sert Tipi Bastırdı!' : 'Ani Dağ Fırtınası',
      speakerName: 'Turgut',
      speakerRole: 'Sadık Yoldaşın',
      portrait: 'hero',
      text: '"Beyim, göz gözü görmüyor! Kuytuda ateş yakıp bekleyelim mi, yoksa yürümeye devam mı?"',
      choices: [
        {
          id: 'camp_storm',
          label: 'Kuytuda Ateş Yak (-4 Azık)',
          hint: 'Birlik güvende kalır (+5 Moral)',
          tone: 'diplomatic',
          disabled: state.azik < 4,
          action: 'event_effect',
          effect: {
            azik: -4,
            moral: 5,
            logText: 'Fırtınayı sıcak ateş başında sağ salim atlattınız.',
          },
        },
        {
          id: 'push_storm',
          label: 'Durmak Yok, Yürü!',
          hint: 'Kaynak harcanmaz ama birlik yorulur (-9 Moral)',
          tone: 'danger',
          action: 'event_effect',
          effect: {
            moral: -9,
            damageSquad: 10,
            logText: 'Fırtınaya karşı yürüdünüz; birlik yoruldu.',
          },
        },
      ],
    }),
  ];

  return pool[Math.floor(Math.random() * pool.length)]();
}
