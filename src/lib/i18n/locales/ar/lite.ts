import type { Dict } from "../../pure.ts"

// Lite layout (src/layouts/lite); namespace `lt`
const d: Dict = {
  "lt.tab.home": "الرئيسية",
  "lt.tab.live": "مباشر",
  "lt.tab.movies": "أفلام",
  "lt.tab.shows": "مسلسلات",
  "lt.count.titles": { zero: "مفيش عناوين", one: "عنوان واحد", two: "عنوانين", few: "{n} عناوين", many: "{n} عنوان", other: "{n} عنوان" },
  "lt.count.channels": { zero: "مفيش قنوات", one: "قناة واحدة", two: "قناتين", few: "{n} قنوات", many: "{n} قناة", other: "{n} قناة" },
  "lt.pct": "{n}٪",
  "lt.row.fav": "في قايمة المشاهدة",
  "lt.row.locked": "مقفول",
  "lt.home.browse": "تصفح الأقسام",
  "lt.home.empty": "لسه مفيش حاجة هنا. شغّل حاجة من الأفلام أو المباشر وهتظهر هنا.",
  "lt.live.num": "قناة {n}",
  "lt.live.now": "دلوقتي",
  "lt.live.next": "بعدين",
  "lt.live.guide": "بيحمّل الدليل",
  "lt.live.noGuide": "مفيش دليل للقناة دي",
  "lt.live.hint": "اختار قناة تشوف شغال عليها إيه. دوس عشان تتفرج.",
  "lt.genre.kicker": "نوع",
  "lt.detail.about": "عن العمل",
  "lt.detail.genres": "الأنواع",
  "lt.detail.extras": "إعلانات وإضافات",
  "lt.detail.noPlot": "مفيش وصف.",
  "lt.person.kicker": "شخص",
  "lt.profiles.locked": "مقفول بـ PIN",
}
export default d
