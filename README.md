# Statecraft

Statecraft is a pauseable real-time political and geopolitical crisis simulator. You take office in one of six governments and try to keep a mandate while floods, wars, elections, and rival intelligence services move on the same clock.

## Eras

- **Cold War**, starting 1 October 1962: bloc politics, missile crises, proxy wars, and European flashpoints. Research covers early ICBM/SLBM guidance, SAM/radar defense, nuclear submarines, SIGINT, and a nuclear weapons program. The PRC starts non-nuclear and can unlock a deterrent through research or stolen blueprints.
- **21st Century**, starting 6 January 2026: multipolar pressure, cyberattacks, sanctions, drones, and infrastructure disasters. Research covers hypersonic missiles, stealth aviation, integrated ABM, cyber/electronic warfare, and a modernized nuclear triad.

## Playable governments

United States, United Kingdom, Russia (Soviet Union in the Cold War), Canada, China, and Germany (West Germany in the Cold War). Each government has its own institutions, agencies, and removal rules.

## How to play

1. Install dependencies with `npm install`.
2. Start the local server with `npm run dev`.
3. Choose an era and a government, then begin the campaign.

The clock runs day by day. Press **Space** to pause or resume, and **1–5** to set speed. Open **Auto-pause** to choose which crises, wars, bills and elections will stop the clock. Campaigns autosave while running and reopen paused. The speaker control mutes or enables alerts for player crises, wars, missile launches and nuclear launches.

The map opens with departments tucked away. Click a country or focus its marker and press Enter for local commands. Your own country offers construction, forces and government. A foreign country offers talks, intelligence and deployment. Alert markers open the relevant incident directly. Drag your formation badge to see the travel time and tension change, then release over a country to send the stack. Drop over water or press Escape to cancel. Click the badge to split the group. Intelligence and relations layers trace your networks and relevant treaties.

Use the wheel or pinch to zoom around a point on the map. Drag to pan. The zoom percentage fits the world back into view. With the map focused, use **+**, **−**, the arrow keys and **0**. Pick a nation in the map menu to center its capital or select a country to open its dossier. Markers lead to active incidents. Select the current department again to give the map more room.

**Bills** draws from 62 proposals, including era and country-specific measures, historical inspirations, and occasional joke bills. The first eight-day debate normally opens on days 18–27. Lobby once for five political capital or stay neutral. Both U.S. chambers must clear 50% under democratic rule. Other governments use one simulated chamber or council. Each forecast can move six points on voting day. Failed votes go on the record. Passed bills stay on the desk for 12 days before lapsing. The next vote follows 23–36 days after disposition or 19–31 days after defeat.

**Situation** shows 30 days of public approval and the factors behind the next poll. Pick a public target to be evaluated 60 days later. **Government** shows political pressure, its projected change every 30 days and how to reduce it. Wars, tension, local politics and legislative defeats contribute. Ideology changes the odds of certain crises for both players and AI.

Regional incidents cover all 50 U.S. states and selected regions in the other five playable countries. Historical echoes are fictional scenarios. During unrest, local requests and the severity of the situation affect the impact of mobilization. Press review compares domestic and international responses to regional decisions and legislation. A rare leadership incident can open a separate investigation and succession process.

**Forces** on the map lets you select formations and send them to a destination. Units in transit cannot fight. Ground advances can take temporary control of the frontier at 50% and core at 100%. These are schematic areas. Final sovereignty depends on the settlement. **Diplomacy** includes incoming requests, loans with due dates, relief, equipment, and invitations to active wars.

**Domestic** offers spending presets and five-point adjustments that keep the total at 100%. The daily forecast includes military operations, bases and research. One-time decisions and unexpected events can change the result.

**Domestic → Policies** compares three approaches in each of five areas. Healthcare, borders, education, energy and labor policies affect daily finances, polling, economic growth, stability and which crises are likely to appear. The models are gameplay abstractions. Requesting a bill spends political capital to secure a majority. Sign to change the policy, or veto it to keep the current model. Signed reforms stay in force for at least 30 days. Other countries review their priorities independently. Their public policies appear in the country dossier.

Each nation avoids its five most recent procedural crisis templates. Compare response costs before committing. A crisis strike opens a draft. Aborting returns to the unresolved incident.

**Situation room** opens from a country dossier or a strike response. The schematic links the two countries and previews the order, cost and flight time. It is illustrative and uses national map markers. Check the readiness lights and review the order. Nuclear orders add a readiness decision, two keys, target confirmation and a six-second hold. Raising readiness changes DEFCON and tension even if you later abort. The timer never fires a strike. Lifting the cover reveals a separate release button. Minimize or press Escape to close the cover and return to the paused map. Editing clears prior authorizations.

While a crisis is open you can still pass policy, move the budget, deploy forces, run intelligence, and conduct diplomacy. Military commands can raise funding tiers, commission air, naval, and radar bases, and push era-specific research programs. Intelligence can steal technology blueprints, stage false-flag incidents, run SIGINT or cyber operations, and open sanctions, embargoes, or proxy funding. Constitutional governments issue **Executive Orders** subject to legislative and judicial checks. Consolidated authoritarian rule unlocks **Dictator Decrees** that bypass those checks. The Government panel steers regime type; a completed shift triggers ideological reactions from allies and rivals. Cabinet loyalty, national focuses, and DEFCON hotline duels sit on the same clock. Approval below 30% opens impeachment, a no-confidence vote, or a party ouster. Losing a scheduled election or leadership congress ends the campaign. Institutional power can be consolidated, including alternate-history authoritarian paths focused on political control rather than civil liberties.

