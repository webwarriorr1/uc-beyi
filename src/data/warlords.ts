import { GameState, PortraitKey, RegionId, WorldFactionId } from '../types/game';

export interface EnemyWarlordDef {
  id: string;
  nodeId: string;
  regionId: RegionId;
  factionId: WorldFactionId;
  name: string;
  epithet: string;
  threatLabel: string;
  threatTier: 1 | 2 | 3 | 4;
  portrait: PortraitKey;
  accentColor: string;
  specialty: string;
  bio: string;
  taunt: string;
  defeatEpitaph: string;
  rumors: Array<{ headline: string; detail: string }>;
}

export const ENEMY_WARLORDS: EnemyWarlordDef[] = [
  {
    id: 'warlord_kor_ishak',
    nodeId: 'kizildere_haydut',
    regionId: 'bati_uc',
    factionId: 'haramiler',
    name: 'Kör İshak',
    epithet: 'Kızıl Dere’nin Tek Gözlü Kurdu',
    threatLabel: 'Tehlike I',
    threatTier: 1,
    portrait: 'komutan',
    accentColor: '#b91c1c',
    specialty: 'Orman Pususu & Hızlı Baskın',
    bio: 'Eski bir sınır akıncısıyken ganimet uğruna kendi obasına sırt çevirdi. Söğüt yolundaki kervanları haraca bağlayıp Sungur Ocağı’nın dirilmesini engellemeye çalışıyor.',
    taunt: '«Sungur Bey’in yetimi ayağıma kadar gelmiş! Dere yatağında kılıcını gömelim de Söğüt yolu bütünüyle bize kalsın!»',
    defeatEpitaph: 'Kızıl Dere’de kara sancağı indirildi; Söğüt ve Batı Uç kervanları yeniden nefes aldı.',
    rumors: [
      {
        headline: 'Kör İshak Söğüt yolunda yeni haraç kesti',
        detail: 'Kızıl Dere çapulcuları şafak vakti iki tuz kervanının önünü kesti; tüccarlar Kör İshak’ın izini sürecek bir bey bekliyor.',
      },
      {
        headline: 'Kör İshak’ın gözcüleri obanı uzaktan kolluyor',
        detail: 'Çamlıbel sırtlarında tek gözlü harami başbuğunun adamları görüldü — Kör İshak sınır boyunda ününün yayılmasından rahatsız.',
      },
    ],
  },
  {
    id: 'warlord_kara_rustem',
    nodeId: 'sarpkaya_eskiya',
    regionId: 'ic_bozkir',
    factionId: 'haramiler',
    name: 'Kara Rüstem',
    epithet: 'Sarpkaya’nın Demir Pençesi',
    threatLabel: 'Tehlike II',
    threatTier: 2,
    portrait: 'komutan',
    accentColor: '#c2410c',
    specialty: 'Sarp Geçit Savunması & Ağır Balta Hücumu',
    bio: 'İç Bozkır’ın en acımasız harami başbuğu. On yıl önceki karanlık Sungur Ocağı baskınında düşmana geçitleri açan kılavuz olduğu konuşuluyor.',
    taunt: '«Babanın ocağını söndüren geceyi unuttun mu delikanlı? Sarpkaya’dan sağ çıkan alp henüz doğmadı!»',
    defeatEpitaph: 'Sarpkaya’nın demir pençesi kırıldı; on yıl önceki ihanetin ilk hesabı bozkırda kesildi.',
    rumors: [
      {
        headline: 'Kara Rüstem Karahisar kervanlarını tehdit ediyor',
        detail: 'Sarpkaya kayalıklarından inen ağır silahlı haramiler, haraç vermeyen han yollarını ateşe vermekle gözdağı verdi.',
      },
      {
        headline: 'Kara Rüstem başına ödül koyan beylere meydan okudu',
        detail: '«Gücü yeten Sarpkaya’ya çıksın!» diyen Kara Rüstem, çevredeki başıbozukları kendi kara tuğunun altında topluyor.',
      },
    ],
  },
  {
    id: 'warlord_vasili',
    nodeId: 'karadag_maden',
    regionId: 'ic_bozkir',
    factionId: 'katalan',
    name: 'Yüzbaşı Vasili',
    epithet: 'Karadağ’ın Demir Yüzbaşısı',
    threatLabel: 'Tehlike II',
    threatTier: 2,
    portrait: 'elci',
    accentColor: '#64748b',
    specialty: 'Zırhlı Mızrak Duvarı & Paralı Bölük Disiplini',
    bio: 'Altın karşılığı kılıç sallayan Katalan ve Bizans paralı bölüğünün soğukkanlı kumandanı. Karadağ’dan çıkardığı saf demiri doğrudan kuzey kalelerine akıtıyor.',
    taunt: '«Türkmen öfkesi çelik mızrak duvarına çarpınca dağılır. Bu madenin demiri ancak altın ödeyenindir!»',
    defeatEpitaph: 'Paralı mızrak bölüğü dağıldı; Karadağ’ın saf demiri artık Türkmen demircilerinin örsünde dövülüyor.',
    rumors: [
      {
        headline: 'Yüzbaşı Vasili Karadağ’dan kuzeye demir konvoyu yolladı',
        detail: 'Ağır zırhlı paralı muhafızlar eşliğinde taşınan demir külçeleri, Tekfur kalelerinin silahlanmasını hızlandırıyor.',
      },
      {
        headline: 'Katalan paralı bölüğü maden siperlerini tahkim etti',
        detail: 'Yüzbaşı Vasili’nin Karadağ çevresine yeni gözcü kuleleri ve okçu mevzileri kurdurduğu haber alındı.',
      },
    ],
  },
  {
    id: 'warlord_aleksios',
    nodeId: 'iznik_hisar',
    regionId: 'kuzey_sinir',
    factionId: 'bizans',
    name: 'Tekfur Aleksios',
    epithet: 'İznik Surunun Kartalı',
    threatLabel: 'Baş Düşman III',
    threatTier: 3,
    portrait: 'elci',
    accentColor: '#7e22ce',
    specialty: '3 Katmanlı Kale Savunması & Burç Ok Yağmuru',
    bio: 'Kuzey sınırını yirmi yıldır demir yumrukla tutan kurt siyasetçi ve Bizans Tekfuru. Türkmen obalarının tek sancak altında birleşmesinden en çok çekinen isim.',
    taunt: '«İznik’in taş surları nice beyi eritti! Oklarımız göğü kararttığında obana dönecek tek bir atlı kalmayacak!»',
    defeatEpitaph: 'İznik’in kartal sancağı surlardan indirildi; Kuzey Sınır’daki Bizans hâkimiyeti sarsıldı.',
    rumors: [
      {
        headline: 'Tekfur Aleksios İznik burçlarına yeni okçu mangaları yerleştirdi',
        detail: 'İznik Hisarı’nda savaş davulları çalıyor; Tekfur, güneyden yükselen yeni Türkmen beyine karşı surları güçlendiriyor.',
      },
      {
        headline: 'Tekfur Aleksios obaların arasını açmak için gizli elçiler yolladı',
        detail: 'İznik’ten çıkan kervanlarla birlikte sınır boyuna altın ve fitne taşındığı fısıldanıyor.',
      },
    ],
  },
  {
    id: 'warlord_leon',
    nodeId: 'demirkapi_kale',
    regionId: 'kuzey_sinir',
    factionId: 'bizans',
    name: 'Tekfur Leon',
    epithet: 'Demirkapı’nın Zırhlı Şövalyesi',
    threatLabel: 'Baş Düşman III',
    threatTier: 3,
    portrait: 'komutan',
    accentColor: '#1d4ed8',
    specialty: 'Ağır Zırhlı Süvari Yarma & Demir Kapı Garnizonu',
    bio: 'Kuzey geçidini zırhlı şövalyeleriyle kilitleyen kibirli ve savaşçı Tekfur. Surlarına yaklaşan pek çok akını ağır mızraklı süvari hücumuyla ezmiştir.',
    taunt: '«Çelik zırhlı şövalyelerim önünde bozkır akıncıları rüzgârda savrulan yapraktır! Demirkapı’ya diz çökeceksin!»',
    defeatEpitaph: 'Demirkapı’nın demir sürgüleri kırıldı; Tekfur Leon’un zırhlı şövalyeleri tarihe karıştı.',
    rumors: [
      {
        headline: 'Tekfur Leon’un zırhlı şövalyeleri kuzey geçidinde gövde gösterisi yaptı',
        detail: 'Demirkapı Kalesi önünden geçen yolcular, ağır zırhlı atlıların aralıksız savaş talimi yaptığını bildirdi.',
      },
      {
        headline: 'Demirkapı Kalesi’nden Türkmen obalarına ağır vergi tehdidi',
        detail: 'Tekfur Leon, sınır boyundaki tüm geçitlerin kendi hükmünde olduğunu ilan eden küstah bir ferman astırdı.',
      },
    ],
  },
  {
    id: 'warlord_baysungur',
    nodeId: 'mogol_karargah',
    regionId: 'kuzey_sinir',
    factionId: 'ilhanli',
    name: 'Baysungur Noyan',
    epithet: 'İlhanlı Öncü Tümeni Başbuğu',
    threatLabel: 'Nihai Tehdit IV',
    threatTier: 4,
    portrait: 'komutan',
    accentColor: '#991b1b',
    specialty: 'Bozkır Atlı Okçuları & 3 Aşamalı Tümen Muharebesi',
    bio: 'Baycu Noyan’ın Anadolu uçlarına sürdüğü demir disiplinli öncü tümeninin komutanı. Baban Sungur Bey’in mührünü ikiye bölen karanlık anlaşmanın en büyük gölgesi.',
    taunt: '«Tümenimin gölgesi düştüğü yerde hiçbir uç beyi ayakta kalamadı! İki yarım mührü de kılıcımla alacağım!»',
    defeatEpitaph: 'Noyan’ın kırmızı otağı yıkıldı; Anadolu sınır boyu zincirlerinden kurtulup yeni Uç Beyi’ne boyun eğdi!',
    rumors: [
      {
        headline: 'Baysungur Noyan’ın kara tuğları kuzey ufukta göründü',
        detail: 'İlhanlı öncü tümeni bozkırda yeni ordugâh kurdu; tüm Anadolu beylikleri nefesini tutup bu fırtınayı izliyor.',
      },
      {
        headline: 'Noyan’ın ulakları beyliklere boyun eğme fermanı dağıttı',
        detail: 'Baysungur Noyan, direnen her obanın yerle bir edileceğini duyurdu — gözler sınır boyundaki direnişte.',
      },
    ],
  },
  {
    id: 'warlord_giustiniani',
    nodeId: 'galata_iskelesi',
    regionId: 'kostantiniye',
    factionId: 'katalan',
    name: 'Amiral Giustiniani',
    epithet: 'Galata Ceneviz & Latin Savunma Komutanı',
    threatLabel: 'Büyük Final IV',
    threatTier: 4,
    portrait: 'komutan',
    accentColor: '#c2410c',
    specialty: 'Ağır Zırhlı Latin Şövalyeleri & Ceneviz Arbaletçileri',
    bio: 'Akdeniz’den gemilerle Kostantiniye’yi savunmaya gelen en seçkin paralı kuşatma ustası. Galata kulelerinden Haliç’i çelik bir kalkan gibi tutuyor.',
    taunt: '«Anadolu’nun küçük kalelerine benzemez burası! Galata’nın çelik zırhları önünde nice ordu kırıldı!»',
    defeatEpitaph: 'Galata kuleleri düştü ve Latin paralı filosu Boğaz’dan çekildi — Kostantiniye artık denizden yardım alamayacak!',
    rumors: [
      {
        headline: 'Galata İskelesi’ne ağır zırhlı Ceneviz gemileri yanaştı',
        detail: 'Amiral Giustiniani, Boğaz’ı geçmeye kalkışacak Türkmen ordularına karşı paralı alaylarını surlara dizdi.',
      },
    ],
  },
  {
    id: 'warlord_konstantinos',
    nodeId: 'kostantiniye_sur',
    regionId: 'kostantiniye',
    factionId: 'bizans',
    name: 'İmparator Konstantinos',
    epithet: 'Doğu Roma Kayseri & Theodosius Surlarının Hâkimi',
    threatLabel: 'Nihai Büyük Final',
    threatTier: 4,
    portrait: 'komutan',
    accentColor: '#7e22ce',
    specialty: '4 Aşamalı Büyük Kuşatma • Vareg Hassa & Üç Katlı Surlar',
    bio: 'Bin yıllık imparatorluğun son kılıcı. Kara Kartal anlaşmalarını yöneten imparatorluk divanının başı; üç katlı Theodosius Surları’nın ardında son büyük savaşı bekliyor.',
    taunt: '«Bin yıldır hiçbir ordu bu üç katlı surları aşamadı! Sancağın ne kadar yüksek olursa olsun, Kostantiniye önünde diz çökeceksin!»',
    defeatEpitaph: 'Bin yıllık Theodosius Surları yarıldı, Kostantiniye’nin kapıları açıldı — yeni bir çağ doğdu!',
    rumors: [
      {
        headline: 'Kostantiniye’de imparatorluk çanları büyük kuşatma için çalıyor',
        detail: 'İmparator Konstantinos, Vareg Hassa Alayı’nı Theodosius Surları’na çıkardı; Boğaz’da tarihin en büyük hesaplaşması yaklaşıyor.',
      },
    ],
  },
];

export function getWarlordByNodeId(nodeId?: string | null): EnemyWarlordDef | null {
  if (!nodeId) return null;
  return ENEMY_WARLORDS.find((w) => w.nodeId === nodeId) || null;
}

export function isWarlordDefeated(state: GameState, warlord: EnemyWarlordDef): boolean {
  const node = state.nodes.find((n) => n.id === warlord.nodeId);
  return !!node && node.controlledBy !== 'enemy';
}

export function pickLiveWarlordRumor(state: GameState): {
  warlord: EnemyWarlordDef;
  headline: string;
  detail: string;
} | null {
  const alive = ENEMY_WARLORDS.filter((w) => !isWarlordDefeated(state, w));
  if (alive.length === 0) return null;
  // Prefer warlords in the player's current region so rumors feel immediately relevant!
  const inRegion = alive.filter((w) => w.regionId === state.activeRegionId);
  const pool = inRegion.length > 0 && Math.random() < 0.72 ? inRegion : alive;
  const warlord = pool[Math.floor(Math.random() * pool.length)];
  const rumor = warlord.rumors[Math.floor(Math.random() * warlord.rumors.length)];
  return { warlord, headline: rumor.headline, detail: rumor.detail };
}
