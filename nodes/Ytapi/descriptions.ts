import type { INodeProperties } from 'n8n-workflow';

const show = (resource: string, operation: string[]) => ({ show: { resource: [resource], operation } });

export const resourceProperty: INodeProperties = {
	displayName: 'Resource',
	name: 'resource',
	type: 'options',
	noDataExpression: true,
	options: [
		{ name: 'Account', value: 'account' },
		{ name: 'Channel', value: 'channel' },
		{ name: 'Comment', value: 'comment' },
		{ name: 'Playlist', value: 'playlist' },
		{ name: 'Search', value: 'search' },
		{ name: 'Transcript', value: 'transcript' },
		{ name: 'Video', value: 'video' },
	],
	default: 'transcript',
};

export const operationProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['transcript'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get the transcript (captions) of a video. 1 credit; free when the video has none.',
				action: 'Get a transcript',
			},
		],
		default: 'get',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['video'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description:
					'Get full video info: description, chapters, counts, caption languages. 1 credit.',
				action: 'Get video info',
			},
			{
				name: 'Get Basic Info',
				value: 'getBasic',
				description: 'Get title, channel, duration and thumbnails. Free.',
				action: 'Get basic video info',
			},
		],
		default: 'get',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['comment'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description: "Get a video's comments. 1 credit per page of 20.",
				action: 'Get many comments',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['channel'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get channel profile: title, subscribers, video count, links. 1 credit.',
				action: 'Get a channel',
			},
			{
				name: 'Get Latest Videos',
				value: 'getLatest',
				description: 'Get the most recent uploads in one request. 1 credit.',
				action: 'Get latest channel videos',
			},
			{
				name: 'Get Playlists',
				value: 'getPlaylists',
				description: "Get the channel's playlists. 1 credit per page.",
				action: 'Get channel playlists',
			},
			{
				name: 'Get Videos',
				value: 'getVideos',
				description: "Get the channel's uploads. 1 credit per page of 30.",
				action: 'Get channel videos',
			},
		],
		default: 'getVideos',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['playlist'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get playlist details. 1 credit.',
				action: 'Get a playlist',
			},
			{
				name: 'Get Videos',
				value: 'getVideos',
				description: 'Get the videos in a playlist. 1 credit per page of 100.',
				action: 'Get playlist videos',
			},
		],
		default: 'getVideos',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['search'] } },
		options: [
			{
				name: 'Get Many',
				value: 'search',
				description: 'Search YouTube for videos, channels or playlists. 1 credit per page.',
				action: 'Search videos channels and playlists',
			},
		],
		default: 'search',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['account'] } },
		options: [
			{
				name: 'Get Balance',
				value: 'getBalance',
				description: 'Get your credit balance and tier. Free.',
				action: 'Get account balance',
			},
		],
		default: 'getBalance',
	},
];

const videoIdProperty = (resource: string, operation: string[]): INodeProperties => ({
	displayName: 'Video',
	name: 'videoId',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'dQw4w9WgXcQ or https://www.youtube.com/watch?v=dQw4w9WgXcQ',
	description: 'A video ID or any YouTube video URL (watch, youtu.be, Shorts, embed, live)',
	displayOptions: show(resource, operation),
});

const channelIdProperty = (operation: string[]): INodeProperties => ({
	displayName: 'Channel',
	name: 'channelId',
	type: 'string',
	required: true,
	default: '',
	placeholder: '@NASA',
	description: 'A channel @handle, a channel ID (UC…), or a channel URL',
	displayOptions: show('channel', operation),
});

const playlistIdProperty = (operation: string[]): INodeProperties => ({
	displayName: 'Playlist',
	name: 'playlistId',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'PL… or https://www.youtube.com/playlist?list=PL…',
	description: 'A playlist ID or a URL that contains list=',
	displayOptions: show('playlist', operation),
});

const returnAllAndLimit = (resource: string, operation: string[]): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: show(resource, operation),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: [resource], operation, returnAll: [false] } },
	},
];

