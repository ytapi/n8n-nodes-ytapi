const test = require('node:test');
const assert = require('node:assert/strict');
const {
	parseVideoId,
	parseChannelId,
	parsePlaylistId,
	parseError,
} = require('../dist/nodes/Ytapi/shared/transport.js');

test('parseVideoId accepts IDs and common URLs', () => {
	const id = 'dQw4w9WgXcQ';
	for (const input of [
		id,
		` ${id} `,
		`https://www.youtube.com/watch?v=${id}`,
		`https://www.youtube.com/watch?feature=share&v=${id}&t=42`,
		`https://youtu.be/${id}?si=abc`,
		`https://www.youtube.com/shorts/${id}`,
		`https://www.youtube.com/embed/${id}`,
		`https://www.youtube.com/live/${id}`,
		`https://m.youtube.com/watch?v=${id}`,
	]) {
		assert.equal(parseVideoId(input), id, input);
	}
});

test('parseChannelId accepts handles, IDs and URLs', () => {
	assert.equal(parseChannelId('@NASA'), '@NASA');
	assert.equal(parseChannelId('https://www.youtube.com/@NASA/videos'), '@NASA');
	assert.equal(parseChannelId('UCLA_DiR1FfKNvjuUpBHmylQ'), 'UCLA_DiR1FfKNvjuUpBHmylQ');
	assert.equal(
		parseChannelId('https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ'),
		'UCLA_DiR1FfKNvjuUpBHmylQ',
	);
});

test('parsePlaylistId accepts IDs and URLs', () => {
	assert.equal(parsePlaylistId('PLabc123'), 'PLabc123');
	assert.equal(parsePlaylistId('https://www.youtube.com/playlist?list=PLabc123'), 'PLabc123');
	assert.equal(parsePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123&index=2'), 'PLabc123');
});

test('parseError reads the API error envelope', () => {
	const body = { error: { code: 'captions_disabled', message: 'No captions', retryable: false } };
	assert.deepEqual(parseError(body), { code: 'captions_disabled', message: 'No captions', retryable: false });
	assert.deepEqual(parseError(JSON.stringify(body)).code, 'captions_disabled');
	assert.equal(parseError('plain text'), undefined);
	assert.equal(parseError({ ok: true }), undefined);
});
