import { realSetAside, submitVia, whoCanBid } from "@/lib/bid-guide";
import { describe, expect, it } from "vitest";
import { contactsOf, everydaySupply, statedValueIn } from "@/lib/feed-view";

describe("contactsOf", () => {
  it("keeps a normal contact and formats the phone", () => {
    expect(contactsOf([{ type: "primary", fullName: "Carlos Jaquez", email: "Carlos.Jaquez@va.gov", phone: "9152171249" }])).toEqual([
      { name: "Carlos Jaquez", title: undefined, email: "carlos.jaquez@va.gov", phone: "(915) 217-1249", note: undefined, primary: true },
    ]);
  });
  it("turns a phone number in the name field into the phone", () => {
    const [c] = contactsOf([{ type: "primary", fullName: "Telephone: 6146930591", email: "ANDREW.ETHEREDGE@DLA.MIL" }]);
    expect(c.name).toBeUndefined();
    expect(c.phone).toBe("(614) 693-0591");
    expect(c.email).toBe("andrew.etheredge@dla.mil");
  });
  it("turns instructions in the name field into a note", () => {
    const [c] = contactsOf([{ type: "primary", fullName: "Questions regarding this solicitation should be emailed to the buyer listed in block 5 of the solicitation document.", email: "DibbsBSM@dla.mil" }]);
    expect(c.name).toBeUndefined();
    expect(c.note).toMatch(/^Questions regarding/);
  });
  it("puts the primary contact first", () => {
    const list = contactsOf([{ type: "secondary", fullName: "B Person", email: "b@x.gov" }, { type: "primary", fullName: "A Person", email: "a@x.gov" }]);
    expect(list.map((c) => c.name)).toEqual(["A Person", "B Person"]);
  });
});

describe("statedValueIn", () => {
  it("reads a range next to value words", () => {
    const v = statedValueIn("The estimated magnitude of this project is between $1,000,000 and $5,000,000.");
    expect(v).toMatchObject({ amount: 5_000_000, low: 1_000_000, high: 5_000_000 });
    expect(v?.quote).toContain("$1,000,000 and $5,000,000");
  });
  it("reads millions written as words", () => {
    expect(statedValueIn("Total estimated value: $2.5 million over five years.")?.amount).toBe(2_500_000);
  });
  it("ignores small fees and amounts without value words", () => {
    expect(statedValueIn("A $25 fee applies. Offerors shall submit $500,000 of bonding proof.")).toBeUndefined();
  });
  it("accepts any amount in a title", () => {
    expect(statedValueIn("$465M SPK SMALL BUSINESS MATOC FOR DBB/DB CONSTRUCTION", true)?.amount).toBe(465_000_000);
  });
});

describe("everydaySupply", () => {
  it("keeps ordinary goods", () => {
    expect(everydaySupply({ psc: "8540", title: "Toilet tissue, 2-ply" })).toBe(true);
    expect(everydaySupply({ psc: "7350", title: "Disposable cups" })).toBe(true);
    expect(everydaySupply({ psc: "8145", title: "81--CONTAINER,SHIPPING" })).toBe(true);
  });
  it("drops weapon-system parts, services and sensitive titles", () => {
    expect(everydaySupply({ psc: "1005", title: "Rifle parts" })).toBe(false);
    expect(everydaySupply({ psc: "4730", title: "47--STRAINER,SEDIMENT" })).toBe(false);
    expect(everydaySupply({ psc: "S201", title: "Custodial services" })).toBe(false);
    expect(everydaySupply({ psc: "8415", title: "Tactical cold weather gear" })).toBe(false);
    expect(everydaySupply({ psc: "7510", title: "Office supplies (Secret clearance required)" })).toBe(false);
    expect(everydaySupply({ psc: "8470", title: "Body armor plates" })).toBe(false);
    expect(everydaySupply({ psc: "7510", title: "Office supplies", restricted: true })).toBe(false);
  });
});

describe("set-aside helpers", () => {
  it("treats SAM.gov's 'No Set aside used' as none", () => {
    expect(realSetAside("No Set aside used")).toBeUndefined();
    expect(realSetAside("Small Business Set Aside - Total")).toBe("Small Business Set Aside - Total");
    expect(whoCanBid(realSetAside("No Set aside used"))).toMatch(/Any registered business/);
    expect(whoCanBid("Service-Disabled Veteran-Owned Small Business (SDVOSB) Set-Aside (FAR 19.14)")).toMatch(/service-disabled/);
    expect(submitVia({ agency: "Defense Logistics Agency" })).toMatch(/DIBBS/);
  });
});
