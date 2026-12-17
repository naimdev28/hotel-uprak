import type { RoomType } from "./types";

export interface RoomTypeMeta {
  title: string;
  image: string;
  areaSqm: number;
  bedType: string;
  viewLabel: string;
  summary: string;
  facilities: string[];
}

export const ROOM_TYPE_META: Record<RoomType, RoomTypeMeta> = {
  Standard: {
    title: "Kamar Standard",
    image: "/images/yeoyu/room-standard.jpg",
    areaSqm: 26,
    bedType: "1 Queen Bed",
    viewLabel: "Taman Dalam",
    summary:
      "Ruang tenang bernuansa kayu ek dan batu kapur hangat, dirancang untuk istirahat berkualitas dengan pencahayaan pagi alami.",
    facilities: [
      "Wi-Fi Berkecepatan Tinggi",
      "AC Inverter Senyap",
      "Smart TV 43\"",
      "Rain Shower & Amenities Organik",
      "Meja Kerja Minimalis",
      "Teh & Kopi Pilihan",
    ],
  },
  Superior: {
    title: "Kamar Superior",
    image: "/images/yeoyu/room-superior.jpg",
    areaSqm: 32,
    bedType: "1 Queen Bed / Twin",
    viewLabel: "Halaman Hijau",
    summary:
      "Jendela penuh dari lantai ke langit-langit menghadap taman tenang, dilengkapi sudut duduk santai untuk membaca atau menikmati sore.",
    facilities: [
      "Wi-Fi Berkecepatan Tinggi",
      "AC Inverter Senyap",
      "Smart TV 50\"",
      "Rain Shower & Hair Dryer",
      "Sudut Duduk Lounge",
      "Ketel Elektrik & Teh Artisan",
      "Brankas Kamar",
    ],
  },
  Deluxe: {
    title: "Kamar Deluxe",
    image: "/images/yeoyu/room-deluxe.jpg",
    areaSqm: 40,
    bedType: "1 King Bed",
    viewLabel: "Teras Taman",
    summary:
      "Ruang lebih lega dengan bilah kayu arsitektural, daybed tepi jendela, dan pemandangan lanskap hijau yang menenangkan.",
    facilities: [
      "Wi-Fi Berkecepatan Tinggi",
      "AC Inverter Senyap",
      "Smart TV 55\"",
      "Bathtub & Rain Shower",
      "Daybed Tepi Jendela",
      "Mesin Kopi Kapsul",
      "Minibar & Brankas",
      "Jubah Mandi Linen",
    ],
  },
  Suite: {
    title: "Yeoyu Suite",
    image: "/images/yeoyu/room-suite.jpg",
    areaSqm: 58,
    bedType: "1 King Bed + Ruang Tamu",
    viewLabel: "Balkon Pribadi",
    summary:
      "Hunian utama Hotel Yeoyu dengan ruang tamu terpisah, balkon pribadi yang lapang, serta perpaduan kayu alami dan batu slate yang hangat.",
    facilities: [
      "Ruang Tamu Terpisah",
      "Balkon Pribadi",
      "Wi-Fi Berkecepatan Tinggi",
      "Smart TV 65\" & Speaker Bluetooth",
      "Bathtub Batu & Rain Shower",
      "Mesin Espresso & Minibar",
      "Jubah Mandi & Sandal Linen",
      "Check-In Prioritas",
    ],
  },
};

export function getRoomTypeMeta(type: string): RoomTypeMeta {
  if (type in ROOM_TYPE_META) {
    return ROOM_TYPE_META[type as RoomType];
  }
  return ROOM_TYPE_META.Standard;
}
