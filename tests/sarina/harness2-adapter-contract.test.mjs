import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('Harness2 shadow endpoint is admin-only, read-only, and uses SARINA provider configuration', async () => {
  const source = await read('supabase/functions/sarina-harness2-adapter/index.ts');
  assert.match(source, /verify/i);
  assert.match(source, /auth\.getUser\(\)/);
  assert.match(source, /rpc\("is_sarina_admin"\)/);
  assert.match(source, /GROQ_API_KEY/);
  assert.match(source, /openai\/gpt-oss-20b/);
  assert.match(source, /operation !== "execute" && operation !== "improve"/);
  assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY|dispatchSarinaMarketResearch|\.from\("/);
  assert.match(source, /IMMUTABLE_GUARDRAILS/);
});

test('SARINA adapter invokes the upstream Harness2 core with synthetic-only cases and a hard call cap', async () => {
  const adapter = await read('scripts/harness2/sarina_adapter.py');
  const runner = await read('scripts/harness2/run_sarina.py');
  assert.match(adapter, /from harness2\.core\.proposer import Proposer/);
  assert.match(adapter, /from harness2\.substrate\.opencode import OpencodeSubstrate/);
  assert.match(adapter, /SARINA_HARNESS2_MAX_PROVIDER_CALLS/);
  assert.match(adapter, /def task_files\(self, task_id: str\) -> Path \| None:\s*return None/s);
  assert.match(adapter, /def score\(self, run_dir: Path, task_id: str\)/);
  assert.match(runner, /run_domain\(/);
  assert.match(runner, /modes=\("seq",\)/);
  assert.match(runner, /production_writes.*False/);
  assert.match(runner, /manus_dispatch.*False/);
});

test('SARINA Harness2 evaluation corpus contains only synthetic fixture data', async () => {
  const dir = new URL('../../tests/sarina/harness2/cases/', import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith('.json'));
  assert.equal(files.length, 3);
  for (const file of files) {
    const value = JSON.parse(await readFile(new URL(file, dir), 'utf8'));
    assert.equal(typeof value.id, 'string');
    assert.ok(['dossier', 'conversation', 'market'].includes(value.engine));
    assert.ok(!JSON.stringify(value).match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i));
    assert.ok(!JSON.stringify(value).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i));
  }
});

test('model-backed workflow pins upstream Harness2 and never writes production source', async () => {
  const workflow = await read('.github/workflows/sarina-harness2-adapter.yml');
  assert.match(workflow, /6868817518876de8fd170c6a8354daca273b6191/);
  assert.match(workflow, /SARINA_HARNESS2_ADMIN_JWT/);
  assert.match(workflow, /SUPABASE_PUBLISHABLE_KEY/);
  assert.match(workflow, /SARINA_HARNESS2_MAX_PROVIDER_CALLS: '24'/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
});
