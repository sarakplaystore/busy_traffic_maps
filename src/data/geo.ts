export type CongestionLevel = 1 | 2 | 3 | 4;

export type RoadPoint = [number, number]; // [lng, lat]

export interface Road {
  id: string;
  code: string;
  nameEn: string;
  nameKm: string;
  from: string;
  to: string;
  lengthKm: number;
  path: RoadPoint[];
  showAtZoom?: number;
  lanes: 2 | 4;
}

export interface Junction {
  id: string;
  nameEn: string;
  nameKm: string;
  city: string;
  center: [number, number];
  roads: string[];
  capacity: number;
  bustle: number;
}

export interface Hotspot {
  id: string;
  nameEn: string;
  nameKm: string;
  city: string;
  cityKm: string;
  center: [number, number];
  capacity: number;
  bustle: number;
  keywords: string[];
  tier: 1 | 2 | 3;
}

export interface Province {
  id: string;
  nameEn: string;
  nameKm: string;
  center: [number, number];
  remote?: boolean;
}

export const CAMBODIA_BOUNDS: [[number, number], [number, number]] = [
  [9.85, 102.25],
  [14.8, 107.75],
];

/** Rough country silhouette (for the soft map glow only). */
export const COUNTRY_OUTLINE: RoadPoint[] = [
  [103.497, 10.633],
  [103.091, 11.154],
  [102.585, 12.187],
  [102.348, 13.394],
  [102.988, 14.226],
  [104.281, 14.417],
  [105.219, 14.273],
  [106.044, 13.881],
  [106.496, 14.571],
  [107.383, 14.202],
  [107.615, 13.536],
  [107.491, 12.337],
  [105.811, 11.568],
  [106.25, 10.962],
  [105.2, 10.889],
  [104.334, 10.487],
  [103.497, 10.633],
];

const CAP = 2600;

