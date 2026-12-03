import {
	NodeConnectionTypes,
	type IDataObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
} from 'n8n-workflow';
import { getTranscript } from '../Ytapi/shared/operations';
import { bodyOrThrow, parseChannelId, ytapiGet } from '../Ytapi/shared/transport';

/** How many video IDs to remember per channel; /latest returns about 30. */
const SEEN_PER_CHANNEL = 200;
const HOUR_MS = 60 * 60 * 1000;

interface PendingVideo {
	since: number;
	video: IDataObject;
}

interface TriggerState {
	seen: Record<string, string[]>;
	pending: Record<string, PendingVideo>;
}

export class YtapiTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'YTAPI Trigger',
		name: 'ytapiTrigger',
		icon: { light: 'file:../../icons/ytapi.svg', dark: 'file:../../icons/ytapi.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: 'New video on a channel',
		description: 'Starts the workflow when a YouTube channel uploads a new video',
		defaults: {
			name: 'YTAPI Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'ytapiApi',
				required: true,
			},
		],
		properties: [
			{
				displayName:
					'Each check costs 1 credit per channel. Checking every hour costs 24 credits a day per channel; every minute would cost 1,440. Set the interval under "Poll Times".',
				name: 'costNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Channels',
				name: 'channels',
				type: 'string',
				required: true,
				default: '',
				placeholder: '@NASA, @veritasium',
				description:
					'One or more channel @handles, channel IDs (UC…) or channel URLs, separated by commas',
			},
			{
				displayName: 'Include Transcript',
				name: 'includeTranscript',
				type: 'boolean',
				default: true,
				description:
					'Whether to add the transcript of each new video to the output. 1 credit per video that has one.',
			},
			{
				displayName: 'Transcript Format',
				name: 'format',
				type: 'options',
				options: [
					{ name: 'Markdown', value: 'markdown' },
					{ name: 'Plain Text', value: 'text' },
					{ name: 'SRT', value: 'srt' },
					{ name: 'Timed Segments', value: 'segments' },
					{ name: 'WebVTT', value: 'vtt' },
				],
				default: 'text',
				displayOptions: { show: { includeTranscript: [true] } },
			},
			{
				displayName: 'Languages',
				name: 'languages',
				type: 'string',
				default: '',
				placeholder: 'en,*',
				description:
					'Caption languages in order of preference, comma-separated. Default: the original audio language.',
				displayOptions: { show: { includeTranscript: [true] } },
			},
			{
				displayName: 'Wait for Captions (Hours)',
				name: 'waitHours',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 48 },
				default: 6,
				description:
					'YouTube often adds automatic captions minutes to hours after upload. A new video without a transcript yet is held and checked again on each poll for up to this many hours, then sent with has_transcript set to false. 0 sends it at once. Checks that find no transcript are free.',
				displayOptions: { show: { includeTranscript: [true] } },
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const channels = (this.getNodeParameter('channels') as string)
			.split(/[\s,]+/)
			.map((value) => value.trim())
			.filter(Boolean)
			.map(parseChannelId);
		const includeTranscript = this.getNodeParameter('includeTranscript') as boolean;
		const format = includeTranscript ? (this.getNodeParameter('format') as string) : 'text';
		const languages = includeTranscript ? (this.getNodeParameter('languages') as string) : '';
		const waitMs = includeTranscript ? (this.getNodeParameter('waitHours') as number) * HOUR_MS : 0;

		const withTranscript = async (video: IDataObject): Promise<IDataObject> => {
			if (!includeTranscript) return video;
			const transcript = await getTranscript.call(this, String(video.video_id), {
				format,
				languages,
				onMissing: 'item',
			});
			return { ...video, ...transcript };
		};

		const latest = async (channel: string): Promise<IDataObject[]> => {
			const response = await ytapiGet.call(this, `/v1/channels/${encodeURIComponent(channel)}/latest`);
			const body = bodyOrThrow.call(this, response) as IDataObject;
			const videos = (body.recent_videos as IDataObject[] | undefined) ?? [];
			return videos.map((video) => ({
				channel_id: body.channel_id,
				channel_title: body.channel_title,
				...video,
			}));
		};

		// "Fetch Test Event": show the newest video of the first channel, change nothing.
		if (this.getMode() === 'manual') {
			if (channels.length === 0) return null;
			const videos = await latest(channels[0]);
			if (videos.length === 0) return null;
			return [[{ json: await withTranscript(videos[0]) }]];
		}

		// Work on a copy and save it only when every request succeeded, so a failed poll
		// is simply repeated next time and no video is lost or sent twice.
		const stored = this.getWorkflowStaticData('node') as Partial<TriggerState>;
		const state: TriggerState = {
			seen: { ...(stored.seen ?? {}) },
			pending: { ...(stored.pending ?? {}) },
		};
		const now = Date.now();
		const output: IDataObject[] = [];

		const deliver = async (video: IDataObject, since: number) => {
			const id = String(video.video_id);
			const result = await withTranscript(video);
			if (result.has_transcript === false && now - since < waitMs) {
				state.pending[id] = { since, video };
				return;
			}
			delete state.pending[id];
			output.push(result);
		};

		for (const channel of channels) {
			const videos = await latest(channel);
			const ids = videos.map((video) => String(video.video_id));
			const seen = state.seen[channel];
			// First poll for this channel: remember what is there, send nothing.
			if (seen) {
				const known = new Set(seen);
				// Oldest first, so the workflow handles uploads in order.
				for (const video of videos.filter((v) => !known.has(String(v.video_id))).reverse()) {
					await deliver(video, now);
				}
			}
			state.seen[channel] = [...new Set([...ids, ...(seen ?? [])])].slice(0, SEEN_PER_CHANNEL);
		}

		for (const [id, pending] of Object.entries(stored.pending ?? {})) {
			if (state.pending[id] && state.pending[id].since === pending.since && !output.some((v) => v.video_id === id)) {
				await deliver(pending.video, pending.since);
			}
		}

		// Forget channels that were removed from the node.
		for (const channel of Object.keys(state.seen)) {
			if (!channels.includes(channel)) delete state.seen[channel];
		}

		stored.seen = state.seen;
		stored.pending = state.pending;

		if (output.length === 0) return null;
		return [this.helpers.returnJsonArray(output)];
	}
}
