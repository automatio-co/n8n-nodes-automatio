const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const { NodeApiError } = require('n8n-workflow');
const { Automatio } = require('../dist/nodes/Automatio/Automatio.node.js');
const { AutomatioApi } = require('../dist/credentials/AutomatioApi.credentials.js');

/** n8n's execute context, with a scripted API instead of the network. */
function context(params, answers, { continueOnFail = false, items = 1 } = {}) {
	const calls = [];
	return {
		calls,
		getInputData: () => Array.from({ length: items }, () => ({ json: {} })),
		getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
		getNode: () => ({ id: 'node-1', name: 'Automatio', type: 'automatio', typeVersion: 1 }),
		getWorkflow: () => ({ id: 'wf-1' }),
		getExecutionId: () => 'exec-1',
		getExecutionCancelSignal: () => undefined,
		onExecutionCancellation: () => () => {},
		getWorkflowDataProxy: () => ({ $runIndex: 0 }),
		continueOnFail: () => continueOnFail,
		helpers: {
			async httpRequestWithAuthentication(credential, options) {
				calls.push({ credential, ...options });
				const answer = answers.shift();
				if (answer instanceof Error) throw answer;
				assert.ok(answer, `unexpected call to ${options.url}`);
				return answer;
			},
		},
	};
}
const run = (ctx) => new Automatio().execute.call(ctx).then(([out]) => out);

test('web search returns one item for each result', async () => {
	const ctx = context({ resource: 'webSearch', operation: 'search', query: 'heat pumps', options: { country: 'de' } }, [
		{ success: true, data: { results: [
			{ title: 'A', url: 'https://a.example', description: 'x', content: '', usage: { tokens: 1 }, date: 'Dec 8, 2026' },
			{ title: 'B', url: 'https://b.example', description: 'y', content: '' },
		] }, automatio: { credits_charged: 1 } },
	]);
	const out = await run(ctx);
	assert.deepEqual(ctx.calls[0].body, { tool: 'web_search', params: { query: 'heat pumps', country: 'de' } });
	assert.deepEqual(out.map((o) => o.json), [
		{ position: 1, title: 'A', url: 'https://a.example', description: 'x', date: 'Dec 8, 2026' },
		{ position: 2, title: 'B', url: 'https://b.example', description: 'y' },
	]);
	assert.deepEqual(out[1].pairedItem, { item: 0 });
});

test('reading a page returns its content and what it cost', async () => {
	const ctx = context({ resource: 'webPage', operation: 'read', url: 'https://example.com' }, [
		{ success: true, data: { url: 'https://example.com/', title: 'Example Domain', content: 'Hi' }, automatio: { credits_charged: 1 } },
	]);
	const [item] = await run(ctx);
	assert.equal(item.json.title, 'Example Domain');
	assert.equal(item.json.creditsCharged, 1);
});

test('a screenshot sends only the options that were added', async () => {
	const ctx = context({ resource: 'webPage', operation: 'screenshot', url: 'https://example.com', options: { fullPage: true } }, [
		{ success: true, data: { screenshotUrl: 'https://img.example/1.png' }, automatio: { credits_charged: 2 } },
	]);
	const [item] = await run(ctx);
	assert.deepEqual(ctx.calls[0].body.params, { url: 'https://example.com', fullPage: true });
	assert.equal(item.json.screenshotUrl, 'https://img.example/1.png');
});

test('a tool that fails inside a 200 answer is an error', async () => {
	const ctx = context({ resource: 'webPage', operation: 'read', url: 'https://x.example' }, [{ success: false, error: 'Page not found' }]);
	await assert.rejects(run(ctx), /Page not found/);
});

test('run waits until the task ends', async () => {
	mock.timers.enable({ apis: ['setTimeout', 'Date'] });
	try {
		const ctx = context({ resource: 'task', operation: 'run', goal: 'Do it', waitForResult: true, options: {} }, [
			{ jobId: 'job-1', status: 'running' },
			{ jobId: 'job-1', status: 'running', result: null, creditsSpent: 3 },
			{ jobId: 'job-1', status: 'completed', result: 'Done', creditsSpent: 12 },
		]);
		const pending = run(ctx);
		while (ctx.calls.length < 3) { await new Promise(setImmediate); mock.timers.tick(5000); }
		const [item] = await pending;
		assert.deepEqual(item.json, { taskId: 'job-1', status: 'completed', result: 'Done', creditsSpent: 12, timedOut: false });
		assert.equal(ctx.calls[0].url, 'https://automatio.ai/api/v1/agent');
		assert.equal(ctx.calls[0].body.idempotencyKey, 'n8n-wf-1-exec-1-node-1-0-0');
	} finally { mock.timers.reset(); }
});

