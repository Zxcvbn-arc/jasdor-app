import { Brand, MenuItem, Outlet } from "@/types/store";

export const STORE_INFO = {
  name: "jasdor",
  tagline: "Aman & amanah, jaminan harga termurah, proses super cepat",
  whatsappNumber: "6285137243763",
  whatsappChannelUrl: "https://whatsapp.com/channel/0029Vb7am5384Om8zCqUU82t",
  footerText: "Pesanan diproses oleh jasdor.",
};
export const BRANDS: Brand[] = [
  {
    id: "kopken",
    name: "Kopi Kenangan",
    shortCode: "KK",
    statusText: "Kopi Kenangan · Bikin hari penuh kenangan",
    openOutletCount: 0,
    requiresAccount: true,
  },
  {
    id: "tomoro",
    name: "Tomoro Coffee",
    shortCode: "TM",
    statusText: "TOMORO · Coffee for Everyone",
    openOutletCount: 583,
    requiresAccount: true,
  },
  {
    id: "janjiw",
    name: "Janji Jiwa",
    shortCode: "JJ",
    statusText: "Janji Jiwa · Kopi dari Hati",
    openOutletCount: 0,
    requiresAccount: true,
  },
  {
    id: "fore",
    name: "Fore Coffee",
    shortCode: "FR",
    statusText: "Fore Coffee · A World of Quality Coffee",
    openOutletCount: 400,
    requiresAccount: false,
  },
  {
    id: "chagee",
    name: "Chagee",
    shortCode: "CG",
    statusText: "CHAGEE · Modern Tea, Timeless Moments",
    openOutletCount: 120,
    requiresAccount: true,
  },
  {
    id: "mixue",
    name: "Mixue",
    shortCode: "MX",
    statusText: "Mixue · I Love You, You Love Me",
    openOutletCount: 500,
    requiresAccount: true,
  },
];
export const WIFI_OUTLETS = [
  { brand: "Kopi Kenangan", code: "KK", ssid: "kopikenangan", password: "NgopiPenuhCinta=24" },
  { brand: "Tomoro", code: "TM", ssid: "Tomoro Coffee", password: "TerimaKasih" },
  { brand: "Fore", code: "FR", ssid: "Fore Guest", password: "Foreveryone" },
];

export const OUTLETS: Outlet[] = [
  { id: "tm-pik", brandId: "tomoro", name: "Tomoro Coffee - PIK Avenue", address: "PIK Avenue Mall Lt. 2, Penjaringan, Jakarta Utara", isOpen: true, hours: "08:00 - 22:00", distanceKm: 1.2, source: "local" },
  { id: "tm-gi", brandId: "tomoro", name: "Tomoro Coffee - Grand Indonesia", address: "Grand Indonesia West Mall LG, Jakarta Pusat", isOpen: true, hours: "07:30 - 22:00", distanceKm: 3.4, source: "local" },
  { id: "tm-kuningan", brandId: "tomoro", name: "Tomoro Coffee - Kuningan City", address: "Kuningan City Mall GF, Jakarta Selatan", isOpen: false, hours: "08:00 - 21:00", distanceKm: 4.8, source: "local" },
  { id: "fr-senopati", brandId: "fore", name: "Fore Coffee - Senopati", address: "Jl. Senopati No. 41, Kebayoran Baru, Jakarta Selatan", isOpen: true, hours: "07:00 - 22:00", distanceKm: 2.1, source: "local" },
  { id: "fr-scbd", brandId: "fore", name: "Fore Coffee - Pacific Place SCBD", address: "Pacific Place Mall Lt. B1, Jakarta Selatan", isOpen: true, hours: "08:00 - 22:00", distanceKm: 2.9, source: "local" },
  { id: "kk-kokas", brandId: "kopken", name: "Kopi Kenangan - Kota Kasablanka", address: "Kota Kasablanka Mall LG, Jakarta Selatan", isOpen: true, hours: "08:00 - 22:00", distanceKm: 4.1, source: "local" },
  { id: "kk-tebet", brandId: "kopken", name: "Kopi Kenangan - Tebet Raya", address: "Jl. Tebet Raya No. 10, Jakarta Selatan", isOpen: true, hours: "07:00 - 22:00", distanceKm: 2.5, source: "local" },
  { id: "jj-blokm", brandId: "janjiw", name: "Janji Jiwa - Blok M Plaza", address: "Blok M Plaza Lt. 1, Jakarta Selatan", isOpen: true, hours: "09:00 - 21:30", distanceKm: 5.0, source: "local" },
  { id: "cg-pi", brandId: "chagee", name: "Chagee - PIK Avenue", address: "PIK Avenue Mall GF, Jakarta Utara", isOpen: true, hours: "10:00 - 22:00", distanceKm: 1.5, source: "local" },
  { id: "mx-cp", brandId: "mixue", name: "Mixue - Central Park", address: "Central Park Mall LG, Jakarta Barat", isOpen: true, hours: "10:00 - 22:00", distanceKm: 3.0, source: "local" },
];

