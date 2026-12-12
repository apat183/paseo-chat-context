<img src="assets/icon.png" alt="" width="72" height="72">

# Chat Context for Paseo

[![Tests](https://github.com/apat183/paseo-chat-context/actions/workflows/test.yml/badge.svg)](https://github.com/apat183/paseo-chat-context/actions/workflows/test.yml) · [Releases](https://github.com/apat183/paseo-chat-context/releases) · [Privacy and permissions](PRIVACY.md) · [MIT license](LICENSE)

When you switch back to a chat, open **Context** above the composer. See the original objective, current focus, recent progress, decisions and open questions. Reading the saved card or hovering over the pill uses no model quota.

<img src="assets/context.png" alt="A Chat Context dialog showing the original objective, progress and an outstanding offline map test" width="520">

## Before you install

Use a plugin-enabled Paseo host **0.21.1 or later** with Git. **Generation starts off.** A saved model applies across the host, including eligible chats that use other providers. Each update sends conversation text to that model and uses the host CLI’s login and quota. Read [what the plugin shares and stores](PRIVACY.md) before enabling it on a shared host.

This release checks for these exact CLI versions on **Linux**. The provider must also be enabled in Paseo and signed in on the host.

| Provider in Paseo | Required CLI | Available models |
| --- | --- | --- |
| Built-in Claude | Claude Code `2.1.346` with restricted mode available | Selectable Claude models |
| Antigravity provider | `agy` `1.5.30` | Direct Gemini 4 Neon, Carbon or Hydrogen and Claude Opus or Sonnet 5.5, at Low effort |

Other versions and providers, including Codex, are unavailable for generating summaries in this release. A Codex conversation can still be summarized by a supported provider. The plugin never switches to another model on its own.

## Get your first summary

```sh
paseo plugin add git:apat183/paseo-chat-context --ref v1.0.1
paseo plugin ls chat-context
```

1. Approve the plugin on your device if prompted. Open **Settings → Plugins → Chat Context**.
2. Pick **Default provider** and **Default model**. For manual summaries only, turn off **Automatic updates** before pressing **Save**.
3. Open an existing chat and choose **Context → Generate**. Saving the setting leaves older chats alone. **Refresh** requests a new summary for the current chat.
4. To stop all generation, select **None** as the provider and save. Previously saved cards stay readable.

## When summaries change

With automatic updates enabled, a completed turn triggers an update after **10 quiet seconds**. A quick follow-up folds into the next summary. Long turns have checkpoints at **1, 5, 10, 20 and 30 minutes**, then every 30 minutes. Unchanged progress is skipped. These checks run on the host even when the chat tab is closed.

An **In progress** preview includes the current request and visible assistant progress. The completed card stays saved until a new one is ready. Cancelling the turn drops the preview. A **Partial history** label means some history was missing or shortened. Check important decisions against the conversation.

## Choose a view

![Paseo in dark mode with the conversation on the left and a matching Chat Context panel in Explorer](assets/sidebar.png)

Set **Open Context in** separately on each device. **Dialog** opens over the chat by default. **Right sidebar** follows the focused chat in Explorer. **Main tab** keeps one tab per chat. **Popover** anchors a card beside the pill. On compact screens the overlay views use a bottom sheet.

**Hover preview** is on by default on desktop. Enable **Inline summary** to add a collapsible card at the bottom of each chat. All views use the same saved summary.

## Troubleshooting

- **Missing provider or model** — Check the host OS, exact CLI version, login and model visibility in Paseo, then use **Refresh** in settings. Managed Claude settings can prevent restricted operation.
- **Waiting for an update** — Finish outstanding permission requests. Background tasks and child agents are excluded from automatic updates. Requests time out after 60 seconds. A failure leaves the last successful card available.
- **Another device changed the model** — Use **Reload** to read the latest host setting. **Discard** abandons a draft change.

## Updates and removal

Review the [release notes](CHANGELOG.md) before updating. To switch to a specific release, replace `v1.0.1` in `paseo plugin update chat-context --ref v1.0.1` with its tag. To stop the plugin, run `paseo plugin disable chat-context`. Settings and saved cards persist. Clear the saved model first if you want generation to stay off after re-enabling.

## Development

Use Node.js 22.18+ and Git. CI runs the same checks on Linux with Node.js 22 and 24.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
```

Tests use synthetic chats and fake model responses. The optional `scripts/check-provider.ts` check is separate. It sends a fixed synthetic request to a live provider and uses quota. Screenshots show a fictional project and sample data. The [icon source](docs/icon.svg) is included.
