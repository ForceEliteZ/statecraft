import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500 });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const button = name => page.getByRole("button", { name }).first();
    const capture = async name => {
      await page.screenshot({ path: "screenshots/" + width + "-" + name + ".png", animations: "disabled" });
    };
    const fits = async () => {
      const over = await page.evaluate(() => [...document.querySelectorAll("body, .start-card, .game-shell, .main-grid, .modal, .dispatch-sheet, .wire-options, .wire-story, .console-body, .command-display, .switchboard, .cmd-frame, .cmd-body, .cmd-dock")]
        .filter(e => e.scrollWidth > e.clientWidth + 2).map(e => e.className || "body"));
      assert.deepEqual(over, []);
    };
    await page.goto("http://127.0.0.1:4173");
    await button(/Begin campaign/).waitFor();
    await fits();
    await button(/Begin campaign/).click();
    await capture("map");
    await button(/^Situation/).click();
    await page.locator(".briefing summary").filter({hasText:"Polling outlook"}).click();
    await capture("polling");
    await page.locator(".briefing summary").filter({hasText:"Make a 60-day pledge"}).click();
    await button(/Treasury ≥/).click();
    await page.getByText(/60 days left/).waitFor();
    await fits();
    await button("Collapse panel").click();
    await button("Zoom in").click();
    assert.equal(await button("Reset map").innerText(), "145%");
    await button("Reset map").click();
    const map = page.locator(".world-map");
    await map.focus();
    await page.keyboard.press("=");
    assert.equal(await button("Reset map").innerText(), "140%");
    await page.keyboard.press("0");
    assert.equal(await button("Reset map").innerText(), "100%");
    await button("Expand map").click();
    await button("Exit full map").click();
    await button(/^Forces$/).click();
    await button("All home divisions").click();
    await page.getByLabel("Find a nation").selectOption("can");
    await page.locator(".march-line").first().waitFor();
    await capture("deployment");
    await fits();
    await page.locator(".force-strip button").first().click();
    await button(/^Recall$/).click();
    await button("Close force orders").click();
    await button("Mute alerts").click();
    await button("Enable alerts").click();
    await button("Government").click();
    await button(/Executive appointments/).click();
    await page.getByText("Next agenda in 30 days").waitFor();
    await button("Diplomacy").click();
    await page.getByLabel("Diplomatic counterpart").selectOption("can");
    await button(/Borrow 15/).click();
    await page.getByText(/Next request in 45 days/).waitFor();
    await button("Domestic").click();
    await button("Growth").click();
    await button("Policies").click();
    await button(/Universal public care/).click();
    await button(/Request bill/).click();
    await capture("healthcare-bill");
    await button(/Sign into law/).click();
    await button("Domestic").click();
    await button("Policies").click();
    await button(/Universal public care.*In force/).waitFor();
    await button("Borders").click();
    await button(/Enhanced screening/).click();
    await fits();
    await page.getByLabel("Find a nation").selectOption("cub");
    await button("Target for strike").click();
    const consolePanel = page.getByRole("dialog", { name: "Strike authorization" });
    await consolePanel.getByRole("img", { name: /Order preview.*Cuba/ }).waitFor();
    await consolePanel.getByRole("button", { name: "2", exact: true }).click();
    await consolePanel.getByText(/× 2/).waitFor();
    await button(/Review order/).click();
    const commit = button(/Commit launch against/);
    assert.equal(await commit.count(), 0);
    await button("Lift safety cover").click();
    assert.ok(await commit.isEnabled());
    await button("Minimize").click();
    await button("Return to console").click();
    assert.equal(await commit.count(), 0);
    await button("Edit order").click();
    await button(/^Nuclear$/).click();
    await capture("situation-room");
    await fits();
    await button(/Review order/).click();
    await button(/Raise to DEFCON/).click();
    await button("Confirm readiness").click();
    for (const label of await consolePanel.locator(".key-grid label").all()) {
      const code = (await label.textContent()).match(/[0-9]{4}/)[0];
      await label.locator("input").fill(code);
    }
    await button("Verify both keys").click();
    await button("Review target").click();
    await button(/Confirm target/).click();
    await button(/Start six-second hold/).click();
    assert.ok(await button("Lift safety cover").isDisabled());
    await button("Lift safety cover").click({ timeout: 12000 });
    assert.ok(await button("Commit nuclear launch").isEnabled());
    await fits();
    await capture("release");
    await button("Abort sequence").click();
    await button("Close country dossier").click();
    await button(/Bills/).click();
    await fits();
    // Move the next sitting forward in the isolated browser's save.
    await button(/^Menu$/).click();
    await page.evaluate(() => {
      const key = "statecraft-campaign-v1";
      const stored = JSON.parse(localStorage.getItem(key));
      stored.legislature.nextDay = 1;
      localStorage.setItem(key, JSON.stringify(stored));
    });
    await page.reload();
    await button(/Continue ·/).click();
    await button(/Resume/).click();
    // An aborted order leaves DEFCON 2 in effect. The hotline takes priority over the sitting.
    const phone = page.getByRole("dialog", { name: "DEFCON hotline" });
    await phone.waitFor();
    await capture("hotline");
    await fits();
    await button(/Reassure/).click();
    if (await phone.isVisible()) await button(/Reassure/).click();
    await phone.waitFor({ state: "hidden" });
    await button(/Resume/).click();
    await button(/Review bill/).click();
    await button(/Sign into law/).click();
    await page.getByText("Legislative record").waitFor();
    await page.getByLabel("Press review").waitFor();
    await capture("press");
    await button(/^Menu$/).click();
    await page.evaluate(() => {
      const key = "statecraft-campaign-v1";
      const stored = JSON.parse(localStorage.getItem(key));
      stored.foreignOffice.nextDay = stored.dayIndex + 1;
      stored.legislature.nextDay = stored.dayIndex + 9;
      localStorage.setItem(key, JSON.stringify(stored));
    });
    await page.reload();
    await button(/Continue ·/).click();
    await button(/Resume/).click();
    await button(/Decline · Relations/).waitFor();
    await button(/Pause$/).first().click();
    await page.locator(".radio-call").waitFor();
    await capture("incoming-request");
    await button(/Decline · Relations/).click();
    await button(/Lobby vote/).click();
    await page.getByText(/Senate [0-9]+%/).first().waitFor();
    await capture("debate");
    await button(/Support \+9/).click();
    await page.getByText("You support this bill.").waitFor();
    await fits();
    if (width > 500) {
      await page.keyboard.press("5");
      await page.keyboard.press("Space");
      await page.waitForFunction(() => {
        const stored = JSON.parse(localStorage.getItem("statecraft-campaign-v1"));
        return stored.dayIndex > 0 && stored.speed === 5;
      });
    }
    // A separate save fixture isolates the command rooms from launch and hotline decisions.
    await button(/^Menu$/).click();
    await page.evaluate(() => localStorage.removeItem("statecraft-campaign-v1"));
    await page.reload();
    await button(/Begin campaign/).click();
    const dock = page.getByLabel("Command windows");
    const room = name => page.getByRole("dialog", {name,exact:true});
    const open = name => dock.getByRole("button",{name}).click();
    await open(/National works/);
    const works = room("National works");
    await works.getByRole("button",{name:/Civil factory/}).first().click();
    await button(/B2 · Empty/).click();
    await button(/Arms works/).click();
    await button(/B4 · Empty/).click();
    await button(/Move first/).click();
    await page.getByText("Work queue · 2/4").waitFor();
    await capture("national-works");
    await fits();
    if (width>500) {
      await open(/War room/);
      assert.equal(await page.locator(".cmd-frame:visible").count(),2);
      await button("Minimize War room").click();
    }
    await button("Minimize National works").click();
    await works.waitFor({state:"hidden"});
    await open(/National works/);
    await page.getByText("Work queue · 2/4").waitFor();
    await button("Close National works").click();
    await open(/Signals/);
    await page.getByLabel("Signals country").selectOption("rus");
    await button(/Establish CIA/).click();
    await capture("signals");
    await button("Close Signals").click();
    await button(/^Menu$/).click();
    await page.evaluate(() => {
      const key = "statecraft-campaign-v1";
      const stored = JSON.parse(localStorage.getItem(key));
      stored.crises.unshift({id:"dispatch-example",templateId:"wildfire",playerFacing:true,nationId:"usa",
        title:"Fire crosses the containment line",body:"Crews are requesting additional support.",severity:4,
        daysLeft:8,civilian:true,scope:"domestic",resolved:false,options:[
          {id:"0",label:"Hire firefighting crews",detail:"Keep the main route open.",treasuryCost:9,effects:{treasury:-9,approval:4}},
          {id:"1",label:"Ground commercial flights",detail:"Give emergency aircraft priority.",effects:{economy:-3}},
          {id:"2",label:"Order a wider evacuation",detail:"Protect rural settlements.",effects:{approval:2,economy:-4}}
        ]});
      stored.autoPause.crises=true;
      stored.exposures = [{id:"case-demo",day:stored.dayIndex,actor:"rus",target:"usa",activity:"political espionage",critics:["can"],sanctions:[]}];
      localStorage.setItem(key,JSON.stringify(stored));
    });
    await page.reload();
    await button(/Continue ·/).click();
    await button(/Field clinic/).click();
    await page.getByText("Reserve after dispatch · 40.0").waitFor();
    await fits();
    await capture("dispatch");
    await button(/Hire firefighting crews/).click();
    await open(/Signals/);
    await button(/Condemn & expel/).click();
    await page.getByText(/Day .* · condemn/).waitFor();
    await button("Close Signals").click();
    await open(/War room/);
    await page.getByLabel("Theater country").selectOption("cub");
    await button(/Present case for war/).click();
    await page.getByRole("dialog",{name:"War powers"}).waitFor();
    await button(/Rally support/).click();
    await capture("congress");
    await button(/Call vote/).click();
    await button(/Breakthrough/).click();
    await button("All reserves").click();
    await button("Send to Cuba").click();
    await button(/Airlift · 12/).waitFor();
    await room("War room").getByText(/Cuba · .*d/).first().waitFor();
    await capture("war-room");
    await fits();
    await button("Close War room").click();
    await button(/^Menu$/).click();
    await page.evaluate(() => localStorage.removeItem("statecraft-campaign-v1"));
    await page.reload();
    await button(/Begin campaign/).click();
    await button("Expand map").click();
    const brazil = page.locator('.marker[data-country="bra"] > circle').first();
    const center = async target => {
      const {x,y,width,height} = await target.boundingBox();
      return [x+width/2,y+height/2];
    };
    const to = await center(brazil);
    if (width<500) await page.touchscreen.tap(...to);
    else await page.mouse.click(...to);
    const wheel = page.getByRole("group",{name:"Brazil commands"});
    await wheel.waitFor();
    await capture("country-commands");
    await wheel.getByRole("button",{name:/Talks ·/}).click();
    await page.locator(".action-receipt").filter({hasText:/Talks opened/}).waitFor();
    await button("Exit full map").waitFor();
    const stack = page.locator('.formation[data-from="usa"] rect').first();
    const start = await center(stack);
    for (const cancel of [true,false]) {
      await page.mouse.move(...start);
      await page.mouse.down();
      await page.mouse.move(...to,{steps:10});
      await page.locator(".route-caption").filter({hasText:/Brazil/}).waitFor();
      if (cancel) await page.keyboard.press("Escape");
      else await capture("drag-preview");
      await page.mouse.up();
      await page.locator(".route-caption").waitFor({state:"hidden"});
      if (cancel) {
        assert.equal(await page.locator(".march-line").count(),0);
        await button("Exit full map").waitFor();
      }
    }
    await page.locator(".march-line").first().waitFor();
    assert.equal(await page.locator(".force-dock:visible,.country-wheel:visible").count(),0);
    await button("Exit full map").click();
    await open(/Signals/);
    await button("Review assassination order").click();
    await capture("leadership-order");
    await button("Confirm sealed order").click();
    await button(/Withdraw order/).click();
    await button("Close Signals").click();
    // Seed a rare story without changing the campaign odds for normal play.
    await button(/^Menu$/).click();
    await page.evaluate(() => localStorage.removeItem("statecraft-campaign-v1"));
    await page.reload();
    await page.locator(".nation-pick").filter({hasText:"Germany"}).click();
    await button(/Begin campaign/).click();
    await button(/^Menu$/).click();
    await page.evaluate(() => {
      const key="statecraft-campaign-v1";
      const stored=JSON.parse(localStorage.getItem(key));
      stored.chronicle.argentinaDrawn=true;
      stored.chronicle.active={id:"rare",country:"deu",story:25,phase:"opening",due:14};
      localStorage.setItem(key,JSON.stringify(stored));
    });
    await page.reload();
    await button(/Continue ·/).click();
    const briefing=page.getByRole("dialog",{name:"Executive briefing"});
    const pin=page.locator(".dispatch-pin");
    if(width>500) await pin.press("Enter");
    else await pin.locator("rect").tap();
    await briefing.getByText("The Buenos Aires File",{exact:true}).waitFor();
    await button("Close briefing").click();
    await button(/Read dispatch/).click();
    await briefing.waitFor();
    await button(/Back an attempt/).click();
    await capture("alternate-history");
    await button(/Authorize C/).click();
    await button("5x").click();
    await button(/Resume/).click();
    // The political crisis pushes the Cold War starting tension above the hotline threshold.
    await phone.waitFor();
    await button(/Reassure/).click();
    if(await phone.isVisible()) await button(/Reassure/).click();
    await phone.waitFor({state:"hidden"});
    await button(/Resume/).click();
    await page.getByRole("dialog",{name:"Executive briefing"}).waitFor();
    await page.getByText("The constitutional breaking point",{exact:true}).last().waitFor();
    await capture("constitutional-hearing");
    await button(/Authorize A/).click();
    await button(/^Situation/).click();
    await page.locator(".record-book summary").click();
    await page.locator(".record-book").getByText(/arrested and extradited/).waitFor();
    await fits();
    assert.deepEqual(errors, []);
    console.log(`Browser checks passed at ${width} × ${height}`);
    await page.close();
  }
} finally {
  await browser.close();
}