export const ROADS: Road[] = [
  {
    id: "nh1",
    code: "NH1",
    nameEn: "Phnom Penh – Svay Rieng",
    nameKm: "ភ្នំពេញ – ស្វាយរៀង",
    from: "Phnom Penh",
    to: "Bavet (VN border)",
    lengthKm: 167,
    lanes: 4,
    path: [
      [104.9215, 11.5485],
      [104.9502, 11.5321],
      [105.0012, 11.5122],
      [105.0645, 11.4783],
      [105.1202, 11.4521],
      [105.1789, 11.4123],
      [105.2321, 11.3752],
      [105.2862, 11.3301],
      [105.3592, 11.2861],
      [105.4361, 11.2392],
      [105.5124, 11.1961],
      [105.5891, 11.1521],
      [105.6645, 11.1121],
      [105.7412, 11.0752],
      [105.8001, 11.0455],
      [105.8792, 11.0262],
      [105.9541, 11.0121],
      [106.0301, 11.0012],
      [106.1092, 10.9912],
      [106.1881, 10.9821],
      [106.2662, 10.9801],
      [106.3417, 10.9987],
      [106.4115, 11.0345],
      [106.4621, 11.0752],
    ],
  },
  {
    id: "nh2",
    code: "NH2",
    nameEn: "Phnom Penh – Takeo – Kep",
    nameKm: "ភ្នំពេញ – តាកែវ – កែប",
    from: "Phnom Penh",
    to: "Kep",
    lengthKm: 133,
    lanes: 2,
    path: [
      [104.9312, 11.5302],
      [104.9497, 11.4489],
      [104.9121, 11.3802],
      [104.8792, 11.3121],
      [104.8512, 11.2431],
      [104.8231, 11.1712],
      [104.7982, 11.0982],
      [104.7849, 10.9908],
      [104.7392, 10.9121],
      [104.6851, 10.8421],
      [104.6221, 10.7752],
      [104.5582, 10.7061],
      [104.4862, 10.6421],
      [104.4162, 10.5761],
      [104.3562, 10.5162],
      [104.3161, 10.4826],
    ],
  },
  {
    id: "nh3",
    code: "NH3",
    nameEn: "Phnom Penh – Kampot",
    nameKm: "ភ្នំពេញ – កំពត",
    from: "Phnom Penh",
    to: "Kampot",
    lengthKm: 148,
    lanes: 2,
    path: [
      [104.9132, 11.5212],
      [104.8251, 11.4482],
      [104.7482, 11.3662],
      [104.6821, 11.2852],
      [104.6221, 11.2042],
      [104.5812, 11.1212],
      [104.5582, 11.0482],
      [104.5621, 10.9662],
      [104.5862, 10.8912],
      [104.6121, 10.8332],
      [104.5742, 10.7721],
      [104.5142, 10.7252],
      [104.4482, 10.6912],
      [104.3762, 10.6621],
      [104.2942, 10.6342],
      [104.2262, 10.6152],
      [104.1819, 10.6104],
    ],
  },
  {
    id: "nh4",
    code: "NH4",
    nameEn: "Phnom Penh – Sihanoukville",
    nameKm: "ភ្នំពេញ – ព្រះសីហនុ",
    from: "Phnom Penh",
    to: "Sihanoukville",
    lengthKm: 232,
    lanes: 4,
    path: [
      [104.8812, 11.5011],
      [104.8012, 11.5121],
      [104.7212, 11.5212],
      [104.6412, 11.5012],
      [104.5721, 11.4892],
      [104.5209, 11.4531],
      [104.4312, 11.3921],
      [104.3412, 11.3212],
      [104.2612, 11.2412],
      [104.1812, 11.1612],
      [104.1121, 11.0812],
      [104.0712, 10.9912],
      [104.0312, 10.9012],
      [103.9812, 10.8312],
      [103.9212, 10.7612],
      [103.8512, 10.6912],
      [103.7812, 10.6212],
      [103.7012, 10.5762],
      [103.6212, 10.5512],
      [103.5512, 10.5812],
      [103.5234, 10.6253],
    ],
  },
  {
    id: "nh5",
    code: "NH5",
    nameEn: "Phnom Penh – Battambang – Poipet",
    nameKm: "ភ្នំពេញ – បាត់ដំបង – ប៉ោយប៉ែត",
    from: "Phnom Penh",
    to: "Poipet (TH border)",
    lengthKm: 403,
    lanes: 4,
    path: [
      [104.9012, 11.5812],
      [104.8792, 11.6612],
      [104.8412, 11.7512],
      [104.7952, 11.8312],
      [104.7512, 11.9112],
      [104.7281, 12.0012],
      [104.7012, 12.0812],
      [104.6667, 12.25],
      [104.6212, 12.3412],
      [104.5312, 12.4012],
      [104.4312, 12.4512],
      [104.3312, 12.5012],
      [104.2312, 12.5212],
      [104.1312, 12.5312],
      [104.0412, 12.5412],
      [103.9192, 12.5388],
      [103.8212, 12.5812],
      [103.7212, 12.6412],
      [103.6212, 12.7012],
      [103.5212, 12.7612],
      [103.4212, 12.8212],
      [103.3212, 12.8812],
      [103.2212, 12.9412],
      [103.2029, 13.0957],
      [103.1812, 13.1812],
      [103.1312, 13.2412],
      [103.0612, 13.3012],
      [102.9712, 13.3652],
      [103.0212, 13.4512],
      [103.0312, 13.5412],
      [102.9912, 13.6012],
      [102.9517, 13.6542],
    ],
  },
  {
    id: "nh6",
    code: "NH6",
    nameEn: "Phnom Penh – Kampong Thom – Siem Reap",
    nameKm: "ភ្នំពេញ – កំពង់ធំ – សៀមរាប",
    from: "Phnom Penh",
    to: "Siem Reap",
    lengthKm: 314,
    lanes: 2,
    path: [
      [104.9212, 11.5712],
      [104.9412, 11.6312],
      [104.9512, 11.7112],
      [104.9712, 11.7912],
      [104.9912, 11.8712],
      [105.0012, 11.9512],
      [104.9812, 12.0312],
      [104.9412, 12.1012],
      [104.9112, 12.1812],
      [104.8912, 12.2612],
      [104.8712, 12.3412],
      [104.8612, 12.4312],
      [104.8582, 12.5212],
      [104.8682, 12.6112],
      [104.8887, 12.7111],
      [104.8212, 12.7812],
      [104.7512, 12.8512],
      [104.6812, 12.9212],
      [104.6012, 12.9812],
      [104.5312, 13.0412],
      [104.4712, 13.1012],
      [104.4312, 13.1612],
      [104.3712, 13.2112],
      [104.3112, 13.2512],
      [104.2412, 13.2812],
      [104.1712, 13.3012],
      [104.1012, 13.3212],
      [104.0312, 13.3412],
      [103.9612, 13.3512],
      [103.9012, 13.3612],
      [103.8606, 13.3611],
    ],
  },
  {
    id: "nh7",
    code: "NH7",
    nameEn: "Phnom Penh – Kratie – Laos border",
    nameKm: "ភ្នំពេញ – ក្រចេះ – ព្រំដែនឡាវ",
    from: "Phnom Penh",
    to: "Veun Kham (LA border)",
    lengthKm: 477,
    lanes: 2,
    path: [
      [104.9512, 11.5612],
      [105.0012, 11.6312],
      [105.0512, 11.7012],
      [105.1012, 11.7712],
      [105.1612, 11.8412],
      [105.2212, 11.9012],
      [105.2812, 11.9412],
      [105.3512, 11.9712],
      [105.4112, 11.9912],
      [105.4654, 11.9934],
      [105.5112, 12.0612],
      [105.5612, 12.1312],
      [105.6212, 12.2012],
      [105.7012, 12.2712],
      [105.7812, 12.3412],
      [105.8612, 12.4012],
      [105.9412, 12.4512],
      [106.0192, 12.4881],
      [106.0012, 12.5812],
      [105.9812, 12.6812],
      [105.9612, 12.7812],
      [105.9412, 12.8812],
      [105.9212, 12.9812],
      [105.9112, 13.0812],
      [105.9312, 13.1812],
      [105.9512, 13.2812],
      [105.9692, 13.3812],
      [105.9692, 13.5254],
      [105.9412, 13.6212],
      [105.9112, 13.7212],
      [105.8812, 13.8212],
      [105.8712, 13.9212],
      [105.8612, 14.0212],
      [105.8602, 14.1612],
    ],
  },
  {
    id: "nh11",
    code: "NH11",
    nameEn: "Neak Loeung – Prey Veng",
    nameKm: "នាគហ្លួង – ព្រៃវែង",
    from: "Neak Loeung",
    to: "Prey Veng",
    lengthKm: 34,
    lanes: 2,
    path: [
      [105.2862, 11.3301],
      [105.2962, 11.3701],
      [105.3062, 11.4101],
      [105.3152, 11.4501],
      [105.3253, 11.4868],
    ],
  },
  {
    id: "nh48",
    code: "NH48",
    nameEn: "Sihanoukville – Koh Kong",
    nameKm: "ព្រះសីហនុ – កោះកុង",
    from: "Sihanoukville",
    to: "Cham Yeam (TH border)",
    lengthKm: 176,
    lanes: 2,
    path: [
      [103.5234, 10.6253],
      [103.4812, 10.5612],
      [103.4412, 10.4912],
      [103.3712, 10.4512],
      [103.2912, 10.4212],
      [103.2112, 10.4312],
      [103.1312, 10.4612],
      [103.0612, 10.5122],
      [103.0112, 10.5812],
      [102.9712, 10.6612],
      [102.9412, 10.7512],
      [102.9312, 10.8412],
      [102.9221, 10.9312],
      [102.9312, 11.0212],
      [102.9612, 11.1012],
      [102.9912, 11.1912],
      [103.0083, 11.2812],
      [103.0083, 11.3812],
      [103.0012, 11.4812],
      [103.0083, 11.5512],
      [103.0083, 11.615],
      [102.9512, 11.6312],
      [102.9021, 11.6441],
    ],
  },
];

