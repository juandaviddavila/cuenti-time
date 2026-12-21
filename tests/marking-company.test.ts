import assert from "node:assert/strict";
import { test } from "node:test";
import { markingCompanyId } from "../src/lib/marking-company";

test("only the platform administrator can choose the company", () => {
  const admin = { userId: "1", companyId: null, role: "SAAS_SUPER_ADMIN" as const };
  const client = { userId: "2", companyId: "4", role: "COMPANY_ADMIN" as const };
  assert.equal(markingCompanyId(admin, undefined), null);
  assert.equal(markingCompanyId(admin, 5n), 5n);
  assert.equal(markingCompanyId(client, 5n), 4n);
  assert.equal(markingCompanyId({ ...client, companyId: null }, 5n), null);
});
