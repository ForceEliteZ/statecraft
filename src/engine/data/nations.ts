import type { AgencyDef, Era, NationDef, PlayableId } from "../types";

export const PLAYABLE_IDS: PlayableId[] = ["usa", "gbr", "rus", "can", "chn", "deu"];

const A = (
  id: string,
  name: string,
  short: string,
  role: AgencyDef["role"],
): AgencyDef => ({ id, name, short, role });

function agenciesFor(era: Era, id: string): AgencyDef[] {
  const cold = era === "coldwar";
  switch (id) {
    case "usa":
      return [
        A("cia", "Central Intelligence Agency", "CIA", "foreign_intel"),
        A("fbi", "Federal Bureau of Investigation", "FBI", "domestic_intel"),
        A("nsa", "National Security Agency", "NSA", "signals"),
        A("fema", cold ? "Office of Civil Defense" : "Federal Emergency Management Agency", cold ? "OCD" : "FEMA", "civil"),
        A("dod", "Department of Defense", "DoD", "military"),
        A("treasury", "Treasury and Federal Reserve", "Treasury", "finance"),
        A("state", "Department of State", "State", "diplomacy"),
      ];
    case "gbr":
      return [
        A("mi6", "Secret Intelligence Service", "MI6", "foreign_intel"),
        A("mi5", "Security Service", "MI5", "domestic_intel"),
        A("gchq", "Government Communications Headquarters", "GCHQ", "signals"),
        A("cobra", cold ? "Civil Defence Staff" : "COBRA Civil Contingencies", cold ? "CD" : "COBRA", "civil"),
        A("mod", "Ministry of Defence", "MoD", "military"),
        A("hmt", "HM Treasury", "HMT", "finance"),
      ];
    case "rus":
      return cold
        ? [
            A("kgb", "Committee for State Security", "KGB", "foreign_intel"),
            A("gru", "Main Intelligence Directorate", "GRU", "military"),
            A("civil", "Civil Defense Troops", "GO", "civil"),
            A("mod", "Ministry of Defense", "MoD", "military"),
            A("gosbank", "State Bank", "Gosbank", "finance"),
          ]
        : [
            A("svr", "Foreign Intelligence Service", "SVR", "foreign_intel"),
            A("fsb", "Federal Security Service", "FSB", "domestic_intel"),
            A("gru", "Main Directorate of the General Staff", "GRU", "military"),
            A("emercom", "Ministry of Emergency Situations", "EMERCOM", "civil"),
            A("mod", "Ministry of Defense", "MoD", "military"),
            A("cbr", "Central Bank of Russia", "CBR", "finance"),
          ];
    case "can":
      return cold
        ? [
            A("rcmpss", "RCMP Security Service", "RCMP-SS", "foreign_intel"),
            A("cbnrc", "Communications Branch", "CBNRC", "signals"),
            A("rcmp", "Royal Canadian Mounted Police", "RCMP", "police"),
            A("emo", "Emergency Measures Organization", "EMO", "civil"),
            A("caf", "Canadian Armed Forces", "CAF", "military"),
            A("fin", "Department of Finance", "Finance", "finance"),
          ]
        : [
            A("csis", "Canadian Security Intelligence Service", "CSIS", "foreign_intel"),
            A("cse", "Communications Security Establishment", "CSE", "signals"),
            A("rcmp", "Royal Canadian Mounted Police", "RCMP", "police"),
            A("ps", "Public Safety Canada", "PS", "civil"),
            A("caf", "Canadian Armed Forces", "CAF", "military"),
            A("fin", "Department of Finance", "Finance", "finance"),
          ];
    case "chn":
      return [
        A("mss", cold ? "Central Investigation Department" : "Ministry of State Security", cold ? "CID" : "MSS", "foreign_intel"),
        A("pla2", "PLA Strategic Intelligence", "PLA-SI", "military"),
        A("mem", cold ? "Civil Air Defense Office" : "Ministry of Emergency Management", cold ? "CAD" : "MEM", "civil"),
        A("pla", "People's Liberation Army", "PLA", "military"),
        A("pboc", "People's Bank of China", "PBOC", "finance"),
        A("fm", "Foreign Ministry", "MFA", "diplomacy"),
      ];
    case "deu":
      return [
        A("bnd", "Federal Intelligence Service", "BND", "foreign_intel"),
        A("bfv", "Federal Office for the Protection of the Constitution", "BfV", "domestic_intel"),
        A("thw", cold ? "Technical Relief and Civil Protection" : "THW / BBK Civil Protection", "THW", "civil"),
        A("bw", "Bundeswehr", "Bw", "military"),
        A("bmf", "Federal Ministry of Finance", "BMF", "finance"),
      ];
    default:
      return [
        A("intel", "National Intelligence Service", "NIS", "foreign_intel"),
        A("civil", "Civil Protection Authority", "CPA", "civil"),
        A("mod", "Defense Ministry", "MoD", "military"),
      ];
  }
}

type Seed = {
  id: string;
  iso: string[];
  coldName: string;
  modernName: string;
  coldShort: string;
  modernShort: string;
  playable?: boolean;
  region: string;
  capital: string;
  lon: number;
  lat: number;
  coldGov: string;
  modernGov: string;
  coldBloc: string;
  modernBloc: string;
  coldNuclear?: boolean;
  modernNuclear?: boolean;
  major?: boolean;
  coldStart?: Partial<NationDef["start"]>;
  modernStart?: Partial<NationDef["start"]>;
};

