import test from 'node:test';
import assert from 'node:assert/strict';
import { ArcDraw, ArcDrawError } from '../src/index.js';

function response(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

test('ArcDraw sends bearer key and returns the API data envelope', async () => {
  let captured;
  const client = new ArcDraw({
    apiKey: 'arc_live_test_key_12345678901234567890',
    baseUrl: 'https://api.example.test/api/v1/developer/v1/',
    fetch: async (url, options) => {
      captured = { url, options };
      return response({ success: true, data: { user: { id: 'u1' }, workspaceId: 'w1', scopes: ['projects:read'] } });
    }
  });
  const result = await client.me();
  assert.deepEqual(result.user, { id: 'u1' });
  assert.equal(captured.url, 'https://api.example.test/api/v1/developer/v1/me');
  assert.equal(captured.options.headers.Authorization, 'Bearer arc_live_test_key_12345678901234567890');
});

test('ArcDraw rejects invalid constructor credentials', () => {
  assert.throws(() => new ArcDraw({ apiKey: '' }), TypeError);
});

test('ArcDraw normalizes API error responses', async () => {
  const client = new ArcDraw({ apiKey: 'arc_live_test_key_12345678901234567890', fetch: async () => response({ error: { code: 'API_SCOPE_REQUIRED', message: 'Missing scope.' } }, 403) });
  await assert.rejects(client.projects.list(), (error) => {
    assert.ok(error instanceof ArcDrawError);
    assert.equal(error.status, 403);
    assert.equal(error.code, 'API_SCOPE_REQUIRED');
    return true;
  });
});

test('ArcDraw exposes workspace project, task, team, channel, and resource methods', async () => {
  const calls = [];
  const client = new ArcDraw({ apiKey: 'arc_live_test_key_12345678901234567890', fetch: async (url, options) => {
    calls.push({ url, options });
    return response({ data: { projects: [], teams: [], tasks: [], channels: [], resources: [] } });
  } });
  await client.projects.list();
  await client.teams.list();
  await client.tasks.list({ status: 'in_progress' });
  await client.channels.list();
  await client.resources.list();
  assert.equal(calls.length, 5);
  assert.match(calls[2].url, /tasks\?status=in_progress$/);
});

test('ArcDraw maps aborts into a timeout error', async () => {
  const client = new ArcDraw({ apiKey: 'arc_live_test_key_12345678901234567890', timeout: 1, fetch: (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))) });
  await assert.rejects(client.me(), (error) => error.code === 'ARCDRAW_TIMEOUT');
});

test('ArcDraw exposes team membership, milestone, channel, activity and integration operations', async () => {
  const calls = [];
  const client = new ArcDraw({
    apiKey: 'arc_live_test_key_12345678901234567890',
    fetch: async (url, options) => {
      calls.push({ url, options });
      return response({ data: { team: {}, milestone: {}, channel: {}, message: {}, activity: [], resource: {} } });
    }
  });
  await client.teams.addMember('team/1', { email: 'member@example.com' });
  await client.teams.removeMember('team/1', 'user 1');
  await client.projects.createMilestone('project 1', { title: 'Beta' });
  await client.projects.updateMilestone('project 1', 'milestone 1', { status: 'completed' });
  await client.channels.create({ name: 'announcements', type: 'public' });
  await client.channels.createDirectMessage('user 1');
  await client.channels.send('channel 1', 'A reply', 'message 1');
  await client.activity.list('project 1');
  await client.resources.linkGithubRepository({ url: 'https://github.com/example/repo' });
  await client.resources.importFigmaSelection({ fileKey: 'abc123', fileName: 'Design file' });
  assert.equal(calls.length, 10);
  assert.match(calls[0].url, /\/teams\/team%2F1\/members$/);
  assert.equal(calls[2].options.method, 'POST');
  assert.match(calls[6].url, /\/channels\/channel%201\/messages$/);
  assert.equal(JSON.parse(calls[6].options.body).parentId, 'message 1');
  assert.match(calls[7].url, /projectId=project%201$/);
});

test("ArcDraw links existing cloud Rooms to projects", async () => {
  const calls = [];
  const client = new ArcDraw({ apiKey: "arc_live_12345678901234567890", fetch: async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ success: true, data: { boards: [], board: { id: "board-1" }, unlinked: true } }) };
  } });
  await client.boards.list();
  await client.projects.boards("project-1");
  await client.projects.linkBoard("project-1", "board-1");
  await client.projects.unlinkBoard("project-1", "board-1");
  assert.match(calls[0].url, /\/boards$/);
  assert.match(calls[1].url, /\/projects\/project-1\/boards$/);
  assert.deepEqual(JSON.parse(calls[2].options.body), { boardId: "board-1" });
  assert.equal(calls[3].options.method, "DELETE");
});
