import type { Assignment } from "./types.ts";

// Klassning av uppdrag för historiken: typ av uppdrag (språk, roll, område), region, arbetsform,
// senioritet, timpris, längd och omfattning. Allt är regelbaserat på titel och beskrivning så att
// samma uppdrag alltid får samma klassning och reglerna går att läsa och justera.

export type CategoryGroup = "Språk" | "Roll" | "Område";

export interface Category {
  key: string;
  label: string;
  group: CategoryGroup;
  re: RegExp;
  /** Antal träffar i beskrivningen som krävs om titeln inte träffar (standard 1). */
  descHits?: number;
}

// Språk: ordgränser så att "Java" inte träffar "JavaScript" och "Go" inte "Google".
// C kräver ett programmeringssammanhang (se isC), eftersom "C" annars träffar t.ex. "C-körkort".
export const CATEGORIES: Category[] = [
  { key: "c", label: "C", group: "Språk", re: /$^/ },
  { key: "cpp", label: "C++", group: "Språk", re: /C\+\+|\bcpp\b/i },
  { key: "csharp", label: "C#/.NET", group: "Språk", re: /C#|\.NET\b|\bdotnet\b|\bASP\.NET/i },
  { key: "java", label: "Java", group: "Språk", re: /\bJava\b(?!\s*Script)|\bSpring Boot\b|\bJ2EE\b|\bJakarta EE\b/i },
  { key: "python", label: "Python", group: "Språk", re: /\bPython\b|\bDjango\b|\bFastAPI\b|\bpandas\b/i },
  { key: "js", label: "JavaScript/TypeScript", group: "Språk", re: /\bJavaScript\b|\bTypeScript\b|\bReact(\.js)?\b|\bAngular\b|\bVue(\.js)?\b|\bNode\.?js\b|\bNext\.js\b/i },
  { key: "go", label: "Go", group: "Språk", re: /\bGolang\b|\bGo-utvecklare\b|\bGo developer\b|\bi Go\b|\bGo,|\bGo och\b/ },
  { key: "rust", label: "Rust", group: "Språk", re: /\bRust\b/ },
  { key: "kotlin", label: "Kotlin", group: "Språk", re: /\bKotlin\b/i },

  { key: "pm", label: "Projektledning", group: "Roll", re: /projektledar|projektledning|project manager|program ?manager|programledar|\bPMO\b|delprojektledare|projektkoordinator/i, descHits: 2 },
  { key: "testlead", label: "Testledning", group: "Roll", re: /testledar|testledning|test ?manager|test ?lead|testansvarig|testkoordinator/i, descHits: 2 },
  { key: "testauto", label: "Testautomatisering", group: "Roll", re: /testautomat|test ?automation|automationstest|automatiserade tester|\bSelenium\b|\bPlaywright\b|\bCypress\b|Robot Framework/i, descHits: 2 },
  { key: "test", label: "Test/QA", group: "Roll", re: /\btestare\b|\btester\b|testingenjör|test engineer|\bQA\b|kvalitetssäkring av (system|mjukvara)|systemtest|acceptanstest/i, descHits: 2 },
  { key: "dev", label: "Systemutveckling", group: "Roll", re: /utvecklare|developer|systemutveckl|mjukvaruutveckl|software engineer|programmerare|fullstack|full stack|backend|frontend/i, descHits: 2 },
  { key: "arch", label: "Arkitektur", group: "Roll", re: /arkitekt|architect/i, descHits: 2 },
  { key: "ba", label: "Affärsanalys/krav", group: "Roll", re: /business analyst|verksamhetsanalytiker|affärsanalytiker|kravanalytiker|kravställ|requirements? (engineer|analyst)|verksamhetsutvecklare/i, descHits: 2 },
  { key: "agile", label: "Agil coach/Scrum", group: "Roll", re: /scrum ?master|agil(e)? coach|\bRTE\b|release train|\bSAFe\b/i, descHits: 2 },
  { key: "ux", label: "UX/design", group: "Roll", re: /\bUX\b|\bUI\b-?designer|interaktionsdesign|tjänstedesign|service designer|user experience/i, descHits: 2 },
  { key: "ops", label: "Infrastruktur/drift", group: "Roll", re: /drifttekniker|systemadministrat|nätverkstekniker|network engineer|infrastruktur|infrastructure|servicedesk|\bIT-tekniker\b|\bdrift\b/i, descHits: 2 },

  { key: "plm", label: "PLM", group: "Område", re: /\bPLM\b|Teamcenter|\bAras\b|Windchill|\bENOVIA\b|3DEXPERIENCE|product lifecycle|produktlivscykel|produktdatahantering/i },
  { key: "ai", label: "AI/ML", group: "Område", re: /\bAI\b|\bML\b|maskininlärning|machine learning|deep learning|\bLLM\b|generativ AI|data scientist|artificiell intelligens|\bMLOps\b/i, descHits: 2 },
  { key: "devops", label: "DevOps/moln", group: "Område", re: /devops|\bCI\/CD\b|kubernetes|\bterraform\b|\bSRE\b|site reliability|platform engineer|\bAzure\b|\bAWS\b|\bGCP\b|molntjänst|cloud engineer/i, descHits: 2 },
  { key: "data", label: "Data/BI", group: "Område", re: /data ?engineer|dataingenjör|dataanalytiker|data analyst|\bBI\b|business intelligence|Power ?BI|data ?warehouse|Databricks|Snowflake|dataplattform/i, descHits: 2 },
  { key: "embedded", label: "Inbyggda system", group: "Område", re: /embedded|inbyggda system|firmware|AUTOSAR|\bRTOS\b|mikrokontroller|microcontroller/i, descHits: 2 },
  { key: "security", label: "Säkerhet", group: "Område", re: /informationssäkerhet|cybersäkerhet|it-säkerhet|cyber ?security|information security|\bSOC\b|penetrationstest|\bCISO\b|säkerhetsarkitekt/i, descHits: 2 },
  { key: "sap", label: "SAP/affärssystem", group: "Område", re: /\bSAP\b|\bS\/4 ?HANA\b|\bIFS\b|Dynamics 365|\bERP\b|affärssystem/i, descHits: 2 },
];

export const CATEGORY_LABEL = new Map(CATEGORIES.map((c) => [c.key, c.label]));

const LANGS_NEAR = /C\+\+|C#|Python|Java|Rust|assembl|embedded|inbyggd|programmer|Linux|RTOS|firmware|mikrokontroller|microcontroller|kod/i;

/** "C" som programspråk: ett fristående versalt C nära ett annat språk eller programmering. */
export function isC(text: string): boolean {
  if (/\bC\/C\+\+|\bANSI C\b|\bEmbedded C\b|programmering i C\b|språket C\b|\bC-programmer|\bC-utvecklare|\bC developer/i.test(text)) return true;
  for (const m of text.matchAll(/(^|[\s,(/])C(?=[\s,/)]|$)/g)) {
    const i = m.index! + m[1].length;
    if (LANGS_NEAR.test(text.slice(Math.max(0, i - 40), i + 41))) return true;
  }
  return false;
}

const count = (re: RegExp, text: string) => [...text.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))].length;

