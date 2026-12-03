import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLANS, SERVICES } from "../src/modules/billing/plans.js";

/** The website (assets/js/plans.js) and the API must quote the same prices. */
const site = readFileSync(new URL("../../assets/js/plans.js", import.meta.url), "utf8");
const major = (minor: number) => String(minor / 100);

describe("price parity between website and API", () => {
  it("Pro", () => {
    expect(site).toContain(`USD: { month: ${major(PLANS.pro.price.USD.month)}, year: ${major(PLANS.pro.price.USD.year)} }`);
    expect(site).toContain(`INR: { month: ${major(PLANS.pro.price.INR.month)}, year: ${major(PLANS.pro.price.INR.year)} }`);
  });
  it("Career Cohort", () => {
    expect(site).toContain(`USD: { once: ${major(PLANS.cohort.price.USD.once)}, installment: ${major(PLANS.cohort.price.USD.installment)} }`);
    expect(site).toContain(`INR: { once: ${major(PLANS.cohort.price.INR.once)}, installment: ${major(PLANS.cohort.price.INR.installment)} }`);
  });
  it("Executive", () => expect(site).toContain(`USD: { once: ${major(PLANS.executive.price.USD.once)} }, INR: { once: ${major(PLANS.executive.price.INR.once)} }`));
  it("Starter package costs four times the consultation", () => expect(SERVICES.starter.INR).toBe(SERVICES.consultation.INR * 4));
});
