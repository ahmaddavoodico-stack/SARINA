import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('farm dossier extractor keeps farmer evidence and soil/water measurements separated', async () => {
  const source = await read('supabase/functions/sarina-central-intelligence/_shared/farm-registration.ts');
  assert.match(source, /extract facts only from messages whose role is user\/farmer/i);
  assert.match(source, /Keep soil and water evidence strictly separate/i);
  assert.match(source, /never fill missing values with guesses/i);
  assert.match(source, /evidence_class.*farmer_reported/s);
});

test('farm dossier extractor preserves uncertainty and limits follow-up questions', async () => {
  const source = await read('supabase/functions/sarina-central-intelligence/_shared/farm-registration.ts');
  assert.match(source, /confidence/);
  assert.match(source, /missing_fields/);
  assert.match(source, /Ask at most one compact question pack/i);
  assert.match(source, /Do not mark a step complete unless the farmer has explicitly supplied/i);
});

test('conversation pipeline keeps language, knowledge retrieval and dossier extraction as separate capabilities', async () => {
  const source = await read('supabase/functions/sarina-central-intelligence/_shared/public-conversation.ts');
  assert.match(source, /buildSarinaLanguageGuide/);
  assert.match(source, /retrieveFaqCandidates/);
  assert.match(source, /retrieveDossierKnowledgeCandidates/);
  assert.match(source, /extractAndSaveFarmRegistration/);
  assert.match(source, /buildKnowledgeGapContext/);
});

test('market research distinguishes retail, wholesale and trade evidence', async () => {
  const source = await read('supabase/functions/sarina-central-intelligence/_shared/manus-market-research.ts');
  assert.match(source, /RETAIL\/STORE prices/i);
  assert.match(source, /WHOLESALE\/BULK prices separately/i);
  assert.match(source, /import unit value is not automatically a wholesale offer/i);
  assert.match(source, /observation\/publication date/i);
  assert.match(source, /source/i);
});

test('market research missions are idempotent and do not promote their own findings to trusted knowledge', async () => {
  const source = await read('supabase/functions/sarina-central-intelligence/_shared/manus-market-research.ts');
  assert.match(source, /request_key/);
  assert.match(source, /duplicate: true/);
  const policy = await read('docs/architecture/sci-agent-operations-health-and-review.md');
  assert.match(policy, /cannot set its own permissions or promote its own findings into trusted knowledge/i);
  assert.match(policy, /proposed promotion of new knowledge/i);
});

test('the Harness² integration remains an isolated evaluation layer, not a production runtime dependency', async () => {
  const architecture = await read('docs/architecture/sarina-harness2-improvement-layer.md');
  assert.match(architecture, /Do \*\*not\*\* install Harness² in the web client, Vercel production runtime, or Supabase Edge Functions/i);
  assert.match(architecture, /never routes live farmer traffic through Harness²/i);
  assert.match(architecture, /Propose–Probe–Compose/);
  assert.match(architecture, /human review/i);
  const packageJson = JSON.parse(await read('package.json'));
  assert.equal(packageJson.dependencies?.harness2, undefined);
  assert.equal(packageJson.devDependencies?.harness2, undefined);
});
