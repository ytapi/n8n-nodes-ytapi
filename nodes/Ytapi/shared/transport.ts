import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export const BASE_URL = 'https://api.ytapi.dev';
// Lets YTAPI tell n8n traffic apart; keep in step with package.json.
export const USER_AGENT = 'n8n-nodes-ytapi/0.1.1';

type Context = IExecuteFunctions | IPollFunctions | ILoadOptionsFunctions;

export interface YtapiResponse {
	statusCode: number;
	headers: Record<string, string | string[] | undefined>;
	body: unknown;
}

export interface YtapiErrorBody {
	code: string;
	message: string;
	retryable?: boolean;
}

/** Reads `{ "error": { "code", "message", "retryable" } }` from an API error body. */
export function parseError(body: unknown): YtapiErrorBody | undefined {
	let parsed = body;
	if (typeof parsed === 'string') {
		if (!parsed.startsWith('{')) return undefined;
		try {
			parsed = JSON.parse(parsed);
		} catch {
			return undefined;
		}
	}
	const error = (parsed as { error?: Partial<YtapiErrorBody> } | null)?.error;
	if (error && typeof error.code === 'string') {
		return {
			code: error.code,
			message: typeof error.message === 'string' ? error.message : '',
			retryable: error.retryable,
		};
	}
	return undefined;
}

/**
 * Sends one GET request to YTAPI and returns the status, headers and body without
 * throwing on 4xx/5xx, so callers can treat "no captions" as data instead of a failure.
 */
export async function ytapiGet(
	this: Context,
	path: string,
	qs: IDataObject = {},
	json = true,
): Promise<YtapiResponse> {
	const query: IDataObject = {};
	for (const [key, value] of Object.entries(qs)) {
		if (value !== undefined && value !== null && value !== '') query[key] = value;
	}
	const options: IHttpRequestOptions = {
		method: 'GET',
		url: `${BASE_URL}${path}`,
		qs: query,
		headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, text/plain, */*' },
		json,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};
	const response = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		'ytapiApi',
		options,
	)) as YtapiResponse;
	return response;
}

/** Throws a NodeApiError for any non-2xx answer; returns the body otherwise. */
export function bodyOrThrow(this: Context, response: YtapiResponse, itemIndex?: number): unknown {
	if (response.statusCode >= 200 && response.statusCode < 300) return response.body;
	const error = parseError(response.body);
	const message = error?.message || `YTAPI answered HTTP ${response.statusCode}`;
	throw new NodeApiError(
		this.getNode(),
		{
			httpCode: String(response.statusCode),
			code: error?.code ?? '',
			message,
		} as JsonObject,
		{
			itemIndex,
			httpCode: String(response.statusCode),
			message,
			description: describeError(response.statusCode, error),
		},
	);
}

function describeError(status: number, error: YtapiErrorBody | undefined): string | undefined {
	switch (error?.code) {
		case 'insufficient_credits':
			return 'Your YTAPI balance is empty. Top up at https://ytapi.dev/app/billing.';
		case 'daily_limit_exceeded':
			return 'The free daily limit is used up. It resets at 00:00 UTC, or buy credits to remove it.';
		case 'rate_limited':
			return 'Too many requests per second for this key. Lower the batch size or turn on "Retry On Fail".';
	}
	if (status === 401) return 'Check the API key in the YTAPI credential.';
	if (error?.retryable || status === 429 || status >= 500) {
		return 'This is usually temporary. Turn on "Retry On Fail" in the node settings to retry automatically.';
	}
	return undefined;
}

/** Accepts a video ID or any common YouTube video URL and returns the 11-character ID. */
export function parseVideoId(input: string): string {
	const value = input.trim();
	if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
	const patterns = [
		/[?&]v=([A-Za-z0-9_-]{11})/,
		/youtu\.be\/([A-Za-z0-9_-]{11})/,
		/\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/,
	];
	for (const pattern of patterns) {
		const match = value.match(pattern);
		if (match) return match[1];
	}
	return value;
}

/** Accepts @handle, a UC… channel ID, or a channel URL and returns @handle or the ID. */
export function parseChannelId(input: string): string {
	const value = input.trim();
	const id = value.match(/(UC[A-Za-z0-9_-]{22})/);
	if (id) return id[1];
	const handle = value.match(/@([A-Za-z0-9._-]+)/);
	if (handle) return `@${handle[1]}`;
	return value;
}

/** Accepts a playlist ID or a URL with ?list= and returns the ID. */
export function parsePlaylistId(input: string): string {
	const value = input.trim();
	const match = value.match(/[?&]list=([A-Za-z0-9_-]+)/);
	return match ? match[1] : value;
}