/** Kategorinycklar för ett uppdrag. Titeln räcker; beskrivningen kräver `descHits` träffar. */
export function categorize(a: Pick<Assignment, "title" | "description">): string[] {
  const title = a.title ?? "";
  const desc = a.description ?? "";
  const out: string[] = [];
  for (const c of CATEGORIES) {
    if (c.key === "c") {
      if (isC(title) || isC(desc)) out.push(c.key);
      continue;
    }
    if (c.re.test(title) || count(c.re, desc) >= (c.descHits ?? 1)) out.push(c.key);
  }
  return out;
}

// ---------- ort och region ----------

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const REGION_PLACES: [string, string[]][] = [
  ["Stockholm", ["stockholm", "solna", "sundbyberg", "kista", "jarfalla", "nacka", "sollentuna", "lidingo", "danderyd", "taby", "huddinge", "bromma", "haninge", "botkyrka", "tumba", "sodertalje", "upplands", "vasby", "akersberga", "tyreso", "varmdo", "arlanda", "sigtuna", "marsta", "norrtalje", "nynashamn", "ekero", "vallentuna", "osteraker", "salem", "jakobsberg", "barkarby", "hagersten", "alvsjo", "farsta", "skarholmen", "stockholms"]],
  ["Göteborg", ["goteborg", "gothenburg", "molndal", "partille", "kungalv", "lerum", "harryda", "torslanda", "landvetter", "kungsbacka", "alingsas", "stenungsund", "ale", "orust", "tjorn", "trollhattan", "uddevalla", "vanersborg", "boras"]],
  ["Skåne", ["malmo", "lund", "burlov", "lomma", "staffanstorp", "svedala", "vellinge", "helsingborg", "landskrona", "kristianstad", "hassleholm", "angelholm", "eslov", "trelleborg", "ystad", "hoganas", "skane"]],
  ["Östergötland", ["linkoping", "norrkoping", "finspang", "motala", "mjolby", "vadstena", "ostergotland"]],
  ["Mälardalen", ["uppsala", "vasteras", "eskilstuna", "orebro", "enkoping", "strangnas", "koping", "arboga", "nykoping", "katrineholm", "karlskoga", "sala", "knivsta", "hallstahammar"]],
  ["Småland", ["jonkoping", "vaxjo", "kalmar", "vastervik", "vetlanda", "varnamo", "nassjo", "oskarshamn", "huskvarna", "tranas", "ljungby", "smaland"]],
  ["Norrland", ["umea", "lulea", "sundsvall", "ostersund", "skelleftea", "kiruna", "gavle", "harnosand", "ornskoldsvik", "pitea", "boden", "hudiksvall", "solleftea", "norrland"]],
];
const PLACE_REGION = new Map(REGION_PLACES.flatMap(([r, ps]) => ps.map((p) => [p, r] as const)));

