import { defsOf, getRelation } from "../state";
import { pick, randInt } from "../rng";
import type { Crisis, GameState, NationDef, StatEffects } from "../types";
import type { CrisisTemplate } from "./crises";

interface Incident {
  id: string;
  eras?: CrisisTemplate["eras"];
  international?: boolean;
  weight?: number;
  when?: CrisisTemplate["when"];
  headlines: string[];
  reports: string[];
  choices: [string, string, StatEffects][];
}

const incidents: Incident[] = [
  {
    id:"earthquake", weight:.75,
    headlines:["Aftershocks close the rail network","An earthquake hits before dawn"],
    reports:["Engineers have closed three bridges. Ambulances face a two-hour detour.", "A hospital has evacuated its upper floors. Rescue teams need temporary beds before nightfall."],
    choices:[
      ["Build temporary crossings","Reconnect the affected towns and their clinics.",{stability:5,approval:3}],
      ["Divert military engineers","Restore the transport corridor at the expense of readiness.",{military:-5,stability:4}],
      ["Close the district","Move families out while inspectors assess the damage.",{economy:-4,approval:-2,stability:2}],
    ],
  },
  {
    id:"wildfire", weight:.9,
    headlines:["Fire crosses the containment line","Smoke closes a regional airport"],
    reports:["Two crews are stranded beyond a burning ridge. Winds are shifting toward a farming community.","Smoke has reached a major city. Schools have closed and bus operators are asking for evacuation orders."],
    choices:[
      ["Hire firefighting crews","Keep the main evacuation route open.",{approval:4,stability:3}],
      ["Ground commercial flights","Give emergency aircraft priority.",{economy:-3,stability:4}],
      ["Order a wider evacuation","Protect rural settlements but interrupt the harvest.",{approval:2,economy:-4}],
    ],
  },
  {
    id:"drought",
    headlines:["Reservoirs hit their lowest level in years","Irrigation canals run dry"],
    reports:["At current rates, drinking water will run short before the rains arrive.","A textile mill and three farming districts are competing for the last reliable wells."],
    choices:[
      ["Finance water imports","Keep farms and factories operating.",{economy:3,approval:2}],
      ["Ration industrial use","Keep households supplied.",{economy:-4,approval:3}],
      ["Auction water permits","Raise revenue and risk demonstrations.",{treasury:8,approval:-5,stability:-2}],
    ],
  },
  {
    id:"landslide", weight:.65,
    headlines:["A mountainside gives way","Mud blocks the valley road"],
    reports:["The only road to a remote town is buried. An emergency medical shipment is overdue.","Days of rain have cut a mining district off from the railhead. Food stocks will last a week."],
    choices:[
      ["Charter relief flights","Bring supplies in until the pass reopens.",{approval:4,stability:3}],
      ["Borrow army transports","Support isolated towns with military crews.",{military:-3,approval:2}],
      ["Close the valley","Move residents to temporary housing outside the district.",{stability:2,economy:-3,approval:-2}],
    ],
  },
  {
    id:"heatwave",
    headlines:["Record heat buckles rail lines","Power demand breaks records"],
    reports:["Cooling systems in public housing are failing. Power companies expect another week of extreme heat.","Hospital wards are filling as overnight temperatures rise. The grid operator wants rolling outages."],
    choices:[
      ["Open cooling centers","Keep public buildings open through the night.",{approval:4,stability:2}],
      ["Shorten factory shifts","Reduce daytime load.",{economy:-3,stability:3}],
      ["Rotate blackouts","Keep industry running and cut residential demand.",{approval:-4,economy:1}],
    ],
  },
  {
    id:"winter_storm", weight:.8, when:(state,id) => Math.abs(defsOf(state)[id].lat) > 35 &&
      (defsOf(state)[id].lat > 0 ? [12,1,2] : [6,7,8]).includes(state.date.month),
    headlines:["Ice brings rail traffic to a halt","Heavy snow cuts off supply routes"],
    reports:["Heating fuel is stranded on the railways. Several towns are using emergency reserves.","High winds have taken down transmission lines. Hospitals have switched to generators."],
    choices:[
      ["Pay emergency crews","Repair transmission lines and clear tracks.",{stability:4,approval:3}],
      ["Release fuel reserves","Use military stocks to heat homes.",{military:-4,approval:4}],
      ["Suspend production","Keep utilities running for essential services.",{economy:-4,stability:2}],
    ],
  },
  {
    id:"industrial_fire",
    headlines:["Factory fire shuts a major supplier","Warehouse blaze threatens nearby homes"],
    reports:["A fire destroyed the largest supplier of rail components. Investigators found overdue inspections.","Emergency crews have evacuated an industrial district. Workers say the alarm system failed."],
    choices:[
      ["Compensate workers","Finance rebuilding and income support.",{approval:4,economy:2}],
      ["Order public hearings","Give inspectors independent authority.",{institutionalIndependence:4,politicalCapital:-4,approval:2}],
      ["Reopen nearby plants","Protect output before inspections finish.",{economy:3,stability:-4,approval:-2}],
    ],
  },
  {
    id:"bank_run",
    headlines:["Queues outside the savings banks","A lender stops withdrawals"],
    reports:["A failed property development has left thousands struggling to access savings.","Retailers are refusing checks after a regional bank missed two settlement payments."],
    choices:[
      ["Guarantee small deposits","Protect household savings.",{approval:5,stability:3}],
      ["Arrange a merger","Trade faster recovery for concentrated ownership.",{economy:2,politicalCapital:-5}],
      ["Let creditors absorb losses","Save public money at a political cost.",{approval:-4,stability:-3,treasury:4}],
    ],
  },
  {
    id:"constitutional_case",
    headlines:["Judges challenge an emergency order","Regional leaders contest central authority"],
    reports:["A local assembly has refused to enforce a directive until the courts rule on its scope.","A lawsuit over senior appointments could transfer power between the cabinet and the legislature."],
    choices:[
      ["Fund an independent review","Accept judicial supervision and a public report.",{judiciary:6,authoritarian:-5,institutionalIndependence:4}],
      ["Negotiate a sunset clause","Keep the order for a limited term.",{politicalCapital:-4,legislativeSupport:4,stability:2}],
      ["Assert executive authority","Enforce the directive despite objections.",{authoritarian:7,institutionalIndependence:-5,stability:-3}],
    ],
  },
  {
    id:"regional_vote",
    headlines:["Local councils seek fiscal autonomy","Governors demand a new funding settlement"],
    reports:["Mayors want to keep more local tax revenue. The treasury warns national services will lose funding.","Regional leaders have threatened to boycott the next budget debate unless they gain control of school funding."],
    choices:[
      ["Expand local budgets","Guarantee a larger share for regional services.",{stability:4,approval:4,authoritarian:-3}],
      ["Hold a constitutional convention","Invite rival parties into negotiations.",{parliament:5,politicalCapital:-6,legislativeSupport:3}],
      ["Centralize collections","Transfer revenue authority to the cabinet.",{treasury:7,authoritarian:5,stability:-5}],
    ],
  },
  {
    id:"customs_seizure", international:true,
    headlines:["A relief convoy is impounded","Customs officers seize medical freight"],
    reports:["A foreign ministry says the export paperwork is incomplete. Local clinics need the supplies immediately.","A dispute over inspection fees has stranded relief shipments outside a bonded warehouse."],
    choices:[
      ["Settle the fees","Release the freight and restart shipments.",{approval:4,relationDelta:5}],
      ["Request arbitration","Submit joint paperwork to a neutral panel.",{politicalCapital:-3,relationDelta:3,worldTension:-2}],
      ["Suspend reciprocal permits","Pressure the other government at a cost to trade.",{economy:-3,relationDelta:-9,worldTension:3}],
    ],
  },
  {
    id:"airspace", international:true,
    headlines:["A civilian flight crosses restricted airspace","A survey aircraft triggers a diplomatic protest"],
    reports:["Two governments disagree over a navigation warning. A flight crew is being held for questioning.","A foreign air ministry has released a map contradicting the account given by your pilots."],
    choices:[
      ["Compensate the passengers","Secure a joint review of navigation rules.",{relationDelta:6,approval:3}],
      ["Exchange flight logs","Avoid an escalation through technical talks.",{politicalCapital:-4,relationDelta:4,worldTension:-4}],
      ["Close the air corridor","Suspend flights until the other side apologizes.",{economy:-2,relationDelta:-10,worldTension:6}],
    ],
  },
  {
    id:"currency_union", international:true, eras:["modern"],
    headlines:["A payments partner freezes transfers","Overseas remittances are blocked"],
    reports:["A regulatory dispute has frozen transfers to families at home.","A foreign clearing bank wants new guarantees before it will process export payments."],
    choices:[
      ["Guarantee the transfers","Cover immediate losses for exporters.",{economy:4,relationDelta:4}],
      ["Negotiate exemptions","Prioritize essential household transfers.",{approval:3,politicalCapital:-4}],
      ["Restrict capital flows","Keep reserves at home and risk retaliation.",{treasury:6,economy:-3,relationDelta:-7}],
    ],
  },
  {
    id:"space_race", international:true, eras:["coldwar"],
    headlines:["A rival claims a satellite milestone","A launch delay embarrasses the cabinet"],
    reports:["A foreign satellite has transmitted its first images. Researchers are requesting a larger budget.","A university observatory has tracked a new satellite. Lawmakers want a national response."],
    choices:[
      ["Expand the civilian space program","Finance research jobs and scholarships.",{approval:5,economy:2}],
      ["Propose a joint observatory","Exchange data and invite foreign scientists.",{politicalCapital:-5,worldTension:-4,relationDelta:6}],
      ["Divert military funding","Keep the program alive by delaying procurement.",{military:-5,approval:3}],
    ],
  },
  {
    id: "hospital_capacity",
    headlines: ["Hospital wards reach capacity", "Emergency admissions overwhelm clinics"],
    reports: ["Overnight admissions doubled after a severe cold snap. Rural hospitals are turning patients away.", "A nursing shortage has closed several wards. Families say urgent operations have been postponed."],
    choices: [
      ["Fund temporary wards", "Bring in extra staff and reopen beds.", { approval: 5, stability: 3 }],
      ["Coordinate regional transfers", "Share available beds and pay for transport through local budgets.", { economy: -2, stability: 2 }],
      ["Postpone routine care", "Reserve staff for emergencies and accept longer waiting lists.", { approval: -4, stability: -1 }],
    ],
  },
  {
    id: "walkout",
    headlines: ["Night shift walks out", "National freight strike"],
    reports: ["A pay deal collapsed overnight. Food depots are running low.", "A fatal accident triggered a safety walkout. Factories are sending workers home."],
    choices: [
      ["Fund a wage settlement", "Get freight moving before supplies run out.", { approval: 5, economy: 2 }],
      ["Offer binding arbitration", "Spend political capital to bring both sides back.", { politicalCapital: -6, stability: 4, economy: -1 }],
      ["Prioritize emergency freight", "Protect hospitals while other deliveries wait.", { approval: -2, stability: 2, economy: -3 }],
    ],
  },
  {
    id: "harvest",
    headlines: ["Bread queues return", "Grain reserves run low"],
    reports: ["An early frost ruined the harvest. Bakers are closing before noon.", "Inspectors have condemned a shipment of grain. Wholesalers have doubled prices."],
    choices: [
      ["Buy emergency imports", "Cover the shortfall with foreign grain.", { stability: 5, approval: 3 }],
      ["Release defense stockpiles", "Accept a temporary loss of readiness.", { military: -4, approval: 4 }],
      ["Introduce ration books", "Guarantee a minimum share to every household.", { stability: 3, economy: -2, approval: -2 }],
    ],
  },
  {
    id: "asylum", international: true,
    headlines: ["A defector at the embassy", "A diplomat asks for asylum"],
    reports: ["A senior official has arrived with evidence of secret payments. The host government demands an extradition.", "A visiting delegation has lost its interpreter. Your embassy confirms a request for protection."],
    choices: [
      ["Arrange safe passage", "Pay for a neutral escort and protect the applicant.", { approval: 4, relationDelta: -5 }],
      ["Negotiate neutral custody", "Ask a third country to hear the case.", { politicalCapital: -4, worldTension: -3, relationDelta: 4 }],
      ["Publish the testimony", "Win support at home and risk a diplomatic rupture.", { approval: 5, relationDelta: -12, worldTension: 5 }],
    ],
  },
  {
    id: "rescue", international: true,
    headlines: ["Distress call from a research vessel", "Expedition stranded at sea"],
    reports: ["Foreign scientists are running out of supplies. A storm has closed the nearest port.", "A fire has cut power to a survey ship. Rival patrols are racing to the scene."],
    choices: [
      ["Charter a rescue fleet", "Lead a civilian relief operation.", { relationDelta: 8, approval: 4 }],
      ["Divert a naval patrol", "Pull ships off station to escort survivors.", { military: -3, relationDelta: 4, worldTension: -2 }],
      ["Offer weather reports only", "Avoid committing ships in dangerous waters.", { relationDelta: -4, approval: -3 }],
    ],
  },
  {
    id: "payments", eras: ["modern"],
    headlines: ["Card payments freeze nationwide", "Payday without deposits"],
    reports: ["An overnight software update stalled bank transfers. Shops are turning customers away.", "A failed data center migration has left payroll files unreadable."],
    choices: [
      ["Guarantee payroll", "Backstop wages until bank transfers resume.", { stability: 4, economy: 3 }],
      ["Require cash payouts", "Put the cost of the response on employers.", { economy: -3, approval: 2 }],
      ["Order a public audit", "Expose regulatory failures and rebuild oversight.", { approval: -3, institutionalIndependence: 5 }],
    ],
  },
  {
    id: "broadcast", eras: ["coldwar"],
    headlines: ["A phantom broadcast", "Conflicting orders on the radio"],
    reports: ["An unidentified station read a forged evacuation order. Families are crowding railway platforms.", "A pirated speech claims the cabinet has resigned. Local officials are refusing instructions."],
    choices: [
      ["Open emergency studios", "Put local leaders on air to verify instructions.", { approval: 4, stability: 4 }],
      ["Publish station logs", "Prove the forgery by revealing official procedures.", { pressControl: -4, stability: 3 }],
      ["Suspend private broadcasts", "Control the airwaves at a cost to civil liberties.", { stability: 4, civilLiberties: -6, approval: -2 }],
    ],
  },
];