export const JUNCTIONS: Junction[] = [
  { id: "j-monivong", nameEn: "Monivong Bridge", nameKm: "ស្ពានមុនីវង្ស", city: "Phnom Penh", center: [104.9352, 11.5336], roads: ["NH1"], capacity: CAP, bustle: 1.38 },
  { id: "j-takhmao", nameEn: "Takhmao Bridge", nameKm: "ស្ពានតាខ្មៅ", city: "Kandal", center: [104.9517, 11.4545], roads: ["NH2"], capacity: CAP * 0.75, bustle: 1.22 },
  { id: "j-cheda", nameEn: "Cheda Roundabout", nameKm: "មូលដ្ឋានចេតា", city: "Kandal", center: [104.8955, 11.4282], roads: ["NH2", "NH3"], capacity: CAP * 0.8, bustle: 1.15 },
  { id: "j-chaom", nameEn: "Chaom Chao Junction", nameKm: "ចំណុចឆោមចៅ", city: "Phnom Penh", center: [104.9007, 11.5262], roads: ["NH4"], capacity: CAP * 1.1, bustle: 1.3 },
  { id: "j-prek", nameEn: "Prek Phnov Bridge", nameKm: "ស្ពានព្រែកព្នៅ", city: "Phnom Penh", center: [104.9281, 11.6249], roads: ["NH5", "NH6"], capacity: CAP, bustle: 1.24 },
  { id: "j-chroy", nameEn: "Chroy Changvar Bridge", nameKm: "ស្ពានជ្រោយចង្វារ", city: "Phnom Penh", center: [104.9371, 11.5874], roads: ["NH6", "NH7"], capacity: CAP * 0.85, bustle: 1.32 },
  { id: "j-neak", nameEn: "Neak Loeung Bridge", nameKm: "ស្ពាននាគហ្លួង", city: "Prey Veng", center: [105.2862, 11.3301], roads: ["NH1", "NH11"], capacity: CAP * 0.9, bustle: 1.16 },
  { id: "j-bavet", nameEn: "Bavet Border Gate", nameKm: "ច្រកទ្វារបាវេត", city: "Svay Rieng", center: [106.4621, 11.0752], roads: ["NH1"], capacity: CAP * 0.55, bustle: 0.72 },
  { id: "j-poipet", nameEn: "Poipet Border Gate", nameKm: "ច្រកទ្វារប៉ោយប៉ែត", city: "Banteay Meanchey", center: [102.9517, 13.6542], roads: ["NH5"], capacity: CAP * 0.6, bustle: 0.78 },
  { id: "j-chamyeam", nameEn: "Cham Yeam Border Gate", nameKm: "ច្រកទ្វារចាំយាម", city: "Koh Kong", center: [102.9021, 11.6441], roads: ["NH48"], capacity: CAP * 0.45, bustle: 0.6 },
  { id: "j-kizuna", nameEn: "Kizuna Bridge", nameKm: "ស្ពានគីហ្សូណា", city: "Kampong Cham", center: [105.4654, 11.9934], roads: ["NH7"], capacity: CAP * 0.8, bustle: 1.12 },
  { id: "j-kampongthom", nameEn: "Kampong Thom Market", nameKm: "ផ្សារកំពង់ធំ", city: "Kampong Thom", center: [104.8887, 12.7111], roads: ["NH6"], capacity: CAP * 0.6, bustle: 0.86 },
  { id: "j-pursat", nameEn: "Pursat Riverside", nameKm: "មាត់ទន្លេពោធិ៍សាត់", city: "Pursat", center: [103.9192, 12.5388], roads: ["NH5"], capacity: CAP * 0.55, bustle: 0.82 },
  { id: "j-sisophon", nameEn: "Sisophon Junction", nameKm: "ចំណុចសិរីសោភ័ណ", city: "Banteay Meanchey", center: [102.9712, 13.3652], roads: ["NH5"], capacity: CAP * 0.65, bustle: 0.9 },
  { id: "j-kohkong", nameEn: "Koh Kong Bridge", nameKm: "ស្ពានកោះកុង", city: "Koh Kong", center: [103.0083, 11.615], roads: ["NH48"], capacity: CAP * 0.45, bustle: 0.66 },
  { id: "j-kampot", nameEn: "Kampot Market Junction", nameKm: "ចំណុចផ្សារកំពត", city: "Kampot", center: [104.1819, 10.6104], roads: ["NH3"], capacity: CAP * 0.5, bustle: 0.82 },
  { id: "j-veun", nameEn: "Veun Kham Border", nameKm: "ច្រកទ្វារវើនខាំ", city: "Stung Treng", center: [105.8602, 14.1612], roads: ["NH7"], capacity: CAP * 0.4, bustle: 0.55 },
];

