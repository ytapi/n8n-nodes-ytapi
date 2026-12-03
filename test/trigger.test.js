const test = require('node:test');
const assert = require('node:assert/strict');
const { YtapiTrigger } = require('../dist/nodes/YtapiTrigger/YtapiTrigger.node.js');

const HOUR = 60 * 60 * 1000;

/** A fake API: latest[channel] = list of video IDs (newest first); captions = Set of IDs with a transcript. */
function fakeApi() {
	const api = { latest: {}, captions: new Set(), calls: [], fail: false };
	api.request = async (options) => {
		const url = new URL(options.url);
		for (const [key, value] of Object.entries(options.qs ?? {})) url.searchParams.set(key, String(value));
		api.calls.push(url.pathname + url.search);
		if (api.fail) return { statusCode: 503, headers: {}, body: { error: { code: 'upstream_error', message: 'try again', retryable: true } } };
		const latest = url.pathname.match(/^\/v1\/channels\/([^/]+)\/latest$/);
		if (latest) {
			const channel = decodeURIComponent(latest[1]);
			const ids = api.latest[channel] ?? [];
			return {
				statusCode: 200,
				headers: {},
				body: {
					channel_id: `UC_${channel}`,
					channel_title: channel,
					recent_videos: ids.map((id) => ({ video_id: id, title: `video ${id}` })),
				},
			};
		}
		if (url.pathname === '/v1/transcripts') {
			const id = url.searchParams.get('video_id');
			if (!api.captions.has(id)) {
				return { statusCode: 404, headers: {}, body: JSON.stringify({ error: { code: 'captions_disabled', message: 'none yet' } }) };
			}
			return { statusCode: 200, headers: { 'x-track-language': 'en', 'x-track-kind': 'asr' }, body: `text of ${id}` };
		}
		throw new Error(`unexpected request ${url}`);
	};
	return api;
}

function context(api, params, { mode = 'trigger', staticData = {} } = {}) {
	return {
		staticData,
		getNodeParameter: (name) => params[name],
		getMode: () => mode,
		getNode: () => ({ name: 'YTAPI Trigger', type: 'ytapiTrigger', typeVersion: 1, parameters: {} }),
		getWorkflowStaticData: () => staticData,
		helpers: {
			httpRequestWithAuthentication: async (_cred, options) => api.request(options),
			returnJsonArray: (items) => items.map((json) => ({ json })),
		},
	};
}

const params = { channels: '@a, @b', includeTranscript: true, format: 'text', languages: '', waitHours: 6 };

async function poll(ctx) {
	const result = await new YtapiTrigger().poll.call(ctx);
	return result ? result[0].map((item) => item.json) : [];
}

test('first poll remembers videos and sends nothing; later polls send only new videos, oldest first', async (t) => {
	const api = fakeApi();
	api.latest['@a'] = ['a2', 'a1'];
	api.latest['@b'] = ['b1'];
	const staticData = {};
	const ctx = context(api, params, { staticData });

	assert.deepEqual(await poll(ctx), []);
	assert.deepEqual(api.calls.filter((c) => c.startsWith('/v1/transcripts')), []);

	api.latest['@a'] = ['a4', 'a3', 'a2', 'a1'];
	api.captions.add('a3').add('a4');
	const out = await poll(ctx);
	assert.deepEqual(out.map((v) => v.video_id), ['a3', 'a4']);
	assert.equal(out[0].text, 'text of a3');
	assert.equal(out[0].has_transcript, true);
	assert.equal(out[0].channel_title, '@a');

	t.diagnostic('a third poll with nothing new sends nothing');
	assert.deepEqual(await poll(ctx), []);
});

test('a new video without captions is held, then sent once captions appear', async () => {
	const api = fakeApi();
	api.latest['@a'] = ['a1'];
	const staticData = {};
	const ctx = context(api, { ...params, channels: '@a' }, { staticData });
	await poll(ctx);

	api.latest['@a'] = ['a2', 'a1'];
	assert.deepEqual(await poll(ctx), []);
	assert.ok(staticData.pending.a2);

	assert.deepEqual(await poll(ctx), [], 'still no captions');

	api.captions.add('a2');
	const out = await poll(ctx);
	assert.deepEqual(out.map((v) => v.video_id), ['a2']);
	assert.equal(out[0].has_transcript, true);
	assert.equal(staticData.pending.a2, undefined);
	assert.deepEqual(await poll(ctx), [], 'sent once only');
});

test('a held video is sent without a transcript after the wait ends', async () => {
	const api = fakeApi();
	api.latest['@a'] = ['a1'];
	const staticData = {};
	const ctx = context(api, { ...params, channels: '@a' }, { staticData });
	await poll(ctx);
	api.latest['@a'] = ['a2', 'a1'];
	await poll(ctx);
	staticData.pending.a2.since -= 7 * HOUR;

	const out = await poll(ctx);
	assert.deepEqual(out.map((v) => [v.video_id, v.has_transcript, v.reason]), [['a2', false, 'captions_disabled']]);
	assert.equal(staticData.pending.a2, undefined);
});

test('waitHours 0 sends a video without captions at once', async () => {
	const api = fakeApi();
	api.latest['@a'] = ['a1'];
	const ctx = context(api, { ...params, channels: '@a', waitHours: 0 });
	await poll(ctx);
	api.latest['@a'] = ['a2', 'a1'];
	const out = await poll(ctx);
	assert.deepEqual(out.map((v) => [v.video_id, v.has_transcript]), [['a2', false]]);
});

test('without transcripts, no transcript requests are made', async () => {
	const api = fakeApi();
	api.latest['@a'] = ['a1'];
	const ctx = context(api, { channels: '@a', includeTranscript: false });
	await poll(ctx);
	api.latest['@a'] = ['a2', 'a1'];
	const out = await poll(ctx);
	assert.deepEqual(out.map((v) => v.video_id), ['a2']);
	assert.equal(out[0].has_transcript, undefined);
	assert.deepEqual(api.calls.filter((c) => c.startsWith('/v1/transcripts')), []);
});

test('a failed poll changes no state, so the next poll sends the videos', async () => {
	const api = fakeApi();
	api.latest['@a'] = ['a1'];
	api.latest['@b'] = ['b1'];
	const staticData = {};
	const ctx = context(api, { ...params, includeTranscript: false }, { staticData });
	await poll(ctx);
	const before = JSON.stringify(staticData);

	api.latest['@a'] = ['a2', 'a1'];
	api.fail = true;
	await assert.rejects(poll(ctx));
	assert.equal(JSON.stringify(staticData), before);

	api.fail = false;
	assert.deepEqual((await poll(ctx)).map((v) => v.video_id), ['a2']);
});

test('manual mode returns the newest video and changes no state', async () => {
	const api = fakeApi();
	api.latest['@a'] = ['a2', 'a1'];
	api.captions.add('a2');
	const staticData = {};
	const ctx = context(api, { ...params, channels: 'https://www.youtube.com/@a' }, { mode: 'manual', staticData });
	const out = await poll(ctx);
	assert.deepEqual(out.map((v) => [v.video_id, v.text]), [['a2', 'text of a2']]);
	assert.deepEqual(staticData, {});
});

test('a channel removed from the node is forgotten', async () => {
	const api = fakeApi();
	api.latest['@a'] = ['a1'];
	api.latest['@b'] = ['b1'];
	const staticData = {};
	await poll(context(api, { ...params, includeTranscript: false }, { staticData }));
	await poll(context(api, { channels: '@a', includeTranscript: false }, { staticData }));
	assert.deepEqual(Object.keys(staticData.seen), ['@a']);
});
