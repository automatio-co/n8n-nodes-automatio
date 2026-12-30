import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class AutomatioApi implements ICredentialType {
	name = 'automatioApi';

	displayName = 'Automatio API';

	icon: Icon = { light: 'file:../icons/automatio.svg', dark: 'file:../icons/automatio.dark.svg' };

	documentationUrl = 'https://automatio.ai/docs/integrations/n8n';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Create a key in Automatio under Integrations > API Keys. Tick "Agent runs" for tasks, and "Data tools" for web search, pages and screenshots.',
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

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://automatio.ai',
			url: '/api/v1/me',
		},
	};
}
