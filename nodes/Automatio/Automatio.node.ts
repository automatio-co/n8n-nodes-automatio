import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';
import { automatioRequest, callTool, getTask, waitForTask } from './transport';

export class Automatio implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Automatio',
		name: 'automatio',
		icon: { light: 'file:../../icons/automatio.svg', dark: 'file:../../icons/automatio.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Run AI agent tasks, search the web, read pages and take screenshots',
		defaults: { name: 'Automatio' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'automatioApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Task', value: 'task' },
					{ name: 'Web Page', value: 'webPage' },
					{ name: 'Web Search', value: 'webSearch' },
				],
				default: 'task',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['task'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get a task',
						description: 'Get the status and the result of a task',
					},
					{
						name: 'Run',
						value: 'run',
						action: 'Run a task',
						description: 'Describe a goal in plain words and an AI agent works on it',
					},
				],
				default: 'run',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['webPage'] } },
				options: [
					{
						name: 'Read',
						value: 'read',
						action: 'Read a web page',
						description: 'Get the main content of a page as Markdown',
					},
					{
						name: 'Screenshot',
						value: 'screenshot',
						action: 'Take a screenshot of a web page',
						description: 'Get a link to a picture of a page',
					},
				],
				default: 'read',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['webSearch'] } },
				options: [
					{
						name: 'Search',
						value: 'search',
						action: 'Search the web',
						description: 'Get a list of matching pages, one item for each',
					},
				],
				default: 'search',
			},

			// ── Task: run ─────────────────────────────────────────────────────
			{
				displayName: 'Goal',
				name: 'goal',
				type: 'string',
				typeOptions: { rows: 4 },
				required: true,
				default: '',
				placeholder: 'e.g. Find the three newest articles about heat pumps and summarize each',
				description: 'What you want done, in plain words',
				displayOptions: { show: { resource: ['task'], operation: ['run'] } },
			},
			{
				displayName: 'Wait for Result',
				name: 'waitForResult',
				type: 'boolean',
				required: true,
				default: true,
				description:
					'Whether to wait until the task ends. When off, the node returns the task ID at once, for the Get operation.',
				displayOptions: { show: { resource: ['task'], operation: ['run'] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['task'], operation: ['run'] } },
				options: [
					{
						displayName: 'Continue Task ID',
						name: 'conversationId',
						type: 'string',
						default: '',
						description: 'ID of an earlier task, so the agent knows what was said and done in it',
					},
					{
						displayName: 'Idempotency Key',
						name: 'idempotencyKey',
						type: 'string',
						default: '',
						description:
							'The same key never starts the same task twice. By default each item of each execution has its own key.',
					},
					{
						displayName: 'Max Wait (Minutes)',
						name: 'maxWaitMinutes',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 120 },
						default: 15,
						description:
							'How long to wait for the result. A task that takes longer keeps running, and the node returns its ID with timedOut set to true.',
					},
				],
			},

			// ── Task: get ─────────────────────────────────────────────────────
			{
				displayName: 'Task ID',
				name: 'taskId',
				type: 'string',
				required: true,
				default: '',
				description: 'The ID that the Run operation returned',
				displayOptions: { show: { resource: ['task'], operation: ['get'] } },
			},

			// ── Web page ──────────────────────────────────────────────────────
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. https://example.com',
				description: 'The address of the page',
				displayOptions: { show: { resource: ['webPage'] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['webPage'], operation: ['screenshot'] } },
				options: [
					{
						displayName: 'Dark Mode',
						name: 'darkMode',
						type: 'boolean',
						default: false,
						description: 'Whether to ask the page for its dark colors',
					},
					{
						displayName: 'Device',
						name: 'device',
						type: 'options',
						options: [
							{ name: 'Desktop', value: 'desktop' },
							{ name: 'Mobile', value: 'mobile' },
							{ name: 'Tablet', value: 'tablet' },
						],
						default: 'desktop',
						description: 'The size of the screen',
					},
					{
						displayName: 'Full Page',
						name: 'fullPage',
						type: 'boolean',
						default: false,
						description: 'Whether to capture the whole page and not only the first screen',
					},
				],
			},

			// ── Web search ────────────────────────────────────────────────────
			{
				displayName: 'Query',
				name: 'query',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. best heat pumps 2026',
				description: 'What to search for',
				displayOptions: { show: { resource: ['webSearch'] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { resource: ['webSearch'] } },
				options: [
					{
						displayName: 'Country',
						name: 'country',
						type: 'string',
						default: '',
						placeholder: 'e.g. de',
						description: 'Two-letter country code for local results',
					},
					{
						displayName: 'Language',
						name: 'language',
						type: 'string',
						default: '',
						placeholder: 'e.g. en',
						description: 'Two-letter language code of the results',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const output: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				for (const json of await runOperation.call(this, i, resource, operation)) {
					output.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					output.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// Both classes hand back the same error when they are given their own kind.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject);
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [output];
	}
}

async function runOperation(
	this: IExecuteFunctions,
	i: number,
	resource: string,
	operation: string,
): Promise<IDataObject[]> {
	const action = `${resource}.${operation}`;

	if (action === 'task.run') {
		const options = this.getNodeParameter('options', i, {}) as IDataObject;
		const started = await automatioRequest.call(this, i, 'POST', '/api/v1/agent', {
			goal: this.getNodeParameter('goal', i) as string,
			idempotencyKey:
				options.idempotencyKey ||
				`n8n-${this.getWorkflow().id}-${this.getExecutionId()}-${this.getNode().id}-${this.getWorkflowDataProxy(i).$runIndex}-${i}`,
			...(options.conversationId ? { conversationId: options.conversationId } : {}),
		});
		const taskId = started.jobId as string;
		if (!(this.getNodeParameter('waitForResult', i) as boolean)) {
			return [{ taskId, status: started.status }];
		}
		const minutes = (options.maxWaitMinutes as number | undefined) ?? 15;
		const task = await waitForTask.call(this, i, taskId, minutes * 60_000);
		if (task.status === 'failed') {
			throw new NodeOperationError(this.getNode(), 'The task failed', {
				itemIndex: i,
				description: `${task.result ?? 'Automatio gave no reason.'} (task ${taskId})`,
			});
		}
		return [task];
	}

	if (action === 'task.get') {
		return [await getTask.call(this, i, this.getNodeParameter('taskId', i) as string)];
	}

	if (action === 'webPage.read') {
		const { data, creditsCharged } = await callTool.call(this, i, 'web_read_url', {
			url: this.getNodeParameter('url', i) as string,
		});
		return [{ ...data, creditsCharged }];
	}

	if (action === 'webPage.screenshot') {
		const { data, creditsCharged } = await callTool.call(this, i, 'web_screenshot', {
			url: this.getNodeParameter('url', i) as string,
			...(this.getNodeParameter('options', i, {}) as IDataObject),
		});
		return [{ ...data, creditsCharged }];
	}

	if (action === 'webSearch.search') {
		const options = this.getNodeParameter('options', i, {}) as IDataObject;
		const { data } = await callTool.call(this, i, 'web_search', {
			query: this.getNodeParameter('query', i) as string,
			...(options.country ? { country: options.country } : {}),
			...(options.language ? { language: options.language } : {}),
		});
		return ((data.results as IDataObject[]) ?? []).map((result, index) => ({
			position: index + 1,
			title: result.title,
			url: result.url,
			description: result.description,
			...(result.date ? { date: result.date } : {}),
		}));
	}

	throw new NodeOperationError(this.getNode(), `Unknown operation: ${action}`, { itemIndex: i });
}