const BASE: NationDef["start"] = {
  stability: 58,
  economy: 52,
  approval: 54,
  treasury: 140,
  military: 42,
  legislativeSupport: 52,
  institutionalIndependence: 55,
  civilLiberties: 50,
};

export function governmentStartProfile(government: string): {
  civilLiberties: number;
  institutionalIndependence: number;
} {
  const gov = government.toLowerCase();
  if (gov.includes("single-party") || gov.includes("politburo") || gov.includes("soviet republic") || gov.includes("communist")) {
    return { civilLiberties: 16, institutionalIndependence: 16 };
  }
  if (gov.includes("military") || gov.includes("junta")) {
    return { civilLiberties: 24, institutionalIndependence: 22 };
  }
  if (gov.includes("absolute monarchy") || gov.includes("theocratic") || gov.includes("authoritarian")) {
    return { civilLiberties: 22, institutionalIndependence: 18 };
  }
  if (gov === "monarchy" || (gov.includes("monarchy") && !gov.includes("parliamentary") && !gov.includes("federation"))) {
    return { civilLiberties: 28, institutionalIndependence: 26 };
  }
  if (gov.includes("dominant-party") || gov.includes("guided democracy") || gov.includes("minority")) {
    return { civilLiberties: 32, institutionalIndependence: 30 };
  }
  if (gov.includes("parliamentary") || gov.includes("republic") || gov.includes("federation") || gov.includes("presidential")) {
    return { civilLiberties: 68, institutionalIndependence: 66 };
  }
  return { civilLiberties: 46, institutionalIndependence: 44 };
}