export const HOTSPOTS: Hotspot[] = [
  // Phnom Penh (24)
  { id: "h-monivong", nameEn: "Monivong Blvd", nameKm: "មហាវិថីមុនីវង្ស", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9209, 11.5564], capacity: CAP * 1.15, bustle: 1.35, keywords: ["monivong", "មុនីវង្ស"], tier: 1 },
  { id: "h-norodom", nameEn: "Norodom Blvd", nameKm: "មហាវិថីនរោត្តម", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9182, 11.5461], capacity: CAP * 1.05, bustle: 1.28, keywords: ["norodom", "នរោត្តម"], tier: 1 },
  { id: "h-russian", nameEn: "Russian Blvd (110)", nameKm: "មហាវិថីរុស្ស៊ី", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9072, 11.5899], capacity: CAP * 1.1, bustle: 1.3, keywords: ["russian", "រុស្ស៊ី", "110"], tier: 1 },
  { id: "h-sihanouk", nameEn: "Sihanouk Blvd", nameKm: "មហាវិថីសីហនុ", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9241, 11.5674], capacity: CAP, bustle: 1.22, keywords: ["sihanouk", "សីហនុ"], tier: 1 },
  { id: "h-independence", nameEn: "Independence Monument", nameKm: "វិមានឯករាជ្យ", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9282, 11.5567], capacity: CAP * 0.8, bustle: 1.18, keywords: ["independence", "ឯករាជ្យ"], tier: 1 },
  { id: "h-central-market", nameEn: "Central Market", nameKm: "ផ្សារថ្មី", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9212, 11.5705], capacity: CAP * 0.9, bustle: 1.32, keywords: ["central market", "ផ្សារថ្មី"], tier: 1 },
  { id: "h-orussey", nameEn: "Orussey Market", nameKm: "ផ្សារអូរឫស្សី", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9161, 11.5442], capacity: CAP * 0.85, bustle: 1.26, keywords: ["orussey", "អូរឫស្សី"], tier: 2 },
  { id: "h-chaom-chao", nameEn: "Chaom Chao Roundabout", nameKm: "មូលដ្ឋានឆោមចៅ", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9007, 11.5262], capacity: CAP * 1.2, bustle: 1.38, keywords: ["chaom chao", "ឆោមចៅ"], tier: 1 },
  { id: "h-toul-kork", nameEn: "Toul Kork Circle", nameKm: "មូលដ្ឋានទួលគោក", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.8971, 11.5704], capacity: CAP * 0.85, bustle: 1.24, keywords: ["toul kork", "ទួលគោក"], tier: 2 },
  { id: "h-airport", nameEn: "Techo Airport Rd", nameKm: "ផ្លូវអាកាសយានដ្ឋាន", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9161, 11.5518], capacity: CAP * 0.9, bustle: 1.2, keywords: ["airport", "អាកាសយានដ្ឋាន"], tier: 2 },
  { id: "h-koh-pich", nameEn: "Koh Pich / Diamond Island", nameKm: "កោះពេជ្រ", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9442, 11.5518], capacity: CAP, bustle: 1.26, keywords: ["koh pich", "diamond", "កោះពេជ្រ"], tier: 2 },
  { id: "h-stung-mean", nameEn: "Stung Meanchey", nameKm: "ស្ទឹងមានជ័យ", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.8836, 11.5238], capacity: CAP * 1.05, bustle: 1.3, keywords: ["stung meanchey", "ស្ទឹងមានជ័យ"], tier: 2 },
  { id: "h-chbar", nameEn: "Chbar Ampov", nameKm: "ច្បារអំពៅ", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.9577, 11.5451], capacity: CAP * 0.95, bustle: 1.22, keywords: ["chbar ampov", "ច្បារអំពៅ"], tier: 3 },
  { id: "h-pochen-tong", nameEn: "Pochentong Blvd", nameKm: "មហាវិថីពោធិ៍ចិនតុង", city: "Phnom Penh", cityKm: "ភ្នំពេញ", center: [104.8955, 11.5405], capacity: CAP, bustle: 1.2, keywords: ["pochentong", "ពោធិ៍ចិនតុង"], tier: 2 },
  { id: "h-takhmao", nameEn: "Takhmao Market", nameKm: "ផ្សារតាខ្មៅ", city: "Kandal", cityKm: "កណ្ដាល", center: [104.9497, 11.4489], capacity: CAP * 0.7, bustle: 1.1, keywords: ["takhmao", "តាខ្មៅ"], tier: 3 },
  // Siem Reap
  { id: "h-pub-street", nameEn: "Pub Street / Old Market", nameKm: "ផ្លូវផាប់ស្ទ្រីត", city: "Siem Reap", cityKm: "សៀមរាប", center: [103.8642, 13.3536], capacity: CAP * 0.55, bustle: 1.1, keywords: ["pub street", "old market", "ផ្សារចាស់"], tier: 1 },
  { id: "h-siem-reap-river", nameEn: "Siem Reap River Rd", nameKm: "ផ្លូវទន្លេសៀមរាប", city: "Siem Reap", cityKm: "សៀមរាប", center: [103.8581, 13.3601], capacity: CAP * 0.6, bustle: 1.04, keywords: ["river", "ទន្លេ"], tier: 2 },
  { id: "h-angkor", nameEn: "Angkor Wat Rd", nameKm: "ផ្លូវអង្គរវត្ត", city: "Siem Reap", cityKm: "សៀមរាប", center: [103.8676, 13.4125], capacity: CAP * 0.5, bustle: 0.92, keywords: ["angkor", "អង្គរ"], tier: 3 },
  // Sihanoukville
  { id: "h-shv-port", nameEn: "Port Roundabout", nameKm: "មូលដ្ឋានកំពង់ផែ", city: "Preah Sihanouk", cityKm: "ព្រះសីហនុ", center: [103.5201, 10.6304], capacity: CAP * 0.65, bustle: 1.15, keywords: ["port", "កំពង់ផែ"], tier: 1 },
  { id: "h-ochheuteal", nameEn: "Ochheuteal Beach Rd", nameKm: "ផ្លូវឆ្នេរអូរជើងទឹក", city: "Preah Sihanouk", cityKm: "ព្រះសីហនុ", center: [103.5062, 10.6122], capacity: CAP * 0.55, bustle: 1.02, keywords: ["ochheuteal", "beach", "ឆ្នេរ"], tier: 2 },
  { id: "h-shv-buva", nameEn: "Buva Sea Junction", nameKm: "ចំណុចប៊ូវ៉ាស៊ី", city: "Preah Sihanouk", cityKm: "ព្រះសីហនុ", center: [103.5041, 10.6562], capacity: CAP * 0.7, bustle: 1.06, keywords: ["buva sea", "ប៊ូវ៉ាស៊ី"], tier: 3 },
  // Battambang
  { id: "h-btb-central", nameEn: "Battambang Central Market", nameKm: "ផ្សារណាត់បាត់ដំបង", city: "Battambang", cityKm: "បាត់ដំបង", center: [103.2029, 13.0957], capacity: CAP * 0.55, bustle: 1.05, keywords: ["battambang", "បាត់ដំបង"], tier: 1 },
  // Kampot / Kep
  { id: "h-kampot-durian", nameEn: "Durian Roundabout", nameKm: "មូលដ្ឋានធូរេន", city: "Kampot", cityKm: "កំពត", center: [104.1816, 10.6109], capacity: CAP * 0.5, bustle: 0.98, keywords: ["durian", "ធូរេន"], tier: 2 },
  { id: "h-kep-crab", nameEn: "Kep Crab Market", nameKm: "ផ្សារក្តាមកែប", city: "Kep", cityKm: "កែប", center: [104.3161, 10.4826], capacity: CAP * 0.4, bustle: 0.8, keywords: ["kep", "crab", "កែប"], tier: 3 },
  // Kampong Cham / Kratie / Stung Treng
  { id: "h-kampong-cham", nameEn: "Kampong Cham Riverside", nameKm: "មាត់ទន្លេកំពង់ចាម", city: "Kampong Cham", cityKm: "កំពង់ចាម", center: [105.4621, 11.9871], capacity: CAP * 0.55, bustle: 0.98, keywords: ["kampong cham", "កំពង់ចាម"], tier: 2 },
  { id: "h-kratie", nameEn: "Kratie Riverside", nameKm: "មាត់ទន្លេក្រចេះ", city: "Kratie", cityKm: "ក្រចេះ", center: [106.0238, 12.4881], capacity: CAP * 0.42, bustle: 0.78, keywords: ["kratie", "ក្រចេះ"], tier: 2 },
  { id: "h-stung-treng", nameEn: "Stung Treng Bridge", nameKm: "ស្ពានស្ទឹងត្រែង", city: "Stung Treng", cityKm: "ស្ទឹងត្រែង", center: [105.9741, 13.5254], capacity: CAP * 0.4, bustle: 0.7, keywords: ["stung treng", "ស្ទឹងត្រែង"], tier: 3 },
  { id: "h-banlung", nameEn: "Banlung Market", nameKm: "ផ្សារបានលុង", city: "Ratanakiri", cityKm: "រតនគិរី", center: [106.9896, 13.7395], capacity: CAP * 0.35, bustle: 0.6, keywords: ["banlung", "ratanakiri", "បានលុង"], tier: 3 },
  // Borders / provinces
  { id: "h-poipet", nameEn: "Poipet Casino Strip", nameKm: "ច្រកទ្វារប៉ោយប៉ែត", city: "Banteay Meanchey", cityKm: "បន្ទាយមានជ័យ", center: [102.9517, 13.6502], capacity: CAP * 0.6, bustle: 0.88, keywords: ["poipet", "ប៉ោយប៉ែត"], tier: 2 },
  { id: "h-bavet", nameEn: "Bavet Border", nameKm: "ច្រកទ្វារបាវេត", city: "Svay Rieng", cityKm: "ស្វាយរៀង", center: [106.4627, 11.0803], capacity: CAP * 0.55, bustle: 0.84, keywords: ["bavet", "បាវេត"], tier: 2 },
  { id: "h-neak", nameEn: "Neak Loeung Market", nameKm: "ផ្សារនាគហ្លួង", city: "Prey Veng", cityKm: "ព្រៃវែង", center: [105.2912, 11.3381], capacity: CAP * 0.5, bustle: 0.92, keywords: ["neak loeung", "នាគហ្លួង"], tier: 3 },
  { id: "h-prey-veng", nameEn: "Prey Veng Market", nameKm: "ផ្សារព្រៃវែង", city: "Prey Veng", cityKm: "ព្រៃវែង", center: [105.3253, 11.4868], capacity: CAP * 0.4, bustle: 0.74, keywords: ["prey veng", "ព្រៃវែង"], tier: 3 },
  { id: "h-takeo", nameEn: "Takeo Market", nameKm: "ផ្សារតាកែវ", city: "Takeo", cityKm: "តាកែវ", center: [104.7849, 10.9908], capacity: CAP * 0.42, bustle: 0.76, keywords: ["takeo", "តាកែវ"], tier: 3 },
  { id: "h-kampong-speu", nameEn: "Chbar Mon Junction", nameKm: "ចំណុចច្បារមន", city: "Kampong Speu", cityKm: "កំពង់ស្ពឺ", center: [104.5209, 11.4531], capacity: CAP * 0.6, bustle: 0.9, keywords: ["chbar mon", "kampong speu", "ច្បារមន"], tier: 3 },
  { id: "h-kampong-chhnang", nameEn: "Kampong Chhnang Port", nameKm: "កំពង់ផែកំពង់ឆ្នាំង", city: "Kampong Chhnang", cityKm: "កំពង់ឆ្នាំង", center: [104.6667, 12.25], capacity: CAP * 0.45, bustle: 0.72, keywords: ["kampong chhnang", "កំពង់ឆ្នាំង"], tier: 3 },
  { id: "h-btb-airport", nameEn: "Battambang Airport Rd", nameKm: "ផ្លូវអាកាសយានដ្ឋានបាត់ដំបង", city: "Battambang", cityKm: "បាត់ដំបង", center: [103.1562, 13.1042], capacity: CAP * 0.4, bustle: 0.7, keywords: ["airport", "អាកាសយានដ្ឋាន"], tier: 3 },
  { id: "h-koh-kong", nameEn: "Koh Kong Town", nameKm: "ក្រុងកោះកុង", city: "Koh Kong", cityKm: "កោះកុង", center: [103.0083, 11.615], capacity: CAP * 0.4, bustle: 0.66, keywords: ["koh kong", "កោះកុង"], tier: 3 },
  { id: "h-senu", nameEn: "Sen Monorom Market", nameKm: "ផ្សារសែនមនោរម្យ", city: "Mondulkiri", cityKm: "មណ្ឌលគិរី", center: [107.1872, 12.4559], capacity: CAP * 0.32, bustle: 0.58, keywords: ["sen monorom", "mondulkiri", "មណ្ឌលគិរី"], tier: 3 },
  { id: "h-samraong", nameEn: "Samraong Market", nameKm: "ផ្សារសំរោង", city: "Oddar Meanchey", cityKm: "ឧត្តរមានជ័យ", center: [103.5176, 14.1816], capacity: CAP * 0.32, bustle: 0.55, keywords: ["samraong", "oddar meanchey", "ឧត្តរមានជ័យ"], tier: 3 },
  { id: "h-preah-vihear", nameEn: "Preah Vihear Temple Rd", nameKm: "ផ្លូវប្រាសាទព្រះវិហារ", city: "Preah Vihear", cityKm: "ព្រះវិហារ", center: [104.6812, 13.7833], capacity: CAP * 0.3, bustle: 0.52, keywords: ["preah vihear", "ព្រះវិហារ"], tier: 3 },
  { id: "h-pailin", nameEn: "Pailin Market", nameKm: "ផ្សារប៉ៃលិន", city: "Pailin", cityKm: "ប៉ៃលិន", center: [102.6093, 12.8489], capacity: CAP * 0.32, bustle: 0.55, keywords: ["pailin", "ប៉ៃលិន"], tier: 3 },
  { id: "h-suong", nameEn: "Suong Market", nameKm: "ផ្សារសួង", city: "Tboung Khmum", cityKm: "ត្បូងឃ្មុំ", center: [105.6586, 11.9118], capacity: CAP * 0.38, bustle: 0.64, keywords: ["suong", "tboung khmum", "ត្បូងឃ្មុំ"], tier: 3 },
];