Active wars open a peace conference. Spend war score to annex individual districts, install a puppet, demilitarize the enemy, demand reparations, or take white peace. Click a capital or frontier district on the map, or select it in the conference panel. Each district has its own war-score cost based on strategic and economic value, and the remaining tally updates as claims are marked. Only selected districts change sovereignty and recolor on the world map. Unselected districts stay with the defeated nation, or with the puppet if one is installed. Annexed districts track local popularity and resistance; if popularity collapses, a border rebellion appears and can be answered with a garrison, reconstruction, or concessions. When a war ends, a public-opinion tally shows how justification, casualties, duration, and territorial results changed approval and stability.

A puppet keeps its remaining land under a loyal client regime aligned with the overlord. The client pays daily tribute, grants basing rights, follows the overlord's diplomatic and UN line, and can be called into a war. The country dossier and diplomacy panel show loyalty, autonomy, and overlord actions. Low loyalty can trigger an independence crisis.

The DEFCON hotline is a two-way channel. Either side can table a concrete proposal: mutual stand-down, formation pullback, ceasefire, removal of forward assets, verification, or a red-line ultimatum. The counterpart accepts, counters, or rejects from its laws, military balance, DEFCON, war exhaustion, and ideology. Accepted terms change live DEFCON, formations, ceasefires, bases, and relations, and the transcript lists those state changes. At high alert the rival can open the hotline first.

The **UN** panel seats the Security Council: the permanent five hold a veto, elected members rotate, and any government can table sanctions, ceasefires, peacekeeping, arms embargoes, or condemnations. In October 1962 the China seat is held by the Republic of China. Non-permanent governments such as Canada and Germany lobby P5 allies and rally the General Assembly. AI nations answer wars and provocations from their own laws and doctrines—constitutional war-powers limits, neutrality, intervention, or decree authority—and those responses appear in the world feed and country dossiers.

Campaigns save in the browser and can be resumed from the opening screen.

## Command windows

Use the three controls above the map to work in parallel. Drag a title bar on desktop, switch windows with the small header icons, or minimize a window and restore it from the map. The clock continues unless paused. The launch console retains its authorization sequence.

**National works** starts with a power grid in the center. Choose a structure and click a lot to prepay construction. Each grid serves three adjacent lots, including diagonals. If demand exceeds capacity, switch production priority. An unpowered site stays offline until connected. The queue can hold four projects. Only one receives work each day. Factories can convert between civilian and military production. Civil factories speed construction and generate revenue. Arms works build the supply reserve. Army bases improve home defense and repair, separate from the overseas basing system.

**War room** shows troop movement, engagement power, the front and up to 30 days of progress. Select units and send them to a theater or recall them. Breakthrough trades supply and cohesion for speed. Digging in can hold ground, while regrouping recovers cohesion. An emergency airlift boosts forces for six days. Battle reports describe the latest engagement in each theater. Home units can replenish strength from supplies. Disaster dispatch draws on the same stockpile.

**Signals** shows network development and the chance of discovery. Exposed actions can trigger public condemnation and sanctions. The player has 12 days to respond to each report. A confirmed foreign operation at home allows expulsion. Taking responsibility for your own exposed operation closes the network and improves relations.

## Cabinet stories and war powers

The 24 national stories have three opening choices and a second decision 2–14 days later. Each country has two stories per era. The first is scheduled for day 32–46. Eight additional world dispatches rotate through foreign governments. Check **Situation → Campaign record** for previous choices and votes. Intelligence earned from dispatches lowers the chance of a setback.

Cold War West Germany also gets one 10% draw for **The Buenos Aires File** starting between days 50 and 84. This fictional alternate timeline offers prosecution, an international tribunal, or a constitutional crisis. The hearing follows seven days later. Missing the deadline never restores the regime.

**War room → Present case for war** opens the legislative forecast. Declarations, interventions and first strikes require a case. Respond to an incident, cite a staged pretext, support a belligerent or argue for preventive action. Rallying support costs 14 capital and adds 18 points even if the motion fails. The simulation requires a majority in each US chamber, one majority in other parliamentary systems, or an executive decree with a stability cost under autocratic rule. These are gameplay abstractions. Wars initiated against you and defensive retaliation retain their existing rules.

**Signals → Leadership** allows a sealed assassination order against a foreign government. The player can withdraw for five days. The inquiry follows nine days after the attempt. Succession and attribution are separate outcomes. Orders cost 22 capital and 24 treasury, with a 730-day cooldown after execution.

## Scripts

- `npm run dev` — local development server
- `npm test` — simulation unit tests
- `npm run build` — typecheck and production build
- `npm run preview` — preview the production build

## Map data

Country geometry is bundled from `world-atlas` and rendered locally. No map API key is required.