const SEEDS: Seed[] = [
  {
    id: "usa",
    iso: ["840"],
    coldName: "United States",
    modernName: "United States",
    coldShort: "USA",
    modernShort: "USA",
    playable: true,
    region: "North America",
    capital: "Washington",
    lon: -77.04,
    lat: 38.91,
    coldGov: "Presidential republic",
    modernGov: "Presidential republic",
    coldBloc: "NATO",
    modernBloc: "NATO",
    coldNuclear: true,
    modernNuclear: true,
    major: true,
    coldStart: { stability: 68, economy: 78, approval: 62, treasury: 420, military: 92, legislativeSupport: 58, institutionalIndependence: 78, civilLiberties: 74 },
    modernStart: { stability: 61, economy: 74, approval: 48, treasury: 380, military: 93, legislativeSupport: 46, institutionalIndependence: 72, civilLiberties: 70 },
  },
  {
    id: "gbr",
    iso: ["826"],
    coldName: "United Kingdom",
    modernName: "United Kingdom",
    coldShort: "UK",
    modernShort: "UK",
    playable: true,
    region: "Europe",
    capital: "London",
    lon: -0.13,
    lat: 51.51,
    coldGov: "Parliamentary monarchy",
    modernGov: "Parliamentary monarchy",
    coldBloc: "NATO",
    modernBloc: "NATO",
    coldNuclear: true,
    modernNuclear: true,
    major: true,
    coldStart: { stability: 66, economy: 64, approval: 55, treasury: 240, military: 72, legislativeSupport: 54, institutionalIndependence: 76, civilLiberties: 72 },
    modernStart: { stability: 60, economy: 66, approval: 44, treasury: 220, military: 62, legislativeSupport: 48, institutionalIndependence: 74, civilLiberties: 71 },
  },
  {
    id: "irl",
    iso: ["372"],
    coldName: "Ireland",
    modernName: "Ireland",
    coldShort: "Ireland",
    modernShort: "Ireland",
    region: "Europe",
    capital: "Dublin",
    lon: -6.26,
    lat: 53.35,
    coldGov: "Parliamentary republic",
    modernGov: "Parliamentary republic",
    coldBloc: "Neutral",
    modernBloc: "Neutral",
    coldStart: { stability: 64, economy: 46, military: 28, civilLiberties: 70 },
    modernStart: { stability: 68, economy: 70, military: 26, civilLiberties: 76 },
  },
  {
    id: "rus",
    iso: ["643"],
    coldName: "Soviet Union",
    modernName: "Russian Federation",
    coldShort: "USSR",
    modernShort: "Russia",
    playable: true,
    region: "Eurasia",
    capital: "Moscow",
    lon: 37.62,
    lat: 55.76,
    coldGov: "Politburo / Central Committee",
    modernGov: "Semi-presidential federation",
    coldBloc: "Warsaw Pact",
    modernBloc: "Independent",
    coldNuclear: true,
    modernNuclear: true,
    major: true,
    coldStart: { stability: 64, economy: 58, approval: 60, treasury: 260, military: 94, legislativeSupport: 72, institutionalIndependence: 22, civilLiberties: 18 },
    modernStart: { stability: 57, economy: 54, approval: 58, treasury: 210, military: 84, legislativeSupport: 64, institutionalIndependence: 28, civilLiberties: 26 },
  },
  {
    id: "can",
    iso: ["124"],
    coldName: "Canada",
    modernName: "Canada",
    coldShort: "Canada",
    modernShort: "Canada",
    playable: true,
    region: "North America",
    capital: "Ottawa",
    lon: -75.7,
    lat: 45.42,
    coldGov: "Parliamentary federation",
    modernGov: "Parliamentary federation",
    coldBloc: "NATO",
    modernBloc: "NATO",
    major: true,
    coldStart: { stability: 74, economy: 66, approval: 60, treasury: 180, military: 42, legislativeSupport: 56, institutionalIndependence: 80, civilLiberties: 78 },
    modernStart: { stability: 70, economy: 68, approval: 51, treasury: 190, military: 44, legislativeSupport: 50, institutionalIndependence: 79, civilLiberties: 77 },
  },
  {
    id: "chn",
    iso: ["156"],
    coldName: "People's Republic of China",
    modernName: "People's Republic of China",
    coldShort: "PRC",
    modernShort: "PRC",
    playable: true,
    region: "East Asia",
    capital: "Beijing",
    lon: 116.4,
    lat: 39.9,
    coldGov: "Single-party state",
    modernGov: "Single-party state",
    coldBloc: "Independent communist",
    modernBloc: "Independent",
    modernNuclear: true,
    major: true,
    coldStart: { stability: 52, economy: 38, approval: 57, treasury: 120, military: 60, legislativeSupport: 74, institutionalIndependence: 18, civilLiberties: 16 },
    modernStart: { stability: 66, economy: 80, approval: 61, treasury: 400, military: 86, legislativeSupport: 76, institutionalIndependence: 20, civilLiberties: 22 },
  },
  {
    id: "deu",
    iso: ["276"],
    coldName: "West Germany",
    modernName: "Germany",
    coldShort: "FRG",
    modernShort: "Germany",
    playable: true,
    region: "Europe",
    capital: "Bonn",
    lon: 7.1,
    lat: 50.73,
    coldGov: "Parliamentary federation",
    modernGov: "Parliamentary federation",
    coldBloc: "NATO",
    modernBloc: "NATO",
    major: true,
    coldStart: { stability: 70, economy: 72, approval: 58, treasury: 230, military: 66, legislativeSupport: 55, institutionalIndependence: 77, civilLiberties: 73 },
    modernStart: { stability: 67, economy: 76, approval: 47, treasury: 280, military: 52, legislativeSupport: 49, institutionalIndependence: 78, civilLiberties: 76 },
  },
  { id: "fra", iso: ["250"], coldName: "France", modernName: "France", coldShort: "France", modernShort: "France", region: "Europe", capital: "Paris", lon: 2.35, lat: 48.86, coldGov: "Semi-presidential republic", modernGov: "Semi-presidential republic", coldBloc: "NATO", modernBloc: "NATO", coldNuclear: true, modernNuclear: true, major: true, coldStart: { economy: 66, military: 64, stability: 62 }, modernStart: { economy: 70, military: 64, stability: 58 } },
  { id: "ita", iso: ["380"], coldName: "Italy", modernName: "Italy", coldShort: "Italy", modernShort: "Italy", region: "Europe", capital: "Rome", lon: 12.5, lat: 41.9, coldGov: "Parliamentary republic", modernGov: "Parliamentary republic", coldBloc: "NATO", modernBloc: "NATO", coldStart: { economy: 58, stability: 54, military: 46 }, modernStart: { economy: 60, stability: 55, military: 44 } },
  { id: "jpn", iso: ["392"], coldName: "Japan", modernName: "Japan", coldShort: "Japan", modernShort: "Japan", region: "East Asia", capital: "Tokyo", lon: 139.69, lat: 35.69, coldGov: "Parliamentary monarchy", modernGov: "Parliamentary monarchy", coldBloc: "Western aligned", modernBloc: "Western aligned", major: true, coldStart: { economy: 70, stability: 68, military: 40 }, modernStart: { economy: 72, stability: 70, military: 48 } },
  { id: "kor", iso: ["410"], coldName: "South Korea", modernName: "South Korea", coldShort: "ROK", modernShort: "ROK", region: "East Asia", capital: "Seoul", lon: 126.98, lat: 37.57, coldGov: "Military-backed republic", modernGov: "Presidential republic", coldBloc: "Western aligned", modernBloc: "Western aligned", coldStart: { economy: 36, stability: 48, military: 50 }, modernStart: { economy: 70, stability: 64, military: 62 } },
  { id: "prk", iso: ["408"], coldName: "North Korea", modernName: "North Korea", coldShort: "DPRK", modernShort: "DPRK", region: "East Asia", capital: "Pyongyang", lon: 125.76, lat: 39.04, coldGov: "Single-party state", modernGov: "Single-party state", coldBloc: "Communist aligned", modernBloc: "Independent", modernNuclear: true, coldStart: { economy: 28, stability: 60, military: 55, civilLiberties: 10, institutionalIndependence: 12 }, modernStart: { economy: 24, stability: 62, military: 58, civilLiberties: 8, institutionalIndependence: 10 } },
  { id: "cub", iso: ["192"], coldName: "Cuba", modernName: "Cuba", coldShort: "Cuba", modernShort: "Cuba", region: "Caribbean", capital: "Havana", lon: -82.37, lat: 23.11, coldGov: "Single-party state", modernGov: "Single-party state", coldBloc: "Warsaw aligned", modernBloc: "Independent", coldStart: { economy: 34, stability: 55, military: 40 }, modernStart: { economy: 32, stability: 52, military: 28 } },
  { id: "pol", iso: ["616"], coldName: "Poland", modernName: "Poland", coldShort: "Poland", modernShort: "Poland", region: "Europe", capital: "Warsaw", lon: 21.01, lat: 52.23, coldGov: "Single-party state", modernGov: "Parliamentary republic", coldBloc: "Warsaw Pact", modernBloc: "NATO", coldStart: { economy: 40, stability: 50, military: 48 }, modernStart: { economy: 62, stability: 60, military: 52 } },
  { id: "cze", iso: ["203", "703"], coldName: "Czechoslovakia", modernName: "Czechia", coldShort: "CSSR", modernShort: "Czechia", region: "Europe", capital: "Prague", lon: 14.44, lat: 50.08, coldGov: "Single-party state", modernGov: "Parliamentary republic", coldBloc: "Warsaw Pact", modernBloc: "NATO", coldStart: { economy: 46, stability: 52, military: 44 }, modernStart: { economy: 64, stability: 66, military: 36 } },
  { id: "hun", iso: ["348"], coldName: "Hungary", modernName: "Hungary", coldShort: "Hungary", modernShort: "Hungary", region: "Europe", capital: "Budapest", lon: 19.04, lat: 47.5, coldGov: "Single-party state", modernGov: "Parliamentary republic", coldBloc: "Warsaw Pact", modernBloc: "NATO", coldStart: { economy: 42, stability: 50, military: 36 }, modernStart: { economy: 56, stability: 54, military: 34 } },
  { id: "yug", iso: ["688", "191", "070", "705", "807", "499"], coldName: "Yugoslavia", modernName: "Serbia", coldShort: "Yugoslavia", modernShort: "Serbia", region: "Europe", capital: "Belgrade", lon: 20.46, lat: 44.82, coldGov: "Single-party federation", modernGov: "Parliamentary republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 44, stability: 56, military: 46 }, modernStart: { economy: 48, stability: 52, military: 38 } },
  { id: "ind", iso: ["356"], coldName: "India", modernName: "India", coldShort: "India", modernShort: "India", region: "South Asia", capital: "New Delhi", lon: 77.21, lat: 28.61, coldGov: "Parliamentary republic", modernGov: "Parliamentary republic", coldBloc: "Non-Aligned", modernBloc: "Independent", modernNuclear: true, major: true, coldStart: { economy: 34, stability: 52, military: 48 }, modernStart: { economy: 64, stability: 58, military: 70 } },
  { id: "pak", iso: ["586"], coldName: "Pakistan", modernName: "Pakistan", coldShort: "Pakistan", modernShort: "Pakistan", region: "South Asia", capital: "Islamabad", lon: 73.05, lat: 33.68, coldGov: "Military-backed republic", modernGov: "Parliamentary republic", coldBloc: "Western aligned", modernBloc: "Independent", modernNuclear: true, coldStart: { economy: 32, stability: 46, military: 48 }, modernStart: { economy: 40, stability: 42, military: 56 } },
  { id: "egy", iso: ["818"], coldName: "Egypt", modernName: "Egypt", coldShort: "Egypt", modernShort: "Egypt", region: "Middle East", capital: "Cairo", lon: 31.24, lat: 30.04, coldGov: "Presidential republic", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 36, stability: 50, military: 46 }, modernStart: { economy: 44, stability: 48, military: 50 } },
  { id: "isr", iso: ["376"], coldName: "Israel", modernName: "Israel", coldShort: "Israel", modernShort: "Israel", region: "Middle East", capital: "Jerusalem", lon: 35.22, lat: 31.77, coldGov: "Parliamentary republic", modernGov: "Parliamentary republic", coldBloc: "Western aligned", modernBloc: "Western aligned", modernNuclear: true, coldStart: { economy: 48, stability: 54, military: 58 }, modernStart: { economy: 68, stability: 52, military: 70 } },
  { id: "irn", iso: ["364"], coldName: "Iran", modernName: "Iran", coldShort: "Iran", modernShort: "Iran", region: "Middle East", capital: "Tehran", lon: 51.39, lat: 35.69, coldGov: "Monarchy", modernGov: "Theocratic republic", coldBloc: "Western aligned", modernBloc: "Independent", coldStart: { economy: 42, stability: 50, military: 40 }, modernStart: { economy: 42, stability: 46, military: 54 } },
  { id: "tur", iso: ["792"], coldName: "Turkey", modernName: "Turkey", coldShort: "Turkey", modernShort: "Turkey", region: "Middle East", capital: "Ankara", lon: 32.86, lat: 39.93, coldGov: "Parliamentary republic", modernGov: "Presidential republic", coldBloc: "NATO", modernBloc: "NATO", coldStart: { economy: 40, stability: 50, military: 52 }, modernStart: { economy: 54, stability: 50, military: 60 } },
  { id: "grc", iso: ["300"], coldName: "Greece", modernName: "Greece", coldShort: "Greece", modernShort: "Greece", region: "Europe", capital: "Athens", lon: 23.73, lat: 37.98, coldGov: "Parliamentary monarchy", modernGov: "Parliamentary republic", coldBloc: "NATO", modernBloc: "NATO", coldStart: { economy: 42, stability: 48, military: 40 }, modernStart: { economy: 52, stability: 56, military: 38 } },
  { id: "esp", iso: ["724"], coldName: "Spain", modernName: "Spain", coldShort: "Spain", modernShort: "Spain", region: "Europe", capital: "Madrid", lon: -3.7, lat: 40.42, coldGov: "Authoritarian monarchy-state", modernGov: "Parliamentary monarchy", coldBloc: "Western aligned", modernBloc: "NATO", coldStart: { economy: 44, stability: 58, military: 42, civilLiberties: 28 }, modernStart: { economy: 62, stability: 58, military: 44 } },
  { id: "aus", iso: ["036"], coldName: "Australia", modernName: "Australia", coldShort: "Australia", modernShort: "Australia", region: "Oceania", capital: "Canberra", lon: 149.13, lat: -35.28, coldGov: "Parliamentary monarchy", modernGov: "Parliamentary monarchy", coldBloc: "Western aligned", modernBloc: "Western aligned", coldStart: { economy: 64, stability: 72, military: 42 }, modernStart: { economy: 70, stability: 70, military: 44 } },
  { id: "bra", iso: ["076"], coldName: "Brazil", modernName: "Brazil", coldShort: "Brazil", modernShort: "Brazil", region: "South America", capital: "Brasilia", lon: -47.88, lat: -15.79, coldGov: "Presidential republic", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", major: true, coldStart: { economy: 46, stability: 48, military: 42 }, modernStart: { economy: 56, stability: 52, military: 46 } },
  { id: "arg", iso: ["032"], coldName: "Argentina", modernName: "Argentina", coldShort: "Argentina", modernShort: "Argentina", region: "South America", capital: "Buenos Aires", lon: -58.38, lat: -34.6, coldGov: "Presidential republic", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 48, stability: 44, military: 40 }, modernStart: { economy: 42, stability: 46, military: 34 } },
  { id: "mex", iso: ["484"], coldName: "Mexico", modernName: "Mexico", coldShort: "Mexico", modernShort: "Mexico", region: "North America", capital: "Mexico City", lon: -99.13, lat: 19.43, coldGov: "Dominant-party republic", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 44, stability: 56, military: 32 }, modernStart: { economy: 54, stability: 48, military: 36 } },
  { id: "zaf", iso: ["710"], coldName: "South Africa", modernName: "South Africa", coldShort: "S. Africa", modernShort: "S. Africa", region: "Africa", capital: "Pretoria", lon: 28.19, lat: -25.75, coldGov: "Minority parliamentary state", modernGov: "Parliamentary republic", coldBloc: "Western aligned", modernBloc: "Independent", coldStart: { economy: 50, stability: 42, military: 44, civilLiberties: 24 }, modernStart: { economy: 48, stability: 46, military: 38 } },
  { id: "vnm", iso: ["704"], coldName: "North Vietnam", modernName: "Vietnam", coldShort: "DRV", modernShort: "Vietnam", region: "Southeast Asia", capital: "Hanoi", lon: 105.85, lat: 21.03, coldGov: "Single-party state", modernGov: "Single-party state", coldBloc: "Communist aligned", modernBloc: "Independent", coldStart: { economy: 26, stability: 54, military: 50 }, modernStart: { economy: 52, stability: 62, military: 44 } },
  { id: "idn", iso: ["360"], coldName: "Indonesia", modernName: "Indonesia", coldShort: "Indonesia", modernShort: "Indonesia", region: "Southeast Asia", capital: "Jakarta", lon: 106.85, lat: -6.21, coldGov: "Guided democracy", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 30, stability: 44, military: 40 }, modernStart: { economy: 54, stability: 56, military: 42 } },
  { id: "swe", iso: ["752"], coldName: "Sweden", modernName: "Sweden", coldShort: "Sweden", modernShort: "Sweden", region: "Europe", capital: "Stockholm", lon: 18.07, lat: 59.33, coldGov: "Parliamentary monarchy", modernGov: "Parliamentary monarchy", coldBloc: "Neutral", modernBloc: "NATO", coldStart: { economy: 68, stability: 76, military: 40 }, modernStart: { economy: 72, stability: 74, military: 38 } },
  { id: "fin", iso: ["246"], coldName: "Finland", modernName: "Finland", coldShort: "Finland", modernShort: "Finland", region: "Europe", capital: "Helsinki", lon: 24.94, lat: 60.17, coldGov: "Parliamentary republic", modernGov: "Parliamentary republic", coldBloc: "Neutral", modernBloc: "NATO", coldStart: { economy: 56, stability: 70, military: 34 }, modernStart: { economy: 68, stability: 76, military: 40 } },
  { id: "twn", iso: ["158"], coldName: "Republic of China", modernName: "Taiwan", coldShort: "ROC", modernShort: "Taiwan", region: "East Asia", capital: "Taipei", lon: 121.57, lat: 25.03, coldGov: "Single-party republic", modernGov: "Presidential republic", coldBloc: "Western aligned", modernBloc: "Independent", coldStart: { economy: 40, stability: 58, military: 48 }, modernStart: { economy: 72, stability: 64, military: 52 } },
  { id: "phl", iso: ["608"], coldName: "Philippines", modernName: "Philippines", coldShort: "Philippines", modernShort: "Philippines", region: "Southeast Asia", capital: "Manila", lon: 120.98, lat: 14.6, coldGov: "Presidential republic", modernGov: "Presidential republic", coldBloc: "Western aligned", modernBloc: "Western aligned", coldStart: { economy: 34, stability: 48, military: 30 }, modernStart: { economy: 48, stability: 50, military: 34 } },
  { id: "sau", iso: ["682"], coldName: "Saudi Arabia", modernName: "Saudi Arabia", coldShort: "Saudi", modernShort: "Saudi", region: "Middle East", capital: "Riyadh", lon: 46.68, lat: 24.71, coldGov: "Absolute monarchy", modernGov: "Absolute monarchy", coldBloc: "Western aligned", modernBloc: "Independent", coldStart: { economy: 46, stability: 60, military: 32 }, modernStart: { economy: 66, stability: 62, military: 48 } },
  { id: "irq", iso: ["368"], coldName: "Iraq", modernName: "Iraq", coldShort: "Iraq", modernShort: "Iraq", region: "Middle East", capital: "Baghdad", lon: 44.37, lat: 33.31, coldGov: "Military republic", modernGov: "Parliamentary republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 36, stability: 40, military: 44 }, modernStart: { economy: 40, stability: 38, military: 40 } },
  { id: "syr", iso: ["760"], coldName: "Syria", modernName: "Syria", coldShort: "Syria", modernShort: "Syria", region: "Middle East", capital: "Damascus", lon: 36.28, lat: 33.51, coldGov: "Single-party republic", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 32, stability: 42, military: 40 }, modernStart: { economy: 28, stability: 30, military: 36 } },
  { id: "afg", iso: ["004"], coldName: "Afghanistan", modernName: "Afghanistan", coldShort: "Afghanistan", modernShort: "Afghanistan", region: "South Asia", capital: "Kabul", lon: 69.17, lat: 34.53, coldGov: "Monarchy", modernGov: "Theocratic state", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 22, stability: 40, military: 28 }, modernStart: { economy: 18, stability: 28, military: 30 } },
  { id: "dza", iso: ["012"], coldName: "Algeria", modernName: "Algeria", coldShort: "Algeria", modernShort: "Algeria", region: "Africa", capital: "Algiers", lon: 3.06, lat: 36.75, coldGov: "Single-party republic", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 32, stability: 46, military: 34 }, modernStart: { economy: 44, stability: 50, military: 40 } },
  { id: "nld", iso: ["528"], coldName: "Netherlands", modernName: "Netherlands", coldShort: "Netherlands", modernShort: "Netherlands", region: "Europe", capital: "Amsterdam", lon: 4.9, lat: 52.37, coldGov: "Parliamentary monarchy", modernGov: "Parliamentary monarchy", coldBloc: "NATO", modernBloc: "NATO", coldStart: { economy: 66, stability: 74, military: 36 }, modernStart: { economy: 72, stability: 72, military: 34 } },
  { id: "nor", iso: ["578"], coldName: "Norway", modernName: "Norway", coldShort: "Norway", modernShort: "Norway", region: "Europe", capital: "Oslo", lon: 10.75, lat: 59.91, coldGov: "Parliamentary monarchy", modernGov: "Parliamentary monarchy", coldBloc: "NATO", modernBloc: "NATO", coldStart: { economy: 64, stability: 78, military: 34 }, modernStart: { economy: 78, stability: 80, military: 36 } },
  { id: "rou", iso: ["642"], coldName: "Romania", modernName: "Romania", coldShort: "Romania", modernShort: "Romania", region: "Europe", capital: "Bucharest", lon: 26.1, lat: 44.43, coldGov: "Single-party state", modernGov: "Semi-presidential republic", coldBloc: "Warsaw Pact", modernBloc: "NATO", coldStart: { economy: 38, stability: 52, military: 40 }, modernStart: { economy: 54, stability: 56, military: 38 } },
  { id: "bgr", iso: ["100"], coldName: "Bulgaria", modernName: "Bulgaria", coldShort: "Bulgaria", modernShort: "Bulgaria", region: "Europe", capital: "Sofia", lon: 23.32, lat: 42.7, coldGov: "Single-party state", modernGov: "Parliamentary republic", coldBloc: "Warsaw Pact", modernBloc: "NATO", coldStart: { economy: 36, stability: 54, military: 34 }, modernStart: { economy: 50, stability: 54, military: 30 } },
  { id: "ddr", iso: [], coldName: "East Germany", modernName: "East Germany", coldShort: "GDR", modernShort: "GDR", region: "Europe", capital: "East Berlin", lon: 13.4, lat: 52.52, coldGov: "Single-party state", modernGov: "Single-party state", coldBloc: "Warsaw Pact", modernBloc: "Warsaw Pact", coldStart: { economy: 48, stability: 50, military: 46, civilLiberties: 16, institutionalIndependence: 14 } },
  { id: "vnm_s", iso: [], coldName: "South Vietnam", modernName: "South Vietnam", coldShort: "RVN", modernShort: "RVN", region: "Southeast Asia", capital: "Saigon", lon: 106.7, lat: 10.82, coldGov: "Military-backed republic", modernGov: "Military-backed republic", coldBloc: "Western aligned", modernBloc: "Western aligned", coldStart: { economy: 30, stability: 36, military: 42 } },
  { id: "ukr", iso: ["804"], coldName: "Ukraine", modernName: "Ukraine", coldShort: "Ukraine", modernShort: "Ukraine", region: "Europe", capital: "Kyiv", lon: 30.52, lat: 50.45, coldGov: "Soviet republic", modernGov: "Semi-presidential republic", coldBloc: "Warsaw Pact", modernBloc: "Independent", modernStart: { economy: 42, stability: 40, military: 58 } },
  { id: "nga", iso: ["566"], coldName: "Nigeria", modernName: "Nigeria", coldShort: "Nigeria", modernShort: "Nigeria", region: "Africa", capital: "Abuja", lon: 7.5, lat: 9.06, coldGov: "Parliamentary federation", modernGov: "Presidential federation", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 30, stability: 42, military: 28 }, modernStart: { economy: 40, stability: 40, military: 36 } },
  { id: "ven", iso: ["862"], coldName: "Venezuela", modernName: "Venezuela", coldShort: "Venezuela", modernShort: "Venezuela", region: "South America", capital: "Caracas", lon: -66.9, lat: 10.48, coldGov: "Presidential republic", modernGov: "Presidential republic", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 48, stability: 50, military: 30 }, modernStart: { economy: 32, stability: 36, military: 34 } },
  { id: "are", iso: ["784"], coldName: "United Arab Emirates", modernName: "United Arab Emirates", coldShort: "UAE", modernShort: "UAE", region: "Middle East", capital: "Abu Dhabi", lon: 54.37, lat: 24.45, coldGov: "Federation of monarchies", modernGov: "Federation of monarchies", coldBloc: "Western aligned", modernBloc: "Independent", modernStart: { economy: 74, stability: 70, military: 40 } },
  { id: "tha", iso: ["764"], coldName: "Thailand", modernName: "Thailand", coldShort: "Thailand", modernShort: "Thailand", region: "Southeast Asia", capital: "Bangkok", lon: 100.5, lat: 13.76, coldGov: "Military-backed monarchy", modernGov: "Parliamentary monarchy", coldBloc: "Western aligned", modernBloc: "Independent", coldStart: { economy: 34, stability: 50, military: 36 }, modernStart: { economy: 52, stability: 52, military: 40 } },
  { id: "eth", iso: ["231"], coldName: "Ethiopia", modernName: "Ethiopia", coldShort: "Ethiopia", modernShort: "Ethiopia", region: "Africa", capital: "Addis Ababa", lon: 38.76, lat: 9.03, coldGov: "Monarchy", modernGov: "Parliamentary federation", coldBloc: "Non-Aligned", modernBloc: "Independent", coldStart: { economy: 22, stability: 44, military: 30 }, modernStart: { economy: 34, stability: 38, military: 36 } },
  { id: "col", iso: ["170"], coldName: "Colombia", modernName: "Colombia", coldShort: "Colombia", modernShort: "Colombia", region: "South America", capital: "Bogota", lon: -74.07, lat: 4.71, coldGov: "Presidential republic", modernGov: "Presidential republic", coldBloc: "Western aligned", modernBloc: "Western aligned", coldStart: { economy: 38, stability: 42, military: 34 }, modernStart: { economy: 50, stability: 48, military: 40 } },
  { id: "kaz", iso: ["398"], coldName: "Kazakhstan", modernName: "Kazakhstan", coldShort: "Kazakhstan", modernShort: "Kazakhstan", region: "Central Asia", capital: "Astana", lon: 71.43, lat: 51.13, coldGov: "Soviet republic", modernGov: "Presidential republic", coldBloc: "Warsaw Pact", modernBloc: "Independent", modernStart: { economy: 52, stability: 58, military: 36 } },
  { id: "blr", iso: ["112"], coldName: "Belarus", modernName: "Belarus", coldShort: "Belarus", modernShort: "Belarus", region: "Europe", capital: "Minsk", lon: 27.57, lat: 53.9, coldGov: "Soviet republic", modernGov: "Presidential republic", coldBloc: "Warsaw Pact", modernBloc: "Independent", modernStart: { economy: 44, stability: 54, military: 38 } },
  { id: "svk", iso: ["703"], coldName: "Slovakia", modernName: "Slovakia", coldShort: "Slovakia", modernShort: "Slovakia", region: "Europe", capital: "Bratislava", lon: 17.11, lat: 48.15, coldGov: "Part of Czechoslovakia", modernGov: "Parliamentary republic", coldBloc: "Warsaw Pact", modernBloc: "NATO", modernStart: { economy: 58, stability: 62, military: 28 } },
];