test('run gives up waiting at the limit and says so', async () => {
	mock.timers.enable({ apis: ['setTimeout', 'Date'] });
	try {
		const running = { jobId: 'job-1', status: 'running', result: null, creditsSpent: 3 };
		const ctx = context({ resource: 'task', operation: 'run', goal: 'Do it', waitForResult: true, options: { maxWaitMinutes: 1 } }, Array.from({ length: 40 }, () => running));
		let done = false;
		const pending = run(ctx).finally(() => { done = true; });
		while (!done) { await new Promise(setImmediate); mock.timers.tick(5000); }
		const [item] = await pending;
		assert.equal(item.json.timedOut, true);
		assert.equal(item.json.taskId, 'job-1');
		assert.ok(ctx.calls.length <= 14, `${ctx.calls.length} calls in one minute`);
	} finally { mock.timers.reset(); }
});

test('run without waiting returns the task id, and each item has its own key', async () => {
	const ctx = context({ resource: 'task', operation: 'run', goal: 'Do it', waitForResult: false, options: {} }, [
		{ jobId: 'job-1', status: 'running' }, { jobId: 'job-2', status: 'running' },
	], { items: 2 });
	const out = await run(ctx);
	assert.deepEqual(out.map((o) => o.json.taskId), ['job-1', 'job-2']);
	assert.notEqual(ctx.calls[0].body.idempotencyKey, ctx.calls[1].body.idempotencyKey);
});

test('a failed task is an error that names the task', async () => {
	const ctx = context({ resource: 'task', operation: 'run', goal: 'Do it', waitForResult: true, options: { maxWaitMinutes: 1 } }, [
		{ jobId: 'job-9', status: 'running' }, { jobId: 'job-9', status: 'failed', result: null, creditsSpent: 1 },
	]);
	await assert.rejects(run(ctx), (error) => { assert.match(error.message, /failed/); assert.match(error.description, /job-9/); return true; });
});

test('continue on fail turns an error into an item', async () => {
	const ctx = context({ resource: 'task', operation: 'get', taskId: 'a/b' }, [Object.assign(new Error('nope'), { httpCode: '404' })], { continueOnFail: true });
	const [item] = await run(ctx);
	assert.ok(item.json.error);
	assert.equal(ctx.calls[0].url, 'https://automatio.ai/api/v1/agent/a%2Fb');
});

test('the credential is sent as a bearer key and tested on /me', () => {
	const credential = new AutomatioApi();
	assert.equal(credential.authenticate.properties.headers.Authorization, '=Bearer {{$credentials.apiKey}}');
	assert.equal(credential.test.request.url, '/api/v1/me');
	assert.equal(credential.properties[0].typeOptions.password, true);
});

test('an API error keeps its status and message, and says where it is fixed', async () => {
	const refused = Object.assign(new Error('Request failed with status code 402'), {
		httpCode: '402',
		response: { status: 402, data: { error: 'Not enough credits', remedy: { action: 'Credits are added on the plans page.' } } },
	});
	const ctx = context({ resource: 'webPage', operation: 'read', url: 'https://example.com' }, [refused]);
	await assert.rejects(run(ctx), (error) => {
		assert.equal(error.constructor.name, 'NodeApiError');
		assert.equal(error.httpCode, '402');
		assert.equal(error.message, 'Not enough credits');
		assert.equal(error.description, 'Credits are added on the plans page.');
		return true;
	});
});

test('the reason shows when n8n has wrapped the error first', async () => {
	const answered = Object.assign(new Error('Request failed with status code 403'), {
		response: { status: 403, data: { error: 'This API key does not have permission', remedy: { action: 'Make a key with Data tools.' } } },
	});
	const wrapped = new NodeApiError({ id: 'node-1', name: 'Automatio', type: 'automatio', typeVersion: 1 }, answered);
	assert.notEqual(wrapped.message, 'This API key does not have permission');
	const ctx = context({ resource: 'webSearch', operation: 'search', query: 'x', options: {} }, [wrapped]);
	await assert.rejects(run(ctx), { message: 'This API key does not have permission', description: 'Make a key with Data tools.' });
});

test('canceling the execution stops the waiting', async () => {
	const controller = new AbortController();
	const ctx = context({ resource: 'task', operation: 'run', goal: 'Do it', waitForResult: true, options: {} }, [
		{ jobId: 'job-1', status: 'running' }, { jobId: 'job-1', status: 'running' },
	]);
	ctx.getExecutionCancelSignal = () => controller.signal;
	setTimeout(() => controller.abort(), 50);
	const started = Date.now();
	await assert.rejects(run(ctx));
	assert.ok(Date.now() - started < 2000);
	assert.equal(ctx.calls.length, 2);
});
