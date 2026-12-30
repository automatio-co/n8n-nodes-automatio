import {
	NodeApiError,
	NodeOperationError,
	sleep,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestMethods,
	type JsonObject,
} from 'n8n-workflow';

export const BASE_URL = 'https://automatio.ai';
const POLL_INTERVAL_MS = 5_000;

/** The states in which a task no longer changes by itself. */
const FINISHED = ['completed', 'failed', 'cancelled', 'awaiting_input'];

/** Automatio says what was refused (`error`) and where it is fixed (`remedy.action`). */
function refusalOf(error: unknown): { message?: string; action?: string } {
	const { response, context } = error as {
		response?: { data?: unknown; body?: unknown };
		context?: { data?: unknown };
	};
	const body = (response?.data ?? response?.body ?? context?.data) as
		| { error?: unknown; remedy?: { action?: unknown } }
		| undefined;
	return {
		message: typeof body?.error === 'string' ? body.error : undefined,
		action: typeof body?.remedy?.action === 'string' ? body.remedy.action : undefined,
	};
}

export async function automatioRequest(
	this: IExecuteFunctions,
	itemIndex: number,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
): Promise<IDataObject> {
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(this, 'automatioApi', {
			method,
			url: `${BASE_URL}${path}`,
			body,
			json: true,
		})) as IDataObject;
	} catch (error) {
		const refusal = refusalOf(error);
		// n8n has often wrapped the error already, and then this gives that same
		// error back and ignores a message passed here. So the words are set after.
		const shown = new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
		if (refusal.message) shown.message = refusal.message;
		if (refusal.action) shown.description = refusal.action;
		throw shown;
	}
}

/** Call one Automatio tool. The answer is `{ success, data, automatio }`. */
export async function callTool(
	this: IExecuteFunctions,
	itemIndex: number,
	tool: string,
	params: IDataObject,
): Promise<{ data: IDataObject; creditsCharged: number | null }> {
	const response = await automatioRequest.call(this, itemIndex, 'POST', '/api/v1/query', {
		tool,
		params,
	});
	if (response.success === false || !response.data) {
		throw new NodeOperationError(
			this.getNode(),
			typeof response.error === 'string' ? response.error : 'Automatio returned no data',
			{ itemIndex },
		);
	}
	const billing = response.automatio as IDataObject | undefined;
	return {
		data: response.data as IDataObject,
		creditsCharged: (billing?.credits_charged as number | undefined) ?? null,
	};
}

export async function getTask(
	this: IExecuteFunctions,
	itemIndex: number,
	taskId: string,
): Promise<IDataObject> {
	const job = await automatioRequest.call(
		this,
		itemIndex,
		'GET',
		`/api/v1/agent/${encodeURIComponent(taskId)}`,
	);
	return toTask(job);
}

/** Look at the task every few seconds until it ends or the time is up. */
export async function waitForTask(
	this: IExecuteFunctions,
	itemIndex: number,
	taskId: string,
	maxWaitMs: number,
): Promise<IDataObject> {
	const deadline = Date.now() + maxWaitMs;
	for (;;) {
		const task = await getTask.call(this, itemIndex, taskId);
		if (FINISHED.includes(task.status as string)) return { ...task, timedOut: false };
		if (Date.now() + POLL_INTERVAL_MS > deadline) return { ...task, timedOut: true };
		// n8n before 2.x ignores the signal while it sleeps, so it is read again after.
		const signal = this.getExecutionCancelSignal();
		await sleep(POLL_INTERVAL_MS, signal);
		if (signal?.aborted) {
			throw new NodeOperationError(this.getNode(), 'The execution was canceled', { itemIndex });
		}
	}
}

export function toTask(job: IDataObject): IDataObject {
	return {
		taskId: job.jobId,
		status: job.status,
		result: job.result ?? null,
		creditsSpent: job.creditsSpent ?? 0,
		...(job.awaitingInput ? { awaitingInput: job.awaitingInput } : {}),
		...(job.resultWithheld ? { resultWithheld: job.resultWithheld } : {}),
	};
}
