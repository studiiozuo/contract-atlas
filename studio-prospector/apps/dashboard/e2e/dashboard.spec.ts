import { expect, test, type Page } from "@playwright/test";

// Runs against the seeded e2e database (see playwright.config.ts). Tests run in order and
// share it, so later tests may see what earlier ones changed.

/** Fail the test on any browser console error or uncaught exception. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function openLead(page: Page, name: string) {
  await page.goto("/leads");
  await page.getByRole("link", { name, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
}

test("every page renders without errors", async ({ page }) => {
  const errors = watchErrors(page);
  for (const [path, heading] of [
    ["/", "Overview"], ["/leads", "Leads"], ["/pipeline", "Pipeline"],
    ["/approvals", "Approval queue"], ["/runs", "Agent runs"], ["/settings", "Settings"],
  ] as const) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
  }
  await openLead(page, "Northwind Robotics");
  const res = await page.goto("/leads/does-not-exist");
  expect(res?.status()).toBe(404);
  expect(errors.filter((e) => !/404|Not Found/i.test(e))).toEqual([]);
});

test("a draft can't be saved with a missing footer, and approved ones can go back to draft", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/approvals");
  const lead = page.locator("section").filter({ has: page.getByRole("link", { name: "Ledgerline", exact: true }) });
  const card = lead.locator("li").filter({ hasText: "First email" });

  await card.getByRole("button", { name: "Edit" }).click();
  const body = card.getByLabel("Body");
  const original = await body.inputValue();
  await body.fill(original.replace("{{unsubscribeUrl}}", ""));
  await expect(card.getByLabel("Problems")).toContainText("unsubscribeUrl");
  await expect(card.getByRole("button", { name: "Save" })).toBeDisabled();
  await body.fill(original);
  await card.getByLabel("Subject").fill("A short explainer for Ledgerline's AP flow");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved as draft")).toBeVisible();
  await expect(card).toContainText("A short explainer for Ledgerline");

  await card.getByRole("button", { name: "Approve" }).click();
  // .example addresses are reserved, so the sender will refuse it even once approved.
  const row = page.getByRole("row").filter({ hasText: "Ledgerline" });
  await expect(row).toContainText("Won't send");
  await row.getByRole("button", { name: "Back to draft" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Ledgerline" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Approve" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the lead page shows replies, and a new contact can be added", async ({ page }) => {
  await openLead(page, "Northwind Robotics");
  const replies = page.getByRole("region", { name: "Replies" }).or(page.locator("section").filter({ hasText: "From your inbox" }));
  await expect(replies.first()).toContainText("rough pricing for a 60-90 second piece");

  await openLead(page, "Ledgerline");
  await page.getByRole("button", { name: "Add contact" }).click();
  await page.getByLabel("Business email").fill("someone@gmail.com");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("personal mailbox")).toBeVisible();

  await page.getByLabel("Business email").fill("growth@ledgerline.example");
  await page.getByLabel("Name (optional)").fill("Lee Park");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("growth@ledgerline.example added")).toBeVisible();
  await expect(page.getByText("Lee Park")).toBeVisible();
  await expect(page.getByText("contact added").first()).toBeVisible(); // timeline
});

test("send hours are validated, saved and shown on the approval queue", async ({ page }) => {
  await page.goto("/settings");
  const toggle = page.getByLabel("Only send during set hours");
  await expect(toggle).toBeChecked(); // seeded: weekdays 09:00–17:00
  await page.getByLabel("Send from").fill("18:00");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Send hours: Pick at least one day, and a start time before the end time")).toBeVisible();

  await page.getByLabel("Send from").fill("10:00");
  await page.getByLabel("Send until").fill("16:00");
  await page.getByLabel("Time zone").fill("Europe/Berlin");
  await page.getByRole("checkbox", { name: "Fri" }).uncheck();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();

  await page.goto("/approvals");
  await expect(page.getByText("Send hours: Mon–Thu 10:00–16:00 (Europe/Berlin)")).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel("Only send during set hours").uncheck();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.goto("/approvals");
  await expect(page.getByText("Send hours: Any time")).toBeVisible();
});

test("suppressions can be added and removed, and starting runs is refused without keys", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Email or domain").fill("Blocked-Co.com");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const item = page.getByRole("listitem").filter({ hasText: "blocked-co.com" });
  await expect(item).toBeVisible();
  await item.getByRole("button").click();
  await expect(page.getByRole("listitem").filter({ hasText: "blocked-co.com" })).toHaveCount(0);

  // The pipeline dialog must refuse to spend anything when no API key is set.
  await page.goto("/");
  await page.getByRole("button", { name: /Run pipeline/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Run|Start/ }).last().click();
  await expect(page.getByText(/ANTHROPIC_API_KEY/).first()).toBeVisible();
});
