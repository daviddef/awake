/* A few polite words for the meeting notes: hello, goodbye and thank you in a language spoken where each place is.
 *
 * It reads only the place's country, never anything about a person. The words are the common, polite, any-time forms (a formal "good
 * day" rather than a time-of-day greeting), written in the language's own script with a romanisation where that script is not Latin.
 * It is a courtesy, not a language guide: a country can have several languages and a city can favour one of them, so the line says
 * "a language spoken in", and English is left out because the note is already in English. */

// language code -> [name, hello, goodbye, thank you]
export const LANGS = {
  es: ["Spanish", "Hola", "Adiós", "Gracias"],
  fr: ["French", "Bonjour", "Au revoir", "Merci"],
  de: ["German", "Guten Tag", "Auf Wiedersehen", "Danke"],
  it: ["Italian", "Buongiorno", "Arrivederci", "Grazie"],
  pt: ["Portuguese", "Olá", "Tchau", "Obrigado (obrigada if you are a woman)"],
  nl: ["Dutch", "Hallo", "Tot ziens", "Dank u wel"],
  ru: ["Russian", "Здравствуйте (Zdravstvuyte)", "До свидания (Do svidaniya)", "Спасибо (Spasibo)"],
  uk: ["Ukrainian", "Добрий день (Dobryi den)", "До побачення (Do pobachennia)", "Дякую (Diakuiu)"],
  pl: ["Polish", "Dzień dobry", "Do widzenia", "Dziękuję"],
  cs: ["Czech", "Dobrý den", "Na shledanou", "Děkuji"],
  sk: ["Slovak", "Dobrý deň", "Dovidenia", "Ďakujem"],
  hr: ["Croatian", "Dobar dan", "Doviđenja", "Hvala"],
  sr: ["Serbian", "Dobar dan", "Doviđenja", "Hvala"],
  bs: ["Bosnian", "Dobar dan", "Doviđenja", "Hvala"],
  sl: ["Slovene", "Dober dan", "Nasvidenje", "Hvala"],
  hu: ["Hungarian", "Jó napot", "Viszontlátásra", "Köszönöm"],
  ro: ["Romanian", "Bună ziua", "La revedere", "Mulțumesc"],
  bg: ["Bulgarian", "Здравейте (Zdraveyte)", "Довиждане (Dovizhdane)", "Благодаря (Blagodarya)"],
  el: ["Greek", "Γεια σας (Yia sas)", "Αντίο (Antío)", "Ευχαριστώ (Efcharistó)"],
  sq: ["Albanian", "Përshëndetje", "Mirupafshim", "Faleminderit"],
  mk: ["Macedonian", "Здраво (Zdravo)", "Довидување (Doviduvanje)", "Благодарам (Blagodaram)"],
  tr: ["Turkish", "Merhaba", "Hoşça kalın", "Teşekkür ederim"],
  sv: ["Swedish", "Hej", "Hej då", "Tack"],
  no: ["Norwegian", "Hei", "Ha det", "Takk"],
  da: ["Danish", "Hej", "Farvel", "Tak"],
  fi: ["Finnish", "Hei", "Näkemiin", "Kiitos"],
  is: ["Icelandic", "Halló", "Bless", "Takk"],
  et: ["Estonian", "Tere", "Nägemist", "Aitäh"],
  lv: ["Latvian", "Labdien", "Uz redzēšanos", "Paldies"],
  lt: ["Lithuanian", "Labas", "Viso gero", "Ačiū"],
  ka: ["Georgian", "გამარჯობა (Gamarjoba)", "ნახვამდის (Nakhvamdis)", "გმადლობთ (Gmadlobt)"],
  hy: ["Armenian", "Բարեւ (Barev)", "Ցտեսություն (Tstesutyun)", "Շնորհակալություն (Shnorhakalutyun)"],
  az: ["Azerbaijani", "Salam", "Sağ olun", "Təşəkkür edirəm"],
  kk: ["Kazakh", "Сәлеметсіз бе (Sälemetsiz be)", "Сау болыңыз (Sau bolyñyz)", "Рахмет (Rakhmet)"],
  uz: ["Uzbek", "Salom", "Xayr", "Rahmat"],
  mn: ["Mongolian", "Сайн байна уу (Sain baina uu)", "Баяртай (Bayartai)", "Баярлалаа (Bayarlalaa)"],
  ar: ["Arabic", "مرحبا (Marhaba)", "مع السلامة (Ma‘a as-salāma)", "شكرا (Shukran)"],
  he: ["Hebrew", "שלום (Shalom)", "להתראות (Lehitraot)", "תודה (Toda)"],
  fa: ["Persian", "سلام (Salaam)", "خداحافظ (Khodā hāfez)", "ممنون (Mamnoon)"],
  hi: ["Hindi", "नमस्ते (Namaste)", "अलविदा (Alvida)", "धन्यवाद (Dhanyavaad)"],
  bn: ["Bengali", "আসসালামু আলাইকুম (Assalamu alaikum)", "বিদায় (Biday)", "ধন্যবাদ (Dhonnobad)"],
  ur: ["Urdu", "السلام علیکم (Assalam-o-alaikum)", "خدا حافظ (Khuda hafiz)", "شکریہ (Shukriya)"],
  ta: ["Tamil", "வணக்கம் (Vanakkam)", "போய் வருகிறேன் (Poi varugiren)", "நன்றி (Nandri)"],
  ne: ["Nepali", "नमस्ते (Namaste)", "फेरि भेटौंला (Pheri bhetaunla)", "धन्यवाद (Dhanyabad)"],
  zh: ["Mandarin", "你好 (Nǐ hǎo)", "再见 (Zàijiàn)", "谢谢 (Xièxie)"],
  ja: ["Japanese", "こんにちは (Konnichiwa)", "さようなら (Sayōnara)", "ありがとう (Arigatō)"],
  ko: ["Korean", "안녕하세요 (Annyeonghaseyo)", "안녕히 계세요 (Annyeonghi gyeseyo)", "감사합니다 (Gamsahamnida)"],
  th: ["Thai", "สวัสดี (Sawasdee)", "ลาก่อน (La gon)", "ขอบคุณ (Khop khun)"],
  vi: ["Vietnamese", "Xin chào", "Tạm biệt", "Cảm ơn"],
  id: ["Indonesian", "Halo", "Sampai jumpa", "Terima kasih"],
  ms: ["Malay", "Helo", "Selamat tinggal", "Terima kasih"],
  tl: ["Filipino", "Kumusta", "Paalam", "Salamat"],
  km: ["Khmer", "ជំរាបសួរ (Chumreap suor)", "លាហើយ (Lea haey)", "អរគុណ (Arkun)"],
  sw: ["Swahili", "Hujambo", "Kwaheri", "Asante"],
  af: ["Afrikaans", "Goeie dag", "Totsiens", "Dankie"],
  zu: ["Zulu", "Sawubona", "Sala kahle", "Ngiyabonga"],
  am: ["Amharic", "ሰላም (Selam)", "ቻው (Chaw)", "አመሰግናለሁ (Ameseginalehu)"],
  mi: ["Māori", "Kia ora", "Haere rā", "Ngā mihi"],
};