const isRemoteText = (s: string) => /\b(distans|remote|på distans|hemifrån|fully remote|100 ?% distans)\b/i.test(s);

/** Region för historiken: Stockholm, Göteborg, Skåne, …, "Övriga Sverige", "Distans", "Utomlands" eller "Okänd". */
export function regionOf(a: Pick<Assignment, "location" | "country" | "workMode">): string {
  const loc = a.location ?? "";
  const words = fold(loc).split(/[^a-z]+/).filter(Boolean);
  for (const w of words) {
    const r = PLACE_REGION.get(w) ?? (w.endsWith("s") ? PLACE_REGION.get(w.slice(0, -1)) : undefined);
    if (r) return r;
  }
  const country = fold(a.country ?? "");
  if (country && !/^(se|swe|sverige|sweden)$/.test(country)) return "Utomlands";
  if (isRemoteText(loc) || /distans/i.test(a.workMode ?? "")) return "Distans";
  if (words.some((w) => !["sverige", "sweden", "hybrid", "onsite", "plats", "eller", "och", "lan", "kommun"].includes(w))) return "Övriga Sverige";
  return "Okänd";
}

/** "Distans", "Hybrid", "På plats" eller "Ej angivet". */
export function workModeOf(a: Pick<Assignment, "workMode" | "location" | "description">): string {
  const wm = a.workMode ?? "";
  if (/hybrid/i.test(wm)) return "Hybrid";
  if (/distans|remote/i.test(wm)) return "Distans";
  if (/plats|onsite|on-site|on site/i.test(wm)) return "På plats";
  const text = `${a.location ?? ""}\n${(a.description ?? "").slice(0, 1500)}`;
  if (/\bhybrid/i.test(text)) return "Hybrid";
  if (/\b(100 ?% distans|helt på distans|fully remote|100 ?% remote)\b/i.test(text)) return "Distans";
  if (/\b(på plats|onsite|on-site|on site)\b/i.test(text)) return "På plats";
  return "Ej angivet";
}

