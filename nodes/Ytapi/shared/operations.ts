import type { IDataObject, IExecuteFunctions, IPollFunctions } from 'n8n-workflow';
import { bodyOrThrow, parseError, parseVideoId, ytapiGet } from './transport';

type Context = IExecuteFunctions | IPollFunctions;

/**
 * Error codes that mean "this video has no transcript we can return", as opposed to a
 * problem with the key, the balance or the service. These are never charged.
 */
export const NO_TRANSCRIPT_CODES = new Set([
	'captions_disabled',
	'language_not_found',
	'video_unavailable',
	'video_private',
	'video_not_found',
	'region_blocked',
	'live_not_supported',
	'not_found',
]);

const TEXT_FORMATS = new Set(['text', 'srt', 'vtt', 'markdown']);

function header(headers: Record<string, string | string[] | undefined>, name: string) {
	const value = headers[name] ?? headers[name.toLowerCase()];
	return Array.isArray(value) ? value[0] : value;
}

export interface TranscriptOptions {
	format: string;
	languages?: string;
	wordLevel?: boolean;
	onMissing?: 'item' | 'error';
}

/** Fetches one transcript and returns it as a single n8n item. */
export async function getTranscript(
	this: Context,
	video: string,
	options: TranscriptOptions,
	itemIndex?: number,
): Promise<IDataObject> {
	const videoId = parseVideoId(video);
	const textFormat = TEXT_FORMATS.has(options.format);
	const response = await ytapiGet.call(
		this,
		'/v1/transcripts',
		{
			video_id: videoId,
			format: options.format,
			languages: options.languages,
			word_level: options.wordLevel ? 'true' : undefined,
		},
		!textFormat,
	);

	if (response.statusCode === 404 || response.statusCode === 422) {
		const error = parseError(response.body);
		if ((options.onMissing ?? 'item') === 'item' && error && NO_TRANSCRIPT_CODES.has(error.code)) {
			return {
				video_id: videoId,
				has_transcript: false,
				reason: error.code,
				message: error.message,
			};
		}
	}
	const body = bodyOrThrow.call(this, response, itemIndex);

	if (textFormat) {
		return {
			video_id: videoId,
			has_transcript: true,
			language: header(response.headers, 'x-track-language'),
			track_kind: header(response.headers, 'x-track-kind'),
			format: options.format,
			[options.format === 'text' ? 'text' : options.format]: String(body ?? ''),
		};
	}
	return { has_transcript: true, ...(body as IDataObject) };
}

/**
 * Follows next_cursor until `limit` items are collected (or every page when limit is
 * undefined). Each page is one request and one credit.
 */
export async function getPaged(
	this: Context,
	path: string,
	listKey: string,
	qs: IDataObject,
	limit: number | undefined,
	itemIndex: number,
	pageSize?: (remaining: number | undefined) => IDataObject,
): Promise<{ items: IDataObject[]; first: IDataObject }> {
	const items: IDataObject[] = [];
	let cursor: string | undefined;
	let first: IDataObject = {};
	for (let page = 0; ; page++) {
		const remaining = limit === undefined ? undefined : limit - items.length;
		const response = await ytapiGet.call(this, path, {
			...qs,
			...(pageSize ? pageSize(remaining) : {}),
			cursor,
		});
		const body = bodyOrThrow.call(this, response, itemIndex) as IDataObject;
		if (page === 0) first = body;
		const pageItems = (body[listKey] as IDataObject[] | undefined) ?? [];
		items.push(...pageItems);
		cursor = typeof body.next_cursor === 'string' ? body.next_cursor : undefined;
		const more = body.has_more !== false && !!cursor && pageItems.length > 0;
		if (!more || (limit !== undefined && items.length >= limit)) break;
	}
	return { items: limit === undefined ? items : items.slice(0, limit), first };
}
