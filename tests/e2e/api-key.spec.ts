import { test, expect } from "@playwright/test";

test("global Herb model switcher persists, sends X-Herb-Model across transports, and omits browser API key UI", async ({
  page,
}) => {
  const models: (string | undefined)[] = [];
  await page.route("**/api/run", async (route) => {
    models.push(route.request().headers()["x-herb-model"]);
    await route.fulfill({
      status: 502,
      json: { error: "Test provider unavailable" },
    });
  });
  await page.route("**/api/langchain-route", async (route) => {
    models.push(route.request().headers()["x-herb-model"]);
    await route.fulfill({
      status: 502,
      json: { error: "Test provider unavailable" },
    });
  });

  await page.goto("/simulations/doom");
  await expect(
    page.getByRole("button", { name: "API key settings", exact: true }),
  ).toHaveCount(0);

  const modelSelect = page.getByRole("combobox", { name: "Herb model" });
  await expect(modelSelect).toHaveValue("herb-latest");
  await modelSelect.selectOption("herb-omni");
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Herb model" }),
  ).toHaveValue("herb-omni");

  await page.getByRole("radio", { name: "Herb control", exact: true }).click();
  await page.getByRole("button", { name: "Start arena", exact: true }).click();
  await expect.poll(() => models.length, { timeout: 15000 }).toBe(1);

  await page.goto("/language/extraction");
  await page
    .getByRole("button", { name: "Run extraction", exact: true })
    .click();
  await expect.poll(() => models.length).toBeGreaterThan(1);

  await page.goto("/agents/langchain");
  await page
    .getByRole("button", { name: "Invoke LangChain tool", exact: true })
    .click();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "Test provider unavailable",
  );
  expect(models.every((m) => m === "herb-omni")).toBe(true);

  await page
    .getByRole("combobox", { name: "Herb model" })
    .selectOption("herb-latest");
  await page.goto("/simulations/doom");
  await page.getByRole("radio", { name: "Herb control", exact: true }).click();
  const count = models.length;
  await page.getByRole("button", { name: "Start arena", exact: true }).click();
  await expect.poll(() => models.length, { timeout: 15000 }).toBe(count + 1);
  expect(models.at(-1)).toBe("herb-latest");
});