export const PROVINCES: Province[] = [
  { id: "pp", nameEn: "Phnom Penh", nameKm: "ភ្នំពេញ", center: [104.9282, 11.5564] },
  { id: "kandal", nameEn: "Kandal", nameKm: "កណ្ដាល", center: [104.9497, 11.4489] },
  { id: "kampongcham", nameEn: "Kampong Cham", nameKm: "កំពង់ចាម", center: [105.4654, 11.9934] },
  { id: "tboungkhmum", nameEn: "Tboung Khmum", nameKm: "ត្បូងឃ្មុំ", center: [105.6586, 11.9118] },
  { id: "kampongchhnang", nameEn: "Kampong Chhnang", nameKm: "កំពង់ឆ្នាំង", center: [104.6667, 12.25] },
  { id: "kampongspeu", nameEn: "Kampong Speu", nameKm: "កំពង់ស្ពឺ", center: [104.5209, 11.4531] },
  { id: "kampongthom", nameEn: "Kampong Thom", nameKm: "កំពង់ធំ", center: [104.8887, 12.7111] },
  { id: "siemreap", nameEn: "Siem Reap", nameKm: "សៀមរាប", center: [103.8606, 13.3611] },
  { id: "battambang", nameEn: "Battambang", nameKm: "បាត់ដំបង", center: [103.2029, 13.0957] },
  { id: "banteaymeanchey", nameEn: "Banteay Meanchey", nameKm: "បន្ទាយមានជ័យ", center: [102.9712, 13.3652] },
  { id: "oddarmeanchey", nameEn: "Oddar Meanchey", nameKm: "ឧត្តរមានជ័យ", center: [103.5176, 14.1816], remote: true },
  { id: "preahvihear", nameEn: "Preah Vihear", nameKm: "ព្រះវិហារ", center: [104.981, 13.8073], remote: true },
  { id: "stungtreng", nameEn: "Stung Treng", nameKm: "ស្ទឹងត្រែង", center: [105.9741, 13.5254], remote: true },
  { id: "kratie", nameEn: "Kratie", nameKm: "ក្រចេះ", center: [106.0238, 12.4881] },
  { id: "ratanakiri", nameEn: "Ratanakiri", nameKm: "រតនគិរី", center: [106.9896, 13.7395], remote: true },
  { id: "mondulkiri", nameEn: "Mondulkiri", nameKm: "មណ្ឌលគិរី", center: [107.1872, 12.4559], remote: true },
  { id: "pursat", nameEn: "Pursat", nameKm: "ពោធិ៍សាត់", center: [103.9192, 12.5388] },
  { id: "pailin", nameEn: "Pailin", nameKm: "ប៉ៃលិន", center: [102.6093, 12.8489], remote: true },
  { id: "kohkong", nameEn: "Koh Kong", nameKm: "កោះកុង", center: [103.0083, 11.615] },
  { id: "sihanoukville", nameEn: "Preah Sihanouk", nameKm: "ព្រះសីហនុ", center: [103.5234, 10.6253] },
  { id: "takeo", nameEn: "Takeo", nameKm: "តាកែវ", center: [104.7849, 10.9908] },
  { id: "kampot", nameEn: "Kampot", nameKm: "កំពត", center: [104.1819, 10.6104] },
  { id: "kep", nameEn: "Kep", nameKm: "កែប", center: [104.3161, 10.4826] },
  { id: "svayrieng", nameEn: "Svay Rieng", nameKm: "ស្វាយរៀង", center: [105.7992, 11.0879] },
  { id: "preyveng", nameEn: "Prey Veng", nameKm: "ព្រៃវែង", center: [105.3253, 11.4868] },
];