const SOVIET_ISOS = ["804", "112", "233", "428", "440", "498", "268", "051", "031", "398", "860", "795", "417", "762"];

export function sovietRepublicIsos(): string[] {
  return SOVIET_ISOS;
}

function activeInEra(seed: Seed, era: Era): boolean {
  if (era === "coldwar") {
    if (["ukr", "nga", "ven", "are", "tha", "eth", "col", "kaz", "blr", "svk"].includes(seed.id)) {
      return ["nga", "ven", "tha", "eth", "col"].includes(seed.id);
    }
    return true;
  }
  if (seed.id === "ddr" || seed.id === "vnm_s") return false;
  return true;
}

function buildNationDefs(era: Era): NationDef[] {
  return SEEDS.filter((seed) => activeInEra(seed, era)).map((seed) => {
    const startPatch = era === "coldwar" ? seed.coldStart : seed.modernStart;
    const deuModern = seed.id === "deu" && era === "modern";
    const government = era === "coldwar" ? seed.coldGov : seed.modernGov;
    const profile = governmentStartProfile(government);
    return {
      id: seed.id,
      iso: seed.id === "cze" && era === "modern" ? ["203"] : seed.iso,
      name: era === "coldwar" ? seed.coldName : seed.modernName,
      short: era === "coldwar" ? seed.coldShort : seed.modernShort,
      playable: Boolean(seed.playable),
      region: seed.region,
      capital: deuModern ? "Berlin" : seed.capital,
      lon: deuModern ? 13.4 : seed.lon,
      lat: deuModern ? 52.52 : seed.lat,
      government,
      bloc: era === "coldwar" ? seed.coldBloc : seed.modernBloc,
      nuclear: Boolean(era === "coldwar" ? seed.coldNuclear : seed.modernNuclear),
      major: Boolean(seed.major),
      agencies: agenciesFor(era, seed.id),
      start: {
        ...BASE,
        civilLiberties: profile.civilLiberties,
        institutionalIndependence: profile.institutionalIndependence,
        ...startPatch,
      },
    };
  });
}

