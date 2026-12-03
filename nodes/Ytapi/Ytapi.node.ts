import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { fieldProperties, operationProperties, resourceProperty } from './descriptions';
import { getPaged, getTranscript, type TranscriptOptions } from './shared/operations';
import {
	bodyOrThrow,
	parseChannelId,
	parsePlaylistId,
	parseVideoId,
	ytapiGet,
} from './shared/transport';

// Programmatic style: "no transcript" must become an item instead of an error, text
// formats return plain text with the language in headers, and lists follow an opaque
// cursor up to a limit. Declarative routing cannot express these.
export class Ytapi implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'YTAPI',
		name: 'ytapi',
		icon: { light: 'file:../../icons/ytapi.svg', dark: 'file:../../icons/ytapi.dark.svg' },
		group: ['input'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Get YouTube transcripts, video info, comments, channel and playlist videos, and search results',
		defaults: {
			name: 'YTAPI',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'ytapiApi',
				required: true,
			},
		],
		properties: [resourceProperty, ...operationProperties, ...fieldProperties],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			let results: IDataObject[] = [];
			let failure: Error | undefined;
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				results = await runOperation.call(this, resource, operation, i);
			} catch (error) {
				failure = error as Error;
			}
			if (failure) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: failure.message }, pairedItem: { item: i } });
					continue;
				}
				// API errors are already NodeApiErrors with the HTTP status and a hint; keep them.
				if (failure instanceof NodeApiError || failure instanceof NodeOperationError) throw failure;
				throw new NodeOperationError(this.getNode(), failure, { itemIndex: i });
			}
			for (const json of results) returnData.push({ json, pairedItem: { item: i } });
		}

		return [returnData];
	}
}

function limitFor(this: IExecuteFunctions, i: number): number | undefined {
	const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
	return returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
}

async function getOne(
	this: IExecuteFunctions,
	path: string,
	i: number,
	qs: IDataObject = {},
): Promise<IDataObject> {
	const response = await ytapiGet.call(this, path, qs);
	return bodyOrThrow.call(this, response, i) as IDataObject;
}

async function runOperation(
	this: IExecuteFunctions,
	resource: string,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	if (resource === 'transcript' && operation === 'get') {
		const options = this.getNodeParameter('options', i, {}) as Omit<TranscriptOptions, 'format'>;
		const format = this.getNodeParameter('format', i) as string;
		const video = this.getNodeParameter('videoId', i) as string;
		return [await getTranscript.call(this, video, { ...options, format }, i)];
	}

	if (resource === 'video') {
		const id = encodeURIComponent(parseVideoId(this.getNodeParameter('videoId', i) as string));
		const path = operation === 'getBasic' ? `/v1/videos/${id}/basic-info` : `/v1/videos/${id}/video-info`;
		return [await getOne.call(this, path, i)];
	}

	if (resource === 'comment' && operation === 'getAll') {
		const videoId = parseVideoId(this.getNodeParameter('videoId', i) as string);
		const sort = this.getNodeParameter('sort', i) as string;
		const { items } = await getPaged.call(
			this,
			`/v1/videos/${encodeURIComponent(videoId)}/comments`,
			'comments',
			{ sort },
			limitFor.call(this, i),
			i,
		);
		return items.map((comment) => ({ video_id: videoId, ...comment }));
	}

	if (resource === 'channel') {
		const id = encodeURIComponent(parseChannelId(this.getNodeParameter('channelId', i) as string));
		if (operation === 'get') return [await getOne.call(this, `/v1/channels/${id}`, i)];
		if (operation === 'getLatest') {
			const body = await getOne.call(this, `/v1/channels/${id}/latest`, i);
			const videos = (body.recent_videos as IDataObject[] | undefined) ?? [];
			return videos.map((video) => ({
				channel_id: body.channel_id,
				channel_title: body.channel_title,
				...video,
			}));
		}
		const isVideos = operation === 'getVideos';
		const listKey = isVideos ? 'videos' : 'playlists';
		const qs: IDataObject = isVideos ? { sort_by: this.getNodeParameter('sortBy', i) } : {};
		const { items, first } = await getPaged.call(
			this,
			`/v1/channels/${id}/${listKey}`,
			listKey,
			qs,
			limitFor.call(this, i),
			i,
		);
		return items.map((item) => ({
			channel_id: first.channel_id,
			channel_title: first.channel_title,
			...item,
		}));
	}

	if (resource === 'playlist') {
		const id = encodeURIComponent(parsePlaylistId(this.getNodeParameter('playlistId', i) as string));
		if (operation === 'get') {
			const body = await getOne.call(this, `/v1/playlists/${id}`, i);
			// The first page also carries up to 100 videos; "Get Videos" is the way to list them.
			delete body.videos;
			delete body.next_cursor;
			delete body.has_more;
			return [body];
		}
		const { items, first } = await getPaged.call(
			this,
			`/v1/playlists/${id}`,
			'videos',
			{},
			limitFor.call(this, i),
			i,
		);
		return items.map((video) => ({
			playlist_id: first.playlist_id,
			playlist_title: first.title,
			...video,
		}));
	}

	if (resource === 'search' && operation === 'search') {
		const query = this.getNodeParameter('query', i) as string;
		const filters = this.getNodeParameter('filters', i, {}) as IDataObject;
		const limit = limitFor.call(this, i);
		const { items } = await getPaged.call(
			this,
			'/v1/search',
			'items',
			{
				q: query,
				type: filters.type,
				upload_date: filters.uploadDate,
				duration: filters.duration,
				sort_by: filters.sortBy,
			},
			limit,
			i,
			(remaining) => ({ limit: Math.min(100, Math.max(1, remaining ?? 100)) }),
		);
		return items;
	}

	if (resource === 'account' && operation === 'getBalance') {
		return [await getOne.call(this, '/v1/balance', i)];
	}

	throw new NodeOperationError(
		this.getNode(),
		`Unsupported operation "${operation}" for resource "${resource}"`,
		{ itemIndex: i },
	);
}