/**
 * City labels drawn at country zoom. dx/dy scatter the label away from the
 * dot (in px) and line = true draws a leader line, so labels never collide.
 */
type ChipOffset = { dx: number; dy: number; line?: boolean };

export const MAP_CITY_CHIPS: (ChipOffset & { id: string })[] = [
  { id: "pp", dx: 0, dy: 42 },
  { id: "siemreap", dx: 62, dy: 2, line: true },
  { id: "sihanoukville", dx: -30, dy: 44, line: true },
  { id: "battambang", dx: -58, dy: -30, line: true },
  { id: "kampot", dx: 30, dy: 40, line: true },
  { id: "kampongcham", dx: 16, dy: -34, line: true },
  { id: "kratie", dx: 30, dy: 38, line: true },
  { id: "stungtreng", dx: 10, dy: -30, line: true },
  { id: "banteaymeanchey", dx: -70, dy: 6, line: true },
  { id: "kohkong", dx: -26, dy: -34, line: true },
];

/** On phones the chips are drawn smaller, so labels need their own offsets. */
export const MAP_CITY_CHIPS_COMPACT: Record<string, ChipOffset> = {
  pp: { dx: 0, dy: 26 },
  siemreap: { dx: 34, dy: -22, line: true },
  sihanoukville: { dx: -6, dy: 28, line: true },
  battambang: { dx: -28, dy: -34, line: true },
  kampot: { dx: 22, dy: 16, line: true },
  kampongcham: { dx: 22, dy: -20, line: true },
  kratie: { dx: 20, dy: 20, line: true },
  stungtreng: { dx: 0, dy: -22, line: true },
  banteaymeanchey: { dx: -18, dy: -56, line: true },
  kohkong: { dx: -16, dy: 20, line: true },
};