// Scenario definitions are static. Simulation values live in state.nations.
const definitions = { coldwar: buildNationDefs("coldwar"), modern: buildNationDefs("modern") };
const catalogs = {
  coldwar: Object.fromEntries(definitions.coldwar.map(n => [n.id, n])),
  modern: Object.fromEntries(definitions.modern.map(n => [n.id, n])),
};

export function getNationDefs(era: Era): NationDef[] {
  return definitions[era];
}

export function nationDefMap(era: Era): Record<string, NationDef> {
  return catalogs[era];
}

export function nationIdForIso(era: Era, iso: string): string | null {
  if (era === "coldwar" && SOVIET_ISOS.includes(iso)) return "rus";
  if (era === "coldwar" && iso === "703") return "cze";
  const defs = getNationDefs(era);
  const hit = defs.find((nation) => nation.iso.includes(iso));
  return hit?.id ?? null;
}

export function flashpointsFor(era: Era): string[] {
  return era === "coldwar"
    ? ["cub", "deu", "ddr", "kor", "prk", "vnm", "vnm_s", "twn"]
    : ["ukr", "twn", "kor", "prk", "isr", "irn", "syr"];
}

export function removalKind(nationId: string, era: Era): RemovalProcessKind {
  if (nationId === "chn" || (nationId === "rus" && era === "coldwar")) return "party_ouster";
  if (nationId === "usa" || (nationId === "rus" && era === "modern")) return "impeachment";
  return "no_confidence";
}

