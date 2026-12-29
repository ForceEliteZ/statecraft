import { pick, randInt } from "../rng";
import type { Crisis, CrisisOption, GameState, PlayableId } from "../types";
import type { CrisisTemplate } from "./crises";

export const STATES = ("Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming").split("|");

type Kind = "unrest" | "labor" | "disaster" | "services";
type Echo = [region: string, kind: Kind, headline: string, inspiration: string];
interface Region {
  places: string[];
  grievances: string[];
  coldwar: Echo;
  modern: Echo;
}

// Dates identify the historical inspiration. The incidents and outcomes are fictional.
const regions: Record<PlayableId, Region> = {
  usa:{
    places:STATES,
    grievances:["a county courthouse closure","disputed school funding","a state pension freeze","a fight over federal highway land"],
    coldwar:["Michigan","unrest","Rioting spreads after a disputed arrest","Detroit uprising, 1967"],
    modern:["Louisiana","disaster","A hurricane cuts evacuation routes","Hurricane Katrina, 2005"],
  },
  gbr:{
    places:["Yorkshire","South Wales","Kent","Greater London","Scotland","Cornwall","Lancashire"],
    grievances:["rail branch closures","a council rent hike","a dispute over public broadcasting","cuts to rural post offices"],
    coldwar:["Yorkshire","labor","A miners’ walkout threatens winter power","British miners’ strike, 1972"],
    modern:["Somerset","disaster","Floodwater isolates entire villages","Somerset Levels floods, 2014"],
  },
  can:{
    places:["Alberta","British Columbia","Manitoba","Ontario","Quebec","Nova Scotia","Saskatchewan","New Brunswick","Prince Edward Island"],
    grievances:["a dispute over provincial transfers","timber concessions","a grain freight surcharge","provincial language policy"],
    coldwar:["Quebec","unrest","Emergency powers divide the streets","October Crisis, 1970"],
    modern:["Alberta","disaster","A wildfire forces an oil town to evacuate","Fort McMurray wildfire, 2016"],
  },
  deu:{
    places:["Bavaria","Bremen","Hamburg","Hesse","Lower Saxony","North Rhine-Westphalia","Saarland"],
    grievances:["an industrial land sale","a regional rail merger","a fight over municipal tax sharing","apprenticeship cuts"],
    coldwar:["Hamburg","disaster","A storm surge overwhelms the dikes","Hamburg flood, 1962"],
    modern:["Ahr Valley","disaster","Flash floods cut off valley towns","Ahr floods, 2021"],
  },
  rus:{
    places:["Moscow","Rostov","Kazan","Novosibirsk","Omsk","Perm","Samara region"],
    grievances:["a district heating tariff","missing factory wages","a stalled housing allocation","cuts to winter fuel deliveries"],
    coldwar:["Novocherkassk","labor","Food price rises bring factory shifts to a halt","Novocherkassk protests, 1962"],
    modern:["Moscow region","disaster","Heavy smoke closes clinics and schools","Western Russian fires, 2010"],
  },
  chn:{
    places:["Guangdong","Hebei","Henan","Hubei","Sichuan","Shanghai","Yunnan","Jiangsu"],
    grievances:["a village relocation order","unpaid factory bonuses","grain distribution rules","a dispute over irrigation rights"],
    coldwar:["Hebei","disaster","An earthquake destroys local rail connections","Tangshan earthquake, 1976"],
    modern:["Henan","disaster","Record rain floods underground stations","Henan floods, 2021"],
  },
};

function generate(s: GameState, c: Crisis, category: Kind | "echo") {
  const region = regions[c.nationId as PlayableId];
  const echo = category === "echo" ? region[s.era] : undefined;
  const kind = echo?.[1] ?? category;
  const place = echo?.[0] ?? pick(s,region.places);
  const grievance = pick(s,region.grievances);
  const violence = kind === "unrest" && (echo?.[0] === "Michigan" || randInt(s,1,3) === 1);
  const emergency = violence || kind === "disaster";
  const headline = echo?.[2] ?? (kind === "unrest" ? (violence ? "Riots break out" : "A march fills the square")
    : kind === "labor" ? pick(s,["Transport crews walk out","Municipal workers strike","Factory gates close"])
    : kind === "disaster" ? pick(s,["A reservoir wall cracks","Storms cut the power grid","A landslide buries a road"])
    : pick(s,["Emergency rooms run out of beds","Drinking water fails inspection","A school roof collapses"]));
  c.region = place;
  c.civilian = true;
  c.title = place + " · " + headline;
  c.severity = emergency ? 5 : kind === "services" ? 4 : 3;
  c.daysLeft = randInt(s,7,12) - (emergency ? 3 : 0);
  const dispute = kind === "labor" || kind === "unrest";
  const local = c.nationId === "usa" ? "The governor asks for " : "Regional leaders ask for ";
  c.body = (echo ? "Alternate history inspired by the " + echo[3] + ". " : "")
    + (dispute && !echo ? "The dispute began over " + grievance + ". " : "")
    + (violence ? "Shops are burning and ambulance access is blocked. " : kind === "unrest" ? "Observers report a peaceful crowd. " : "")
    + local + (emergency ? "emergency assistance." : dispute ? "a civilian settlement." : "emergency repair funds.");
  const cost = randInt(s,8,14);
  const service: CrisisOption = {
    id:"services",label:dispute ? "Fund local services" : "Release emergency funds",
    detail:dispute ? "Keep clinics and public transport open while talks continue." : "Pay for temporary facilities and an independent safety check.",
    treasuryCost:cost, effects:{treasury:-cost,stability:4,approval:3},
  };
  const mobilize: CrisisOption = {
    id:"mobilize",label:c.nationId === "usa" ? "Deploy National Guard" : "Mobilize civil defense",
    detail:emergency ? "Support emergency crews and reopen access. Local leaders requested assistance."
      : "Override the civilian request. Foreign observers warn of a disproportionate response.",
    treasuryCost:6, effects:emergency ? {treasury:-6,stability:6,military:-2,approval:1}
      : {treasury:-6,stability:2,civilLiberties:-5,approval:-5,worldTension:2},
  };
  const civilian: CrisisOption = dispute ? {
    id:"talks",label:"Open negotiations",detail:"Bring local leaders and organizers to the table. Disruption continues during talks.",
    effects:{economy:-2,approval:violence ? -1 : 4,stability:violence ? -2 : 3,civilLiberties:2},
  } : {
    id:"mutual_aid",label:"Borrow neighboring crews",detail:"Shift teams from other districts. Projects there will fall behind.",
    effects:{economy:-3,stability:2,approval:1},
  };
  c.options = [civilian,service];
  if (kind !== "services") c.options.push(mobilize);
  c.options.push({id:"local",label:"Leave it to local officials",detail:"Keep national resources in reserve and accept delays.",
    effects:{stability:emergency ? -6 : -2,approval:emergency ? -4 : -1,politicalCapital:2}});
}

export const regionalTemplates: CrisisTemplate[] = (["unrest","labor","services","disaster","echo"] as const).map(kind => ({
  id:"local_" + kind, eras:"both", scope:"domestic", severity:3, weight:kind === "echo" ? 0.65 : 1.6,
  when:(_,id) => Object.hasOwn(regions,id),
  title:() => "Regional emergency", body:() => "", options:() => [],
  generate:(s,_,c) => generate(s,c,kind),
}));
