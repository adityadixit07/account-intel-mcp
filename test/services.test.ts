import { describe, it, expect } from "vitest";
import { companyService } from "../src/services/companyService.js";
import { contactService } from "../src/services/contactService.js";
import { enrichmentService } from "../src/services/enrichmentService.js";
import { exportService } from "../src/services/exportService.js";
import { NotFoundError } from "../src/errors.js";

describe("companyService", () => {
  it("searches and respects the limit", () => {
    const results = companyService.search({ query: "a", limit: 3 });
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(3);
    expect(results[0]).toHaveProperty("id");
    expect(results[0]).toHaveProperty("employees");
  });

  it("gets a company by id", () => {
    const [first] = companyService.search({ query: "a", limit: 1 });
    const detail = companyService.get(first!.id);
    expect(detail.id).toBe(first!.id);
    expect(detail).toHaveProperty("website");
  });

  it("throws NotFound for an unknown company", () => {
    expect(() => companyService.get("cmp_nope")).toThrow(NotFoundError);
  });
});

describe("contactService", () => {
  it("lists contacts for a company without leaking PII", () => {
    const [company] = companyService.search({ query: "a", limit: 1 });
    const contacts = contactService.searchByCompany(company!.id);
    expect(contacts.length).toBeGreaterThan(0);
    expect(contacts[0]).toEqual({ id: expect.any(String), name: expect.any(String), title: expect.anything() });
    expect(contacts[0]).not.toHaveProperty("email"); // PII withheld until enrichment
  });

  it("throws NotFound for an unknown company", () => {
    expect(() => contactService.searchByCompany("cmp_nope")).toThrow(NotFoundError);
  });
});

describe("enrichmentService", () => {
  it("reveals PII for a real contact", () => {
    const [company] = companyService.search({ query: "a", limit: 1 });
    const [contact] = contactService.searchByCompany(company!.id);
    const enriched = enrichmentService.enrich(contact!.id, "test-client");
    expect(enriched.email).toContain("@");
    expect(enriched.linkedin).toContain("linkedin.com");
  });

  it("throws NotFound for an unknown contact", () => {
    expect(() => enrichmentService.enrich("cnt_nope", "test-client")).toThrow(NotFoundError);
  });
});

describe("exportService", () => {
  it("creates an export and renders CSV for the token", () => {
    const [company] = companyService.search({ query: "a", limit: 1 });
    const contacts = contactService.searchByCompany(company!.id);
    const { downloadUrl, count } = exportService.create(contacts.map((c) => c.id));
    expect(count).toBe(contacts.length);
    const token = downloadUrl.split("/").pop()!;
    const { csv, filename } = exportService.renderCsv(token);
    expect(filename).toMatch(/\.csv$/);
    expect(csv.split("\n")[0]).toContain("email");
    expect(csv.split("\n").length).toBe(contacts.length + 1); // header + rows
  });

  it("throws NotFound for an unknown export token", () => {
    expect(() => exportService.renderCsv("deadbeef")).toThrow(NotFoundError);
  });
});