export const fieldProperties: INodeProperties[] = [
	// Transcript: Get
	videoIdProperty('transcript', ['get']),
	{
		displayName: 'Format',
		name: 'format',
		type: 'options',
		options: [
			{
				name: 'Markdown',
				value: 'markdown',
				description: 'Paragraphs with timestamps, ready for an LLM or a note',
			},
			{ name: 'Plain Text', value: 'text', description: 'The spoken text only' },
			{ name: 'SRT', value: 'srt', description: 'SubRip subtitle file content' },
			{
				name: 'Timed Segments',
				value: 'segments',
				description: 'A list of lines with start, end and duration in seconds',
			},
			{ name: 'WebVTT', value: 'vtt', description: 'WebVTT subtitle file content' },
		],
		default: 'text',
		displayOptions: show('transcript', ['get']),
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('transcript', ['get']),
		options: [
			{
				displayName: 'Languages',
				name: 'languages',
				type: 'string',
				default: '',
				placeholder: 'en,es,*',
				description:
					'Caption languages in order of preference, comma-separated. "*" means the video\'s own language. Default: the original audio language.',
			},
			{
				displayName: 'When No Transcript',
				name: 'onMissing',
				type: 'options',
				options: [
					{
						name: 'Return an Item',
						value: 'item',
						description:
							'Output the video with has_transcript set to false and keep going. No credit is charged.',
					},
					{
						name: 'Fail',
						value: 'error',
						description: 'Stop with an error (or follow the node\'s "On Error" setting)',
					},
				],
				default: 'item',
				description:
					'What to do when a video has no captions, is private, removed, or not available in the chosen languages',
			},
			{
				displayName: 'Word Timestamps',
				name: 'wordLevel',
				type: 'boolean',
				default: false,
				description:
					'Whether to include per-word start times in Timed Segments, where YouTube has them (auto captions)',
			},
		],
	},

	// Video
	videoIdProperty('video', ['get', 'getBasic']),

	// Comment: Get Many
	videoIdProperty('comment', ['getAll']),
	{
		displayName: 'Sort',
		name: 'sort',
		type: 'options',
		options: [
			{ name: 'Top', value: 'top' },
			{ name: 'Newest', value: 'newest' },
		],
		default: 'top',
		displayOptions: show('comment', ['getAll']),
	},
	...returnAllAndLimit('comment', ['getAll']),

	// Channel
	channelIdProperty(['get', 'getLatest', 'getPlaylists', 'getVideos']),
	{
		displayName: 'Sort',
		name: 'sortBy',
		type: 'options',
		options: [
			{ name: 'Newest', value: 'newest' },
			{ name: 'Oldest', value: 'oldest' },
			{ name: 'Popular', value: 'popular' },
		],
		default: 'newest',
		displayOptions: show('channel', ['getVideos']),
	},
	...returnAllAndLimit('channel', ['getVideos']),
	...returnAllAndLimit('channel', ['getPlaylists']),

	// Playlist
	playlistIdProperty(['get', 'getVideos']),
	...returnAllAndLimit('playlist', ['getVideos']),

	// Search
	{
		displayName: 'Query',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'n8n tutorial',
		displayOptions: show('search', ['search']),
	},
	...returnAllAndLimit('search', ['search']),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('search', ['search']),
		options: [
			{
				displayName: 'Duration',
				name: 'duration',
				type: 'options',
				options: [
					{ name: 'Short (Under 4 Min)', value: 'short' },
					{ name: 'Medium (4–20 Min)', value: 'medium' },
					{ name: 'Long (Over 20 Min)', value: 'long' },
				],
				default: 'medium',
			},
			{
				displayName: 'Sort',
				name: 'sortBy',
				type: 'options',
				options: [
					{ name: 'Rating', value: 'rating' },
					{ name: 'Relevance', value: 'relevance' },
					{ name: 'Upload Date', value: 'upload_date' },
					{ name: 'View Count', value: 'view_count' },
				],
				default: 'relevance',
			},
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				options: [
					{ name: 'All', value: 'all' },
					{ name: 'Channel', value: 'channel' },
					{ name: 'Movie', value: 'movie' },
					{ name: 'Playlist', value: 'playlist' },
					{ name: 'Shorts', value: 'shorts' },
					{ name: 'Video', value: 'video' },
				],
				default: 'video',
			},
			{
				displayName: 'Upload Date',
				name: 'uploadDate',
				type: 'options',
				options: [
					{ name: 'Last Hour', value: 'hour' },
					{ name: 'This Month', value: 'month' },
					{ name: 'This Week', value: 'week' },
					{ name: 'This Year', value: 'year' },
					{ name: 'Today', value: 'today' },
				],
				default: 'week',
			},
		],
	},
];