export const incidentTemplates: CrisisTemplate[] = incidents.map(event => ({
  id: event.id, eras: event.eras ?? "both", weight: event.weight ?? .85, severity: 3, when: event.when,
  scope: event.international ? "international" : "domestic",
  title: () => event.headlines[0], body: () => event.reports[0],
  options: () => event.choices.map(([label, detail, effects], i) => ({ id: String(i), label, detail, effects })),
  generate(state: GameState, nation: NationDef, crisis: Crisis) {
    crisis.civilian = true;
    const cost = randInt(state, 9, 16) + (state.nations[nation.id].economy < 45 ? 4 : 0);
    crisis.title = pick(state, event.headlines);
    crisis.body = pick(state, event.reports);
    crisis.severity = pick<3 | 4 | 5>(state, [3, 3, 4, 5]);
    crisis.daysLeft = randInt(state, 14, 19) - crisis.severity;
    if (event.international) {
      const others = Object.keys(state.nations).filter(id => id !== nation.id);
      const candidates = others.filter(id => getRelation(state, nation.id, id) < 20);
      crisis.counterpartId = pick(state, candidates.length ? candidates : others);
      crisis.body += " Your counterpart is " + defsOf(state)[crisis.counterpartId].name + ".";
    }
    crisis.options = crisis.options.map((option, i) => {
      const effects = { ...option.effects };
      if (effects.relationDelta) effects.relationTarget = crisis.counterpartId;
      if (i === 0) effects.treasury = -cost;
      if (effects.approval && crisis.severity > 3) effects.approval += Math.sign(effects.approval) * (crisis.severity - 3);
      const capitalCost = (effects.politicalCapital ?? 0) < 0 ? -effects.politicalCapital! : undefined;
      return { ...option, effects, capitalCost, treasuryCost: i === 0 ? cost : undefined };
    });
  },
}));
