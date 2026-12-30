# Workflow templates

Four complete workflows that use the Automatio node. In each one an AI agent does the research, and the workflow checks its answer before anyone sees it.

| Template | What you get | Needs |
|---|---|---|
| [Check every claim in a draft](draft-claim-check.json) | Paste an article into a form and get it back with each claim marked: supported, contradicted, or no source, with the quote and the link | Automatio |
| [Walk through your own sign-up](visitor-walkthrough.json) | Every morning an agent goes through your website in a real browser. When two visits get stuck, you get the steps and a picture of the page | Automatio, SMTP |
| [Get warned before an API is switched off](api-shutdown-watch.json) | A mail when something you use gets a stop date, when the date moves, and 60, 14 and 3 days before | Automatio, SMTP |
| [Find wrong facts about your company](wrong-facts-about-you.json) | A monthly list of pages that state something wrong about you, with a correction to copy, and the ones corrected since | Automatio, SMTP |

## Use one

1. Install `@automatio-ai/n8n-nodes-automatio` in your self-hosted n8n ([how to](https://docs.n8n.io/integrations/community-nodes/installation/)).
2. Download the JSON file. In n8n, open a new workflow and choose **Import from File**.
3. Follow the yellow note on the canvas.

Tested with version 0.1.2 of the node on n8n 2.50. The three scheduled templates keep their memory in an n8n data table, which they create on the first run.

![Check every claim in a draft](draft-claim-check.png)
