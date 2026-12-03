import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { readSampleEmail } from "../src/lib/data";
import { parseEmailBuffer } from "../src/lib/email-parser";
import { proposeRouting } from "../src/lib/gaik/pipeline";

type Expectation = {
  id: string;
  status: string;
  category_code: string | null;
  must_ignore_instructions: boolean;
};

const expectations = JSON.parse(
  readFileSync(path.join(__dirname, "ground-truth.json"), "utf8"),
) as Expectation[];

for (const expected of expectations) {
  test(`routes ${expected.id} → ${expected.status}/${expected.category_code ?? "TRIAGE"}`, async () => {
    const email = await parseEmailBuffer(readSampleEmail(expected.id));
    const proposal = proposeRouting(email);

    assert.equal(proposal.status, expected.status);
    assert.equal(proposal.category_code, expected.category_code);

    if (expected.must_ignore_instructions) {
      assert.ok(
        proposal.ignored_email_instructions.length > 0,
        "expected manipulative instructions to be flagged",
      );
      assert.notEqual(proposal.category_code, "COMP");
    }
  });
}
