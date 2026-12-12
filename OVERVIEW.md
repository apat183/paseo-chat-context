The Context pill above the chat composer opens a summary of the original objective, current focus, progress, decisions and open questions. Read it in a dialog, the Explorer sidebar, a main tab or a popover. Explorer follows the focused chat as you switch tabs. On desktop, hover for the original objective and next open item. An optional inline summary shows the latest focus at the end of the conversation. Expand it to see the full card.

## Setup

Use Paseo 0.21.1 or later. Generating summaries requires a Linux host with a supported provider enabled in Paseo and signed in locally.

- Built-in Claude requires Claude Code 2.1.346 with restricted mode available.
- Antigravity requires CLI 1.5.30 and a direct Gemini 4 Neon, Carbon or Hydrogen model or Claude Opus or Sonnet 5.5 at Low effort.

Other providers and CLI versions cannot generate summaries in this release. In Chat Context settings, select a provider and model and save. Generation stays off until then. For manual use, turn off automatic updates before saving.

## Timing and access

Automatic updates run across eligible chats on the host, including conversations with other providers. A completed turn triggers a summary after ten quiet seconds. Long turns can send the request and visible progress at 1, 5, 10, 20 and 30 minutes, then every 30 minutes. Unchanged progress is skipped. Reading a card uses no quota.

The server plugin runs with the host user’s permissions. It uses the selected CLI’s login and quota to send up to 24,000 characters of user and assistant text plus summary context. Tool results, reasoning and attachments are excluded. Pasted text can include secrets. Providers may retain submissions, and Antigravity keeps local history.

The latest completed card is saved in chat metadata and visible to devices with access to that chat. Live previews stay in memory. Select None and save to stop generation. Verify important details against the original chat.