/** "Senior", "Medel", "Junior" eller "Ej angivet" utifrån titel och krav på erfarenhet. */
export function seniorityOf(a: Pick<Assignment, "title" | "description">): string {
  const t = a.title ?? "";
  if (/\b(junior|trainee|graduate|nyutexaminerad|praktikant)/i.test(t)) return "Junior";
  if (/\b(senior|sr\.|lead\b|principal|expert|chief|ledande|specialist)/i.test(t)) return "Senior";
  const m = (a.description ?? "").match(/(?:minst|at least|över|minimum)?\s*(\d{1,2})\s*\+?\s*(?:års|år|years?)\s+(?:av\s+|of\s+)?(?:relevant\s+|dokumenterad\s+|professional\s+)?(?:erfarenhet|experience|arbetslivserfarenhet)/i);
  if (m) {
    const y = Number(m[1]);
    if (y >= 8) return "Senior";
    if (y <= 2) return "Junior";
    return "Medel";
  }
  if (/\bsenior\b/i.test(a.description ?? "")) return "Senior";
  return "Ej angivet";
}

/** Timpris i kronor ur t.ex. "676 kr/tim" eller "800–900 SEK/h"; null om inget rimligt pris finns. */
export function rateSek(rate: string | undefined): number | null {
  if (!rate || !/kr|sek|:-/i.test(rate)) return null;
  const nums = [...rate.replace(/(\d)[\s ](\d{3})\b/g, "$1$2").matchAll(/\d+(?:[.,]\d+)?/g)]
    .map((m) => Number(m[0].replace(",", ".")))
    .filter((n) => n >= 200 && n <= 5000);
  if (!nums.length) return null;
  return Math.round(nums.reduce((s, n) => s + n, 0) / nums.length);
}

/** Uppdragslängd i månader ur "12 månader", "6 mån", "1 år", "3–6 månader", "24 veckor" eller start/slut. */
export function durationMonths(a: Pick<Assignment, "duration" | "start" | "end">): number | null {
  const d = a.duration ?? "";
  const nums = [...d.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", ".")));
  if (nums.length) {
    const n = nums.reduce((s, x) => s + x, 0) / nums.length;
    if (/år|year/i.test(d)) return Math.round(n * 12 * 10) / 10;
    if (/veck|week/i.test(d)) return Math.round((n / 4.33) * 10) / 10;
    if (/mån|month/i.test(d)) return n;
  }
  if (a.start && a.end) {
    const ms = Date.parse(a.end) - Date.parse(a.start);
    if (ms > 0 && ms < 10 * 365 * 86400000) return Math.round((ms / (30.44 * 86400000)) * 10) / 10;
  }
  return null;
}

/** Omfattning i procent ur "100 %", "40 tim/vecka", "Heltid"; null om okänt. */
export function extentPct(extent: string | undefined): number | null {
  const e = extent ?? "";
  const pct = e.match(/(\d{1,3})\s*%/);
  if (pct) return Math.min(100, Number(pct[1]));
  const hrs = e.match(/(\d{1,2})\s*(tim|h\b|timmar|hours)/i);
  if (hrs) return Math.min(100, Math.round((Number(hrs[1]) / 40) * 100));
  if (/heltid|full[- ]?time/i.test(e)) return 100;
  if (/deltid|part[- ]?time/i.test(e)) return 50;
  return null;
}

/** Allt historiken sparar om ett uppdrag utöver källans egna fält. */
export function classify(a: Assignment) {
  return {
    categories: categorize(a),
    region: regionOf(a),
    workMode: workModeOf(a),
    seniority: seniorityOf(a),
    rateSek: rateSek(a.rate),
    durationMonths: durationMonths(a),
    extentPct: extentPct(a.extent),
  };
}
