# Privacy and permissions

## Decide who can see chat data

Chat Context runs on the Paseo host with the daemon user’s operating system permissions. The generation setting is shared across the host. Confirm that everyone using the host agrees to send chat content to the selected provider before enabling it.

A fresh installation has no model selected. The plugin reads Paseo’s provider catalogue and checks local CLI versions for compatibility. It sends no conversation text for summarization until you save a model. Choosing a model in the picker alone leaves the previous setting in effect.

## What goes to a provider

The provider receives a summarization instruction and a bounded excerpt of the conversation. The plugin uses the selected CLI’s login and quota. This can differ from a custom Paseo profile or the original chat’s provider.

| Trigger | Text included |
| --- | --- |
| First summary | The opening request when available and up to eight recent completed exchanges. |
| Later summaries | The previous card and new ordinary user and assistant messages. A manual refresh with no new turns can reuse recent exchanges. |
| Live update | The current user request and available visible assistant progress, with summary context. |

Source text is limited to 24,000 characters per request. Tool events and results, hidden reasoning, plugin rows and attachments are excluded. Anything typed or repeated in an ordinary message can still be shared, including pasted credentials, source code or quoted tool output. Treat summaries as sensitive.

**Automatic updates** covers eligible interactive workspace chats on the host, including chats you have closed on your device. It skips child agents and background runs. During long turns it can make several calls before the final update. Each call can use quota. To review each request yourself, switch automatic updates off and save before generating.

## Execution and storage

- The plugin launches the selected CLI in a temporary directory and requests restricted text generation. It checks the executable version, selected model and reported actions. It removes the temporary directory after the request. The installation and login of provider software remain under your control.
- Claude runs with session persistence disabled. Antigravity retains local CLI history. Provider services can retain submitted data according to your account settings and their own terms. The plugin adds no separate analytics or cloud storage service.
- Paseo stores the latest completed card and its model, time and history coverage in the chat’s `chat-context.summary` metadata. Anyone able to read that chat can read the card. A live preview stays in memory. The plugin adds no messages to the conversation.
- The model and automation settings live on the host. Display preferences live on each device.

## Stop generation or remove a card

Choose **None** under **Default provider** and save to stop manual and automatic generation. Existing cards remain available. Archiving a chat while the plugin is running removes the saved metadata key for that chat. Disabling the plugin leaves settings and existing cards in place.

Removing a card does not delete the original conversation, provider records or local CLI history. Manage those separately with Paseo and your provider.