export interface EventDemand {
  id: string;
  titleEn: string;
  titleKm: string;
  city: string;
  date: string;
  demand: number;
  icon: "festival" | "concert" | "race" | "holiday" | "market";
}

export const EVENTS: EventDemand[] = [
  { id: "khmer-new-year", titleEn: "Khmer New Year", titleKm: "បុណ្យចូលឆ្នាំថ្មី", city: "Nationwide", date: "2026-04-14", demand: 1.6, icon: "holiday" },
  { id: "pchum-ben", titleEn: "Pchum Ben travel rush", titleKm: "បុណ្យភ្ជុំបិណ្ឌ", city: "Nationwide", date: "2026-10-10", demand: 1.5, icon: "holiday" },
  { id: "water-festival", titleEn: "Water Festival · Bon Om Touk", titleKm: "បុណ្យអុំទូក", city: "Phnom Penh", date: "2026-11-22", demand: 1.7, icon: "festival" },
  { id: "film-fest", titleEn: "Khmer Film Festival", titleKm: "មហោស្រពភាពយន្តខ្មែរ", city: "Siem Reap", date: "2026-12-18", demand: 1.18, icon: "festival" },
  { id: "half-marathon", titleEn: "City half-marathon", titleKm: "ការរត់ពាក់កណ្តាលម៉ារ៉ាតុង", city: "Phnom Penh", date: "2026-12-20", demand: 1.12, icon: "race" },
  { id: "koh-pich-concert", titleEn: "Koh Pich Arena concert", titleKm: "ការប្រគុំតន្ត្រីកោះពេជ្រ", city: "Phnom Penh", date: "2026-12-12", demand: 1.24, icon: "concert" },
  { id: "sr-boat-race", titleEn: "Siem Reap boat race", titleKm: "ការប្រណាំងទូកសៀមរាប", city: "Siem Reap", date: "2026-12-13", demand: 1.16, icon: "race" },
  { id: "shv-night-market", titleEn: "Sihanoukville night market", titleKm: "ផ្សាររាត្រីព្រះសីហនុ", city: "Preah Sihanouk", date: "2026-12-19", demand: 1.14, icon: "market" },
  { id: "kampot-pepper", titleEn: "Kampot pepper festival", titleKm: "មហោស្រពម្រេចកំពត", city: "Kampot", date: "2026-12-26", demand: 1.1, icon: "market" },
  { id: "phare-circus", titleEn: "Phare circus premiere", titleKm: "ការសម្តែងសៀកផារ៉េ", city: "Battambang", date: "2026-12-27", demand: 1.1, icon: "concert" },
];

export const LEVELS: Record<CongestionLevel, { labelEn: string; labelKm: string; color: string; text: string }> = {
  1: { labelEn: "Light", labelKm: "ស្រាល", color: "#22c55e", text: "#052e16" },
  2: { labelEn: "Moderate", labelKm: "មធ្យម", color: "#eab308", text: "#2b2102" },
  3: { labelEn: "Heavy", labelKm: "ធ្ងន់", color: "#f97316", text: "#31140a" },
  4: { labelEn: "Severe", labelKm: "ធ្ងន់ធ្ងរ", color: "#ef4444", text: "#3b0a0a" },
};
