<img src="assets/icon.png" alt="" width="72" height="72">

# Chat Context for Paseo

[![Tests](https://github.com/apat183/paseo-chat-context/actions/workflows/test.yml/badge.svg)](https://github.com/apat183/paseo-chat-context/actions/workflows/test.yml) · [Releases](https://github.com/apat183/paseo-chat-context/releases) · [Privacy and permissions](PRIVACY.md) · [MIT license](LICENSE)

When you switch back to a chat, open **Context** above the composer. See the original objective, current focus, recent progress, decisions and open questions. Reading the saved card or hovering over the pill uses no model quota.

<img src="assets/context.png" alt="A Chat Context dialog showing the original objective, progress and an outstanding offline map test" width="520">

[Setup](#before-you-install) · [Explore the views](#pick-up-a-conversation) · [Update timing](#when-summaries-change) · [Troubleshooting](#troubleshooting)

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

<details>
<summary>See the host and device settings on a fresh installation</summary>

The host section controls the model and update schedule for everyone using this host. The display controls below it affect this device only. The example shows **None**, so generation stays off even though the automatic update switch is on.

![Chat Context settings with no provider selected, generation off and separate device controls for the dialog, inline summary and hover preview](assets/settings.png)

</details>

## Pick up a conversation

Imagine you’re back in an offline maps project after a few days away. The last reply mentions a successful airplane mode test. The card tells you what remains unsettled. You still need to check what happens when a download stops halfway through.

| Where to look | What it tells you |
| --- | --- |
| **Original objective** | The starting request, preserved even if the goal changes later. |
| **Current focus** | The part of the work underway now. |
| **Recent progress** | What has already changed or been checked. |
| **Decisions** | Choices worth carrying forward, such as keeping the previous map until a new one is ready. |
| **Still open** | The next unresolved question, test or task. |

### Get a quick reminder

Hover over **Context** on desktop for the objective and the first open item, or the current focus when there is no open item. The age beside **Context** tells you when the card was generated. The neighboring **GitHub** button in this example comes from the optional [GitHub plugin](https://github.com/apat183/paseo-github).

Turn on **Inline summary** in settings for a collapsible line beneath the conversation. In the example below, the line shows the focus and the hover preview shows the outstanding iOS test.

![The end of a conversation with a collapsible focus line and a hover preview over the Context button](assets/inline-hover.png)

### Keep the summary visible

![Paseo in dark mode with the conversation on the left and a matching Chat Context panel in Explorer](assets/sidebar.png)

Set **Open Context in** under **Settings → Plugins → Chat Context**. Each device has its own display settings. All views read the same card.

| Choose | When to use it |
| --- | --- |
| **Dialog** (default) | Read the full card over the chat and close it without losing your draft. |
| **Right sidebar** | Keep Explorer open while moving between chats. The card follows the focused chat. A file tab shows “Select a chat”. |
| **Main tab** | Keep a particular chat’s card open in its own tab while you work elsewhere. |
| **Popover** | Open a card anchored beside the Context button. |

**Hover preview** starts on independently of the choice above. **Inline summary** starts off. On compact screens the overlay views use a bottom sheet, and Main tab stays a tab.

## When summaries change

With automatic updates enabled, a completed turn triggers an update after **10 quiet seconds**. A quick follow-up folds into the next summary. Long turns have checkpoints at **1, 5, 10, 20 and 30 minutes**, then every 30 minutes. Unchanged progress is skipped. These checks run on the host even when the chat tab is closed.

An **In progress** preview includes the current request and visible assistant progress. The completed card stays saved until a new one is ready. Cancelling the turn drops the preview. A **Partial history** label means some history was missing or shortened. Check important decisions against the conversation.

For example, a 12-minute turn with new progress at every checkpoint can produce three previews at minutes 1, 5 and 10, followed by a completed summary. Each generated update uses quota. With automatic updates off, you decide when to press **Generate** or **Refresh**.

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
