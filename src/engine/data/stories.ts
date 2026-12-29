import type { Era, StatEffects, PlayableId } from "../types";

export type StoryEffects = StatEffects & { intel?:number; readiness?:number };
export interface Choice { label:string; approach:string; effects:StoryEffects; risk:string }
export interface Story {
  id:number; nation:PlayableId; era:Era; title:string; category:string; agencies:string;
  body:string; target:string|null; options:Choice[];
}

// Campaign fiction. Stable IDs also link saved decisions to their second chapter.
export const stories: Story[] = [
  {
    id: 1,nation: "usa",era: "coldwar",title: "Missiles in the Caribbean Fog",category: "Geopolitical Flashpoint",target: "rus",
    agencies:"CIA, Pentagon, National Security Council",
    body:"U-2 reconnaissance flights have confirmed Soviet medium-range ballistic missile pads being assembled 90 miles off Florida. Joint Chiefs are already briefing invasion timelines while Moscow insists the sites are purely defensive.",
    options:[
      {label: "Enforce a naval quarantine and open secret backchannels",approach: "Measured / Diplomatic",effects: {approval: 4,worldTension: 12,intel: 5},risk: "Hawks in Congress accuse you of weakness if Moscow stalls."},
      {label: "Order immediate Pentagon airstrikes on the launch pads",approach: "Military Escalation",effects: {approval: 7,worldTension: 35,readiness: -10},risk: "High chance of Soviet retaliation against West Berlin or Turkey."},
      {label: "Declare a National Emergency and suspend midterm campaigning",approach: "Authoritarian / Power Grab",effects: {approval: -9,stability: -6,authoritarian: 18,politicalCapital: 15},risk: "Congressional leadership threatens impeachment if polls dip below 30%."},
    ],
  },
  {
    id: 2,nation: "usa",era: "coldwar",title: "Operation Paper Trail: The Capitol Mole",category: "Covert & Intel",target: "rus",
    agencies:"CIA, FBI Counterintelligence",
    body:"A Soviet defector hands the CIA a cipher notebook pointing to a senior State Department official feeding NATO war plans to the KGB. Going public will humiliate your administration months before an election.",
    options:[
      {label: "Feed the mole doctored NATO plans to trap Moscow",approach: "Covert Counter-Intel",effects: {intel: 18,worldTension: 5,approval: 2},risk: "If the sting leaks, allies question US intelligence security."},
      {label: "Arrest the official publicly and launch Senate hearings",approach: "Institutional",effects: {approval: -4,stability: 4,institutionalIndependence: 10},risk: "Opposition party turns the hearings into a referendum on your cabinet."},
      {label: "Authorize warrantless FBI wiretaps across every federal agency",approach: "Authoritarian / Power Grab",effects: {intel: 12,authoritarian: 14,approval: -6,stability: -3},risk: "Press leak could trigger a Watergate-scale constitutional crisis."},
    ],
  },
  {
    id: 3,nation: "usa",era: "modern",title: "Category 5 Landfall & The Levee Collapse",category: "Domestic Crisis",target: null,
    agencies:"FEMA, National Guard, DHS",
    body:"A stalled Category 5 hurricane has ruptured Gulf Coast levees, leaving 1.4 million residents without power and refineries offline. Fuel prices are spiking nationwide while state governors blame Washington on live television.",
    options:[
      {label: "Flood the zone with FEMA aid and tap the Strategic Petroleum Reserve",approach: "Institutional",effects: {treasury: -14,approval: 8,stability: 6},risk: "Deficit hawks stall your next budget bill in Congress."},
      {label: "Federalize the National Guard and seize regional supply depots",approach: "Aggressive / Command",effects: {stability: 4,approval: -3,authoritarian: 10},risk: "Governors sue in federal court; protests erupt in neighboring states."},
      {label: "Shift blame to state leadership and cap federal relief spending",approach: "Hardball / Populist",effects: {treasury: 5,approval: -11,stability: -8},risk: "Approval plunge risks crossing the 30% removal threshold."},
    ],
  },
  {
    id: 4,nation: "usa",era: "modern",title: "Blackout on the Eastern Grid",category: "Geopolitical Flashpoint",target: "chn",
    agencies:"NSA, CISA, US Cyber Command",
    body:"Coordinated malware has knocked out substations from Virginia to New York, plunging financial markets and hospitals onto backup generators. NSA signals intelligence traces the zero-day exploit to a state-backed group in Beijing or Moscow.",
    options:[
      {label: "Isolate the grid, restore power, and publish attribution with allies",approach: "Measured / Coalition",effects: {stability: 5,approval: 3,worldTension: 8},risk: "Critics call the response weak; adversaries probe again next quarter."},
      {label: "Unleash US Cyber Command to cripple the attacker's telecom backbone",approach: "Military / Covert Strike",effects: {intel: 10,worldTension: 24,approval: 6},risk: "Retaliatory strikes hit US banking infrastructure."},
      {label: "Invoke emergency powers to place US telecoms under federal oversight",approach: "Authoritarian / Power Grab",effects: {authoritarian: 16,intel: 12,approval: -7,stability: -4},risk: "Civil liberties backlash fuels an opposition coalition."},
    ],
  },
  {
    id: 5,nation: "gbr",era: "coldwar",title: "Winter of Blackouts: The Miners' Ultimatum",category: "Domestic Crisis",target: null,
    agencies:"Cabinet Office, Home Office, MI5",
    body:"Coal miners and dockworkers have walked out simultaneously during the coldest January in decades. Rolling three-day power cuts are crippling industry, and backbench MPs are already whispering about a no-confidence vote.",
    options:[
      {label: "Negotiate a phased wage deal and subsidize coal pits",approach: "Compromise",effects: {treasury: -12,stability: 8,approval: 5},risk: "Inflation surges and sterling weakens on currency markets."},
      {label: "Deploy troops to move coal and let MI5 infiltrate strike leadership",approach: "Hardline / Covert",effects: {stability: -6,approval: -5,intel: 8,authoritarian: 10},risk: "Street clashes in northern towns could trigger a snap election."},
      {label: "Invoke Emergency Powers Act and ban secondary picketing outright",approach: "Authoritarian / Iron Fist",effects: {authoritarian: 16,treasury: 4,approval: -10,stability: -9},risk: "If polling drops below 30%, Parliament moves to remove you."},
    ],
  },
  {
    id: 6,nation: "gbr",era: "coldwar",title: "Task Force South: The South Atlantic Seizure",category: "Geopolitical Flashpoint",target: "arg",
    agencies:"Ministry of Defence, Royal Navy, MI6",
    body:"Foreign commandos have seized a British South Atlantic territory overnight, capturing the small Royal Marines garrison. Washington urges restraint, while London tabloids demand the Royal Navy sail by dawn.",
    options:[
      {label: "Dispatch a Royal Navy carrier task force to retake the islands",approach: "Military Deployment",effects: {treasury: -10,worldTension: 20,approval: 12,military: -8},risk: "Losing a destroyer to Exocet missiles will crater domestic support."},
      {label: "Push for a UN ceasefire and shared sovereignty talks",approach: "Diplomatic",effects: {worldTension: -6,approval: -12,stability: -5},risk: "Party rebels immediately challenge your leadership."},
      {label: "Task MI6 with covert sabotage of the junta's airfields before sailing",approach: "Covert + Military",effects: {intel: 10,worldTension: 18,approval: 7,treasury: -6},risk: "If MI6 operatives are captured, international condemnation follows."},
    ],
  },
  {
    id: 7,nation: "gbr",era: "modern",title: "The Pound in Freefall & The Scottish Referendum",category: "Domestic Crisis",target: null,
    agencies:"HM Treasury, Bank of England, Cabinet Office",
    body:"A bond-market panic has battered sterling to historic lows just as Edinburgh announces a unilateral independence referendum. Pension funds need emergency liquidity while constitutional lawyers clash over Westminster's authority.",
    options:[
      {label: "Reverse tax cuts, steady the gilts market, and negotiate devolution",approach: "Institutional",effects: {stability: 9,treasury: -6,approval: 3},risk: "Hardliners in your party accuse you of capitulating to markets."},
      {label: "Block the Scottish vote in the Supreme Court and impose fiscal controls",approach: "Hardline Unionist",effects: {stability: -5,approval: 2,authoritarian: 8},risk: "Mass protests in Glasgow and Edinburgh deepen regional unrest."},
      {label: "Suspend devolved Scottish Parliament powers under a national crisis decree",approach: "Authoritarian / Power Grab",effects: {authoritarian: 20,stability: -14,approval: -12},risk: "Triggers constitutional crisis and possible Commons removal vote."},
    ],
  },
  {
    id: 8,nation: "gbr",era: "modern",title: "Severed Cables in the North Sea",category: "Covert & Intel",target: "rus",
    agencies:"MI6, GCHQ, Royal Navy",
    body:"Two subsea fiber-optic cables and a gas interconnector linking Britain to Norway have been cut by a 'research vessel' flying a flag of convenience. GCHQ intercepts link the crew to Russian naval intelligence.",
    options:[
      {label: "Escort the vessel out with Royal Navy frigates and freeze oligarch assets",approach: "Measured / Deterrence",effects: {approval: 5,worldTension: 12,treasury: 3},risk: "City of London financiers complain about capital flight."},
      {label: "Board and seize the ship in international waters and arrest the crew",approach: "Aggressive Military",effects: {approval: 8,worldTension: 26,intel: 12},risk: "Moscow retaliates against British shipping in the Baltic."},
      {label: "Keep it quiet and let MI6 run a retaliatory covert operation on Russian energy",approach: "Shadow War",effects: {intel: 15,worldTension: 10,approval: -2},risk: "If leaked to the press, Parliament demands an inquiry."},
    ],
  },
  {
    id: 9,nation: "rus",era: "coldwar",title: "Tanks in the Satellite Capital",category: "Geopolitical Flashpoint",target: "cze",
    agencies:"KGB, Politburo, Red Army",
    body:"A Warsaw Pact ally's reformist leadership has abolished press censorship and hinted at leaving the bloc. Hardliners in the Politburo warn that if this spreads to Poland and East Germany, the Soviet empire will unravel.",
    options:[
      {label: "Send Red Army armored divisions to crush the reform movement",approach: "Iron Curtain Doctrine",effects: {stability: 6,worldTension: 28,authoritarian: 14,approval: -4},risk: "Triggers Western trade embargoes and long-term guerrilla resistance."},
      {label: "Use KGB assets to engineer an internal palace coup from within their party",approach: "Covert Subversion",effects: {intel: 14,worldTension: 10,stability: 4},risk: "If the coup stalls, street crowds may storm the Soviet embassy."},
      {label: "Allow limited domestic reforms in exchange for strict military loyalty",approach: "Pragmatic Detente",effects: {worldTension: -10,approval: 4,stability: -6},risk: "Politburo hardliners plot a leadership challenge against you."},
    ],
  },
  {
    id: 10,nation: "rus",era: "coldwar",title: "Reactor Four: The Radiation Plume",category: "Domestic Crisis",target: null,
    agencies:"KGB, Ministry of Medium Machine Building, Red Army",
    body:"An overnight explosion at a nuclear power plant has torn the roof off Reactor Four, sending a radioactive cloud drifting toward Scandinavia. Local officials beg for evacuation orders while party ideologues demand total secrecy.",
    options:[
      {label: "Evacuate immediately, mobilize liquidators, and disclose the accident",approach: "Transparent Crisis Response",effects: {treasury: -16,approval: 6,stability: 4,worldTension: -5},risk: "Exposes Soviet engineering flaws to the world."},
      {label: "Contain the reactor quietly with military conscripts and seal KGB files",approach: "Cover-Up",effects: {authoritarian: 12,treasury: -8,approval: -9,stability: -7},risk: "Swedish radiation detectors expose the lie within 48 hours."},
      {label: "Purge the plant directors in a televised show trial to deflect blame",approach: "Authoritarian / Scapegoat",effects: {authoritarian: 16,approval: -3,stability: -4},risk: "Scientists and engineers stop reporting safety issues upward."},
    ],
  },
  {
    id: 11,nation: "rus",era: "modern",title: "The Mercenary Column on the Highway",category: "Regime & Power",target: null,
    agencies:"FSB, Ministry of Defense, Rosgvardiya",
    body:"A rogue private military commander has seized a southern military headquarters and is marching an armored column toward Moscow, denouncing your defense minister on Telegram. Regular army units are hesitating to fire.",
    options:[
      {label: "Order airstrikes on the highway column and declare martial law in Moscow",approach: "Brutal Force",effects: {stability: -10,military: -12,authoritarian: 16,approval: -5},risk: "Could spark a wider mutiny among frontline commanders."},
      {label: "Broker a face-saving exile deal, then let the FSB dismantle his network",approach: "Machiavellian / Covert",effects: {stability: 6,intel: 12,authoritarian: 10,approval: 2},risk: "Short-term appearance of weakness until the follow-up purge lands."},
      {label: "Sack the defense minister and absorb the mercenaries under your personal guard",approach: "Dictator Consolidation",effects: {authoritarian: 22,military: 5,approval: 4,stability: -4},risk: "Old-guard generals resent the move and quietly sabotage operations."},
    ],
  },
  {
    id: 12,nation: "rus",era: "modern",title: "Energy Cutoff & The Shadow Fleet",category: "Geopolitical Flashpoint",target: "usa",
    agencies:"FSB, SVR, Ministry of Energy",
    body:"Western nations have tightened oil-price caps and seized two tankers linked to your shadow fleet. State revenues are falling fast while winter approaches across Europe.",
    options:[
      {label: "Reroute crude to Asian buyers at a discount and expand domestic bonds",approach: "Economic Pivot",effects: {treasury: -6,stability: 5,worldTension: 4},risk: "Increases strategic dependence on Beijing."},
      {label: "Cut remaining gas transit to Europe and escort tankers with naval warships",approach: "Coercive Escalation",effects: {worldTension: 22,approval: 6,treasury: -10},risk: "Risks direct naval incident with NATO patrols."},
      {label: "Nationalize remaining foreign-owned factories and censor economic data",approach: "Authoritarian / Command Economy",effects: {treasury: 8,authoritarian: 15,stability: -6,approval: -4},risk: "Long-term investment dries up and inflation bites households."},
    ],
  },
  {
    id: 13,nation: "can",era: "coldwar",title: "October Kidnappings in Montreal",category: "Domestic Crisis",target: null,
    agencies:"RCMP Security Service, Canadian Armed Forces, Privy Council Office",
    body:"A militant separatist cell in Quebec has kidnapped a foreign diplomat and a provincial cabinet minister, issuing a manifesto demanding prisoner releases. Municipal police warn they cannot guarantee order in Montreal.",
    options:[
      {label: "Invoke the War Measures Act and deploy troops into Quebec streets",approach: "Hardline Emergency",effects: {stability: 8,authoritarian: 15,approval: 4},risk: "Deepens resentment in Quebec and fuels long-term separatist support."},
      {label: "Keep civil liberties intact and run targeted RCMP covert raids",approach: "Measured / Intel",effects: {intel: 10,stability: -4,approval: 2},risk: "If hostages are harmed, critics accuse you of hesitation."},
      {label: "Grant safe passage abroad in exchange for the hostages' release",approach: "Negotiated De-escalation",effects: {stability: -6,approval: -10,worldTension: -4},risk: "Opposition calls it surrender to terrorism; polling tumbles."},
    ],
  },
  {
    id: 14,nation: "can",era: "coldwar",title: "Submarines Under the Northwest Passage",category: "Geopolitical Flashpoint",target: "rus",
    agencies:"Royal Canadian Navy, NORAD, CSIS",
    body:"Sonar buoys in the High Arctic have tracked both a Soviet attack submarine and an unannounced US nuclear submarine transiting waters Ottawa claims as sovereign internal territory.",
    options:[
      {label: "Issue formal diplomatic protests to both capitals and fund Arctic icebreakers",approach: "Sovereignty / Diplomatic",effects: {treasury: -9,approval: 7,worldTension: 6},risk: "Washington quietly stalls trade talks in retaliation."},
      {label: "Deepen NORAD integration with Washington to lock out Soviet patrols",approach: "Allied Alignment",effects: {military: 8,intel: 10,approval: -4,worldTension: 8},risk: "Domestic nationalists accuse you of giving away Arctic sovereignty."},
      {label: "Declare an Arctic Military Exclusion Zone and deploy surface patrols",approach: "Assertive Military",effects: {approval: 9,worldTension: 18,treasury: -12},risk: "Strains Canada's small naval fleet and risks an ice-edge clash."},
    ],
  },
  {
    id: 15,nation: "can",era: "modern",title: "Border Blockade & The Emergency Freeze",category: "Domestic Crisis",target: null,
    agencies:"RCMP, CSIS, Public Safety Canada",
    body:"A rolling trucker and protest convoy has shut down the Ambassador Bridge and paralyzed downtown Ottawa, halting $300 million a day in cross-border auto trade. Washington is demanding you clear the crossings immediately.",
    options:[
      {label: "Invoke the Emergencies Act and freeze organizer bank accounts",approach: "Heavy Federal Hand",effects: {stability: 7,authoritarian: 14,approval: -6},risk: "Court challenges and civil-liberties backlash energize the opposition."},
      {label: "Coordinate provincial police clearances and open talks on mandates",approach: "Institutional / De-escalate",effects: {approval: 4,stability: 3,treasury: -4},risk: "Takes longer to reopen trade; US industry fumes."},
      {label: "Make sweeping emergency police powers permanent for critical infrastructure",approach: "Authoritarian / Power Grab",effects: {authoritarian: 20,stability: 2,approval: -11},risk: "Minority coalition partner threatens to pull support in Parliament."},
    ],
  },
  {
    id: 16,nation: "can",era: "modern",title: "Foreign Interference in Riding Nominations",category: "Covert & Intel",target: "chn",
    agencies:"CSIS, CSE, Global Affairs Canada",
    body:"Leaked CSIS memos claim covert foreign consulate networks funneled money and bused voters into key suburban nomination races across Vancouver and Toronto. Opposition leaders are demanding a full public inquiry.",
    options:[
      {label: "Launch an independent public inquiry and expel implicated diplomats",approach: "Transparent / Firm",effects: {approval: 6,worldTension: 14,intel: 6},risk: "Beijing or New Delhi retaliates with agricultural tariffs."},
      {label: "Handle it behind closed doors through CSIS briefings to party leaders",approach: "Quiet Containment",effects: {worldTension: -2,approval: -8,stability: -4},risk: "Further CSIS leaks make you look complicit."},
      {label: "Prosecute the CSIS whistleblowers and tighten Official Secrets enforcement",approach: "Authoritarian / Clampdown",effects: {authoritarian: 15,approval: -10,intel: -5},risk: "Intelligence morale plunges and polling drops toward 30%."},
    ],
  },
  {
    id: 17,nation: "chn",era: "coldwar",title: "Clashes on the Frozen Ussuri River",category: "Geopolitical Flashpoint",target: "rus",
    agencies:"PLA, Central Military Commission, Ministry of Public Security",
    body:"Soviet and Chinese border patrols have traded artillery fire over a disputed frozen island on the Ussuri River. Soviet armored divisions are massing in Siberia, and hardliners warn Moscow could strike Chinese nuclear sites.",
    options:[
      {label: "Reinforce the border with PLA divisions while signaling secret talks with Washington",approach: "Strategic Realignment",effects: {worldTension: 8,intel: 12,stability: 5,approval: 4},risk: "Party ideologues resist any outreach to capitalist powers."},
      {label: "Launch a full PLA counter-offensive to push Soviet troops off the river",approach: "Military Escalation",effects: {worldTension: 32,military: -14,approval: 7},risk: "Risks nuclear brinkmanship with Moscow."},
      {label: "Mobilize nationwide civil-defense tunnels and purge pro-Soviet cadres",approach: "Authoritarian / Mobilization",effects: {authoritarian: 16,stability: 4,treasury: -10},risk: "Economic disruption slows industrial output."},
    ],
  },
  {
    id: 18,nation: "chn",era: "coldwar",title: "The Special Economic Zone Gamble",category: "Regime & Power",target: null,
    agencies:"State Council, Politburo Standing Committee, MSS",
    body:"Coastal party chiefs want permission to open market-driven Special Economic Zones to foreign capital, warning that state factories are stagnating. Conservative elders insist market reforms will invite bourgeois subversion and undermine party rule.",
    options:[
      {label: "Approve the coastal zones and reward growth-focused provincial governors",approach: "Economic Reform",effects: {treasury: 16,approval: 7,stability: -3},risk: "Inflation and inequality spark student unrest in major cities."},
      {label: "Pair limited coastal zones with strict MSS political surveillance",approach: "Controlled Opening",effects: {treasury: 10,intel: 8,authoritarian: 8,stability: 4},risk: "Slower foreign investment, but tighter regime grip."},
      {label: "Reject market reforms and double down on central planning",approach: "Hardline Orthodoxy",effects: {authoritarian: 14,treasury: -10,approval: -6},risk: "Chronic shortages weaken long-term military funding."},
    ],
  },
  {
    id: 19,nation: "chn",era: "modern",title: "Quarantine Drills in the Taiwan Strait",category: "Geopolitical Flashpoint",target: "twn",
    agencies:"PLA Eastern Theater Command, MSS, Foreign Ministry",
    body:"Following a high-profile foreign delegation visit to Taipei, PLA commanders have drafted a live-fire air and sea encirclement exercise. US carrier strike groups are already repositioning in the Philippine Sea.",
    options:[
      {label: "Run calibrated gray-zone drills and cyber pressure without crossing the median line",approach: "Measured Coercion",effects: {approval: 5,worldTension: 14,intel: 8},risk: "Nationalist commentators online demand stronger action."},
      {label: "Enforce a full customs quarantine around Taiwan's main ports",approach: "Aggressive Blockade",effects: {worldTension: 34,approval: 9,treasury: -14},risk: "High chance of US naval intervention and global semiconductor crash."},
      {label: "Task MSS with covert political warfare and disinformation inside Taipei",approach: "Covert Subversion",effects: {intel: 16,worldTension: 8,treasury: -4},risk: "Exposure hardens regional alliances across Japan, Australia, and the US."},
    ],
  },
  {
    id: 20,nation: "chn",era: "modern",title: "The Property Giant Default & Bank Runs",category: "Domestic Crisis",target: null,
    agencies:"PBOC, Ministry of State Security, State Council",
    body:"China's largest real-estate developer has missed its bond payments, triggering angry crowds of unpaid homebuyers outside provincial banks. Local governments are running short of cash to pay civil servants.",
    options:[
      {label: "Bail out unfinished housing projects through PBOC credit lines",approach: "Stimulus / Stabilize",effects: {treasury: -16,stability: 9,approval: 6},risk: "Pushes sovereign debt higher and weakens the yuan."},
      {label: "Let the developer collapse, arrest executives, and protect small depositors only",approach: "Controlled Reset",effects: {treasury: -6,stability: -3,approval: 3},risk: "Construction slump drags GDP growth down for a full year."},
      {label: "Censor social media feeds and deploy MSS to detain protest organizers",approach: "Authoritarian / Suppression",effects: {authoritarian: 16,stability: 2,approval: -8,intel: 6},risk: "Underlying financial rot spreads quietly to shadow banks."},
    ],
  },
  {
    id: 21,nation: "deu",era: "coldwar",title: "The Chancellery Spy: Stasi in Bonn",category: "Covert & Intel",target: "ddr",
    agencies:"BND, BfV (Verfassungsschutz), Bundestag",
    body:"West German counterintelligence has discovered that one of your closest personal aides in Bonn is a Stasi sleeper agent passing Ostpolitik negotiating drafts straight to East Berlin. Coalition partners are threatening to walk out.",
    options:[
      {label: "Arrest the aide, cooperate with the Bundestag inquiry, and protect Ostpolitik",approach: "Institutional",effects: {approval: -5,stability: 5,worldTension: -4},risk: "Opposition conservatives gain ground ahead of federal elections."},
      {label: "Have the BND secretly turn the spy into a double agent against East Berlin",approach: "Covert Counter-Intel",effects: {intel: 18,worldTension: 8,approval: 2},risk: "If the press breaks the story first, you face an immediate no-confidence vote."},
      {label: "Use the scandal to pass Emergency Security Laws expanding executive surveillance",approach: "Authoritarian / Power Grab",effects: {authoritarian: 16,intel: 10,approval: -7,stability: -5},risk: "Student protests erupt across West German universities."},
    ],
  },
  {
    id: 22,nation: "deu",era: "coldwar",title: "The Emergency Coalition: Hardline Nationalist Surge",category: "Regime & Power",target: null,
    agencies:"BfV, Bundeswehr, Bundestag",
    body:"After a wave of far-left militant bombings and a brutal recession, a revanchist far-right nationalist movement has surged past 25% in regional polls, demanding rearmament, a break with Allied oversight, and an end to parliamentary gridlock.",
    options:[
      {label: "Ban the extremist wing through the Constitutional Court and fortify the center",approach: "Constitutional Defense",effects: {stability: 6,approval: 4,authoritarian: -8},risk: "Underground agitation continues if unemployment stays high."},
      {label: "Co-opt their rearmament agenda while keeping parliamentary checks intact",approach: "Hardline Conservative",effects: {military: 10,approval: 3,worldTension: 10,authoritarian: 6},risk: "NATO allies and Moscow both raise alarms over German buildup."},
      {label: "Form an emergency nationalist bloc and push through sweeping decree powers",approach: "Alt-History Authoritarian Path",effects: {authoritarian: 28,military: 14,worldTension: 24,approval: -6},risk: "Triggers severe NATO/EU diplomatic rupture and domestic resistance—high-risk road to dictatorship."},
    ],
  },
  {
    id: 23,nation: "deu",era: "modern",title: "Pipeline Sabotage & The Industrial Freeze",category: "Domestic Crisis",target: null,
    agencies:"BND, Federal Ministry for Economic Affairs, Bundeswehr",
    body:"Subsea explosions have ruptured the main gas pipelines supplying German industry just before winter. Chemical plants and automakers warn of mass layoffs within weeks as energy bills triple.",
    options:[
      {label: "Fast-track LNG terminals, extend nuclear plants, and subsidize industry",approach: "Pragmatic / Institutional",effects: {treasury: -15,stability: 8,approval: 6},risk: "Green coalition partners threaten to fracture the government."},
      {label: "Launch a Zeitenwende defense-industrial surge and tighten sanctions",approach: "Hawkish / Allied",effects: {military: 12,treasury: -12,worldTension: 14,approval: 2},risk: "Working-class voters punish you over winter heating costs."},
      {label: "Declare an Economic State of Emergency and ration energy by federal decree",approach: "Authoritarian / Command",effects: {authoritarian: 15,stability: -6,treasury: -4,approval: -9},risk: "Drops polling dangerously close to the 30% Bundestag removal zone."},
    ],
  },
  {
    id: 24,nation: "deu",era: "modern",title: "The Reichstag Gridlock & The Shadow Putsch",category: "Regime & Power",target: null,
    agencies:"BfV, BND, Bundeswehr, Federal Constitutional Court",
    body:"Three-way coalition talks have collapsed for the second time in a year while BfV uncovers a plot by rogue ex-officers and hardline nationalist politicians to exploit the constitutional vacuum and force a strongman 'Order Government.'",
    options:[
      {label: "Order BfV raids, arrest the plotters, and call snap democratic elections",approach: "Democratic Reset",effects: {stability: 7,approval: 5,authoritarian: -10},risk: "You must actually win the snap election or lose the game."},
      {label: "Govern by minority cabinet and use BND/BfV leverage to keep rivals fractured",approach: "Machiavellian / Political",effects: {intel: 10,authoritarian: 10,stability: -3,approval: -2},risk: "Every budget vote becomes a high-wire survival test."},
      {label: "Cut a deal with the hardline nationalist faction and suspend coalition rules",approach: "Alt-History Dictatorship Path",effects: {authoritarian: 30,military: 10,worldTension: 22,approval: -8},risk: "EU sanctions hit Berlin and massive street protests test security-force loyalty."},
    ],
  },
];