const STANDARD_OPTIONS = [
  {
    id: "temp",
    title: "Suhu",
    type: "radio" as const,
    required: true,
    choices: [
      { id: "iced", label: "Iced", priceDelta: 0 },
      { id: "hot", label: "Hot", priceDelta: 0 },
    ],
  },
  {
    id: "size",
    title: "Ukuran",
    type: "radio" as const,
    required: true,
    choices: [
      { id: "reg", label: "Regular", priceDelta: 0 },
      { id: "large", label: "Large", priceDelta: 4000 },
    ],
  },
  {
    id: "sugar",
    title: "Kadar gula",
    type: "radio" as const,
    required: true,
    choices: [
      { id: "normal", label: "Normal Sugar", priceDelta: 0 },
      { id: "less", label: "Less Sugar", priceDelta: 0 },
    ],
  },
  {
    id: "topping",
    title: "Topping",
    type: "checkbox" as const,
    maxSelect: 2,
    collapsible: true,
    choices: [
      { id: "oat", label: "Oat Milk", priceDelta: 6000 },
      { id: "espresso", label: "Extra Espresso Shot", priceDelta: 5000 },
      { id: "boba", label: "Brown Sugar Boba", priceDelta: 5000, soldOut: true },
    ],
  },
];

export const MENU_ITEMS: MenuItem[] = [
  { id: "tm-aren", brandId: "tomoro", category: "Kopi", name: "Tomoro Aren Latte", price: 18500, officialPrice: 22000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "tm-pistachio", brandId: "tomoro", category: "Matcha & Non-Kopi", name: "Pistachio Matcha Latte", price: 24000, officialPrice: 29000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "tm-oat", brandId: "tomoro", category: "Kopi", name: "Oat Latte", price: 22000, officialPrice: 27000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "tm-americano", brandId: "tomoro", category: "Kopi", name: "Americano", price: 15000, officialPrice: 18000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "tm-mocha", brandId: "tomoro", category: "Kopi", name: "Mocha Mont Blanc", price: 25000, officialPrice: 30000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "tm-choco", brandId: "tomoro", category: "Matcha & Non-Kopi", name: "Choco Mont Blanc", price: 24000, officialPrice: 29000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "fr-aren", brandId: "fore", category: "Kopi", name: "Aren Latte", price: 21000, officialPrice: 29000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "fr-butterscotch", brandId: "fore", category: "Kopi", name: "Butterscotch Sea Salt Latte", price: 25000, officialPrice: 33000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "fr-buttercream", brandId: "fore", category: "Kopi", name: "Buttercream Latte", price: 23000, officialPrice: 30000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "fr-tani", brandId: "fore", category: "Kopi", name: "Kopi Dari Tani", price: 20000, officialPrice: 26000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "kk-mantan", brandId: "kopken", category: "Kopi", name: "Kopi Kenangan Mantan", price: 17000, officialPrice: 21000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "kk-caramel", brandId: "kopken", category: "Kopi", name: "Caramel Latte", price: 22000, officialPrice: 27000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "kk-pistachio", brandId: "kopken", category: "Kopi", name: "Pistachio Aren Latte", price: 26000, officialPrice: 32000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "kk-taro", brandId: "kopken", category: "Non-Kopi", name: "Taro Cloud Latte", price: 21000, officialPrice: 26000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "jj-kopisusu", brandId: "janjiw", category: "Kopi", name: "Signature Kopi Susu", price: 16000, officialPrice: 20000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "jj-americano", brandId: "janjiw", category: "Kopi", name: "Americano", price: 14000, officialPrice: 18000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "jj-caramel", brandId: "janjiw", category: "Kopi", name: "Caramel Macchiato", price: 22000, officialPrice: 28000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "jj-jasmine", brandId: "janjiw", category: "Tea", name: "Jasmine Infused Milk Tea", price: 18000, officialPrice: 23000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "cg-matcha", brandId: "chagee", category: "Matcha", name: "Signature Matcha Latte", price: 28000, officialPrice: 35000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "cg-tearamisu", brandId: "chagee", category: "Milk Tea", name: "Tea'ramisu Matcha Latte", price: 32000, officialPrice: 39000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "cg-jasmine", brandId: "chagee", category: "Pure Tea", name: "Jasmine Matcha Pure Tea", price: 26000, officialPrice: 32000, source: "local", optionGroups: STANDARD_OPTIONS },
  { id: "mx-sundae", brandId: "mixue", category: "Sundae", name: "SUNDAE FESTIVAL", price: 16000, officialPrice: 18000, source: "local", optionGroups: STANDARD_OPTIONS.slice(2) },
  { id: "mx-icecream", brandId: "mixue", category: "Ice Cream", name: "MIXUE Ice Cream (DENGAN Extra Cup & Spoon)", price: 8000, officialPrice: 10000, source: "local", optionGroups: [] },
  { id: "mx-matcha", brandId: "mixue", category: "Milk Tea", name: "Matcha Booyah Boba Milk + Matcha Booyah Boba Milk", price: 32000, officialPrice: 38000, isBundle: true, source: "local", optionGroups: STANDARD_OPTIONS.slice(2) },
];

export const TESTIMONI_PHOTOS = Array.from({ length: 22 }, (_, i) => ({
  id: i + 1,
  title: `Testimoni Pembeli #${i + 1}`,
  caption: `Pesanan selesai cepat & harga lebih hemat`,
}));
