import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class YtapiApi implements ICredentialType {
	name = 'ytapiApi';

	displayName = 'YTAPI API';

	icon: Icon = { light: 'file:../icons/ytapi.svg', dark: 'file:../icons/ytapi.dark.svg' };

	documentationUrl = 'https://github.com/ytapi/n8n-nodes-ytapi#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Your YTAPI key (starts with sk_). Create one at https://ytapi.dev/app/api-keys.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// GET /v1/balance is free, so testing the key costs no credits.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.ytapi.dev',
			url: '/v1/balance',
			method: 'GET',
		},
	};
}