// country code -> languages (at most two, non-English), the most widely spoken first
const spanish = "AR BO CL CO CR CU DO EC ES GT HN MX NI PA PE PR PY SV UY VE".split(" ");
const french = "BF CD CG CI CM FR GA HT MC MG ML MU SN".split(" ");
const arabic = "AE BH EG IQ JO KW LB LY MA OM QA SA SD SY YE".split(" ");
export const COUNTRY_LANGS = {
  ...Object.fromEntries(spanish.map(c => [c, ["es"]])), ...Object.fromEntries(french.map(c => [c, ["fr"]])), ...Object.fromEntries(arabic.map(c => [c, ["ar"]])),
  DZ: ["ar", "fr"], TN: ["ar", "fr"], BE: ["fr", "nl"], LU: ["fr", "de"], CH: ["de", "fr"], CA: ["fr"], AT: ["de"], DE: ["de"], LI: ["de"], IT: ["it"], SM: ["it"],
  PT: ["pt"], BR: ["pt"], NL: ["nl"], RU: ["ru"], BY: ["ru"], UA: ["uk"], PL: ["pl"], CZ: ["cs"], SK: ["sk"], HR: ["hr"], RS: ["sr"], BA: ["bs"], SI: ["sl"], HU: ["hu"],
  RO: ["ro"], BG: ["bg"], GR: ["el"], CY: ["el"], AL: ["sq"], MK: ["mk"], TR: ["tr"], SE: ["sv"], NO: ["no"], DK: ["da"], FI: ["fi"], IS: ["is"], EE: ["et"], LV: ["lv"], LT: ["lt"],
  GE: ["ka"], AM: ["hy"], AZ: ["az"], KZ: ["kk", "ru"], UZ: ["uz"], MN: ["mn"], IL: ["he"], IR: ["fa"], IN: ["hi"], BD: ["bn"], PK: ["ur"], NP: ["ne"],
  CN: ["zh"], TW: ["zh"], JP: ["ja"], KR: ["ko"], TH: ["th"], VN: ["vi"], ID: ["id"], MY: ["ms"], PH: ["tl"], KH: ["km"], SG: ["zh", "ms"],
  KE: ["sw"], TZ: ["sw"], ZA: ["zu", "af"], ET: ["am"], NZ: ["mi"],
};

/** The lines for the notes: one per language, naming the places it is spoken in, or "" when no place has a language to offer. */
export function greetingsText(places) {
  const byLang = new Map();
  for (const p of places || []) {
    for (const l of COUNTRY_LANGS[String((p && p.country) || "").toUpperCase()] || []) {
      if (!LANGS[l]) continue;
      if (!byLang.has(l)) byLang.set(l, []);
      if (!byLang.get(l).includes(p.name)) byLang.get(l).push(p.name);
    }
  }
  if (!byLang.size) return "";
  const lines = [...byLang].map(([l, where]) => { const [name, hi, bye, ty] = LANGS[l]; return `• ${name} (${where.join(", ")}): hello, ${hi}; goodbye, ${bye}; thank you, ${ty}.`; });
  return ["A few words for good manners, in a language spoken where some of us are (a courtesy, not a guide: places often have more than one language):", ...lines].join("\n");
}

/** The polite words for one place's card: [{lang, hello, goodbye, thanks}], one per language the country offers (empty for English-only countries). */
export function greetingsFor(place) {
  return (COUNTRY_LANGS[String((place && place.country) || "").toUpperCase()] || []).filter(l => LANGS[l]).map(l => { const [lang, hello, goodbye, thanks] = LANGS[l]; return { lang, hello, goodbye, thanks }; });
}