type RemovalProcessKind = "impeachment" | "no_confidence" | "party_ouster";

export function removalLabel(nationId: string, era: Era): string {
  const kind = removalKind(nationId, era);
  if (kind === "impeachment") return nationId === "rus" ? "Impeachment proceedings" : "Impeachment inquiry";
  if (kind === "party_ouster") return era === "coldwar" && nationId === "rus" ? "Politburo ouster vote" : "Leadership ouster vote";
  return "Vote of no confidence";
}

export function electionTermYears(nationId: string, era: Era): number {
  if (nationId === "chn") return 5;
  if (nationId === "usa") return 4;
  if (nationId === "rus" && era === "coldwar") return 5;
  return 4;
}

export function firstElection(era: Era, nationId: string): { year: number; month: number; day: number } {
  if (era === "coldwar") {
    if (nationId === "usa") return { year: 1964, month: 11, day: 3 };
    if (nationId === "gbr") return { year: 1964, month: 10, day: 15 };
    if (nationId === "can") return { year: 1965, month: 11, day: 8 };
    if (nationId === "deu") return { year: 1965, month: 9, day: 19 };
    if (nationId === "chn") return { year: 1966, month: 8, day: 1 };
    return { year: 1966, month: 3, day: 29 };
  }
  if (nationId === "usa") return { year: 2028, month: 11, day: 7 };
  if (nationId === "chn") return { year: 2027, month: 10, day: 18 };
  if (nationId === "rus") return { year: 2030, month: 3, day: 17 };
  if (nationId === "deu") return { year: 2029, month: 9, day: 24 };
  if (nationId === "can") return { year: 2029, month: 10, day: 20 };
  return { year: 2029, month: 5, day: 2 };
}

export function startDate(era: Era): { year: number; month: number; day: number } {
  return era === "coldwar" ? { year: 1962, month: 10, day: 1 } : { year: 2026, month: 1, day: 6 };
}

export function isPlayable(id: string): id is PlayableId {
  return (PLAYABLE_IDS as string[]).includes(id);
}
