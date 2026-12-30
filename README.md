<p align="center"><img src="icons/automatio.svg" width="80" alt="Automatio logo"></p>

# @automatio-ai/n8n-nodes-automatio

This is the official n8n community node for [Automatio](https://automatio.ai). It lets you give work to an AI agent, search the web, read pages and take screenshots in your n8n workflows.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation) · [Operations](#operations) · [Credentials](#credentials) · [Usage](#usage) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `@automatio-ai/n8n-nodes-automatio`.

## Operations

| Resource | Operation | What it does |
|---|---|---|
| Task | Run | Give the agent a goal in plain words. The node can wait for the result, or return the task ID at once. |
| Task | Get | Get the status and the result of a task. |
| Web Page | Read | Get the main content of a page as Markdown. |
| Web Page | Screenshot | Get a link to a picture of a page: desktop, tablet or mobile, first screen or full page. |
| Web Search | Search | Search the web. Each result is one n8n item. |

The node also works as a tool of n8n's AI Agent node.

## Credentials

1. Sign up at [automatio.ai](https://automatio.ai) if you have no account.
2. Open **Integrations**, then the **API Keys** tab, and press **Generate Key**. For the Task operations, tick **Agent runs**. For Web Search and Web Page, tick **Data tools** as well. A key with nothing ticked calls the data tools only.
3. Set **Max credits per job** and a **Spend budget** if you want the key to stop at a limit.
4. In n8n, create an **Automatio API** credential and paste the key. n8n checks it when you save.

Calls are paid with the credits of your Automatio account. Every operation returns what it cost, except Web Search, which returns the results only. Prices are in the [API reference](https://automatio.ai/api-docs).

## Usage

**Run a task and use its result.** Add the node, choose *Task: Run*, and write the goal:

> Find the three newest articles about heat pumps and write one sentence about each.

The output is one item:

```json
{
  "taskId": "…",
  "status": "completed",
  "result": "…",
  "creditsSpent": 42,
  "timedOut": false
}
```

- **Long tasks.** The node waits up to 15 minutes. Change that with *Options > Max Wait (Minutes)*. A task that takes longer keeps running: the item then has `timedOut: true`, and *Task: Get* reads the result later.
- **Follow-up tasks.** Put the `taskId` of an earlier task in *Options > Continue Task ID*, and the agent knows what was done in it.
- **Retries.** When n8n tries the same item of the same execution again, no second task starts.
- **Status.** `completed`, `failed`, `cancelled`, `awaiting_input` or `running`. A failed task is an n8n error.

## Templates

Four ready workflows are in [templates](templates): a claim check for draft articles, a daily walk through your own sign-up, a warning before an API you use is switched off, and a search for pages with wrong facts about your company.

## Compatibility

Built with n8n Nodes API version 1. It has no runtime dependencies.

## Resources

- [Automatio API reference](https://automatio.ai/api-docs)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- Questions: support@automatio.ai or [an issue](https://github.com/automatio-co/n8n-nodes-automatio/issues)

## License

[MIT](LICENSE.md)
