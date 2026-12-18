import { expect, test } from "@playwright/test";

/**
 * End-to-end smoke test against a running app (backend + frontend).
 * Emergency escalation uses the deterministic safety layer, so it does not
 * depend on an AI provider being configured.
 */

const password = "PlaywrightPass123";
const unique = `e2e.${Date.now()}@example.com`;

test("a new user can register, accept the disclaimer and get emergency guidance", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();

  await page.getByLabel("Full name").fill("E2E Patient");
  await page.getByLabel("Email address").fill(unique);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: /create account/i }).click();

  // First-run safety disclaimer blocks the app until acknowledged.
  const acknowledge = page.getByLabel(/I understand that MediGuard AI/i);
  if (await acknowledge.isVisible().catch(() => false)) {
    await acknowledge.check();
    await page.getByRole("button", { name: /continue|i understand|agree/i }).first().click();
  }

  await expect(page).toHaveURL(/\/app/);
  await page.goto("/app/chat");
  await expect(page.getByRole("heading", { name: /ask the assistant|health assistant|assistant/i }).first()).toBeVisible();

  const composer = page.getByLabel("Message");
  await composer.fill("I have crushing chest pain and shortness of breath");
  await page.keyboard.press("Enter");

  await expect(page.getByText(/emergency/i).first()).toBeVisible();
  await expect(page.getByText(/112|108|emergency/i).first()).toBeVisible();
});

test("login rejects invalid credentials with a clear message", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("nobody@example.com");
  await page.getByLabel("Password").fill("WrongPassword123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible({ timeout: 15_000 });
});
