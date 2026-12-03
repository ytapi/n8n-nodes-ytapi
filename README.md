# n8n-nodes-ytapi

n8n community nodes for [YTAPI](https://ytapi.dev), an API for YouTube transcripts and data.

- **YTAPI** node: transcripts, video info, comments, channel videos and playlists, playlist videos, and search.
- **YTAPI Trigger**: starts a workflow when a channel uploads a new video, with its transcript.

Both nodes can be used as tools by the n8n AI Agent.

[Installation](#installation) · [Credentials](#credentials) · [YTAPI node](#ytapi-node) · [YTAPI Trigger](#ytapi-trigger) · [Credits](#credits) · [Example workflows](#example-workflows) · [Compatibility](#compatibility)

## Installation

**n8n Cloud and self-hosted, from the nodes panel:** open the nodes panel, search for **YTAPI**, and install it. On n8n Cloud an instance owner installs it once for the whole instance.

**Self-hosted, by package name:** go to **Settings → Community Nodes → Install** and enter `@ytapi/n8n-nodes-ytapi`. See n8n's [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

1. Sign up at [ytapi.dev](https://ytapi.dev). New accounts get free credits, no card needed.
2. Create an API key at [ytapi.dev/app/api-keys](https://ytapi.dev/app/api-keys). Keys start with `sk_`.
3. In n8n, add a **YTAPI API** credential and paste the key.

n8n checks the key with a free balance request when you save the credential.

## YTAPI node

| Resource | Operation | What it returns | Credits |
| --- | --- | --- | --- |
| Transcript | Get | The captions of a video as plain text, Markdown, timed segments, SRT or WebVTT | 1, free if the video has none |
| Video | Get | Title, description, chapters, counts, keywords, caption languages, related videos | 1 |
| Video | Get Basic Info | Title, channel, duration, thumbnails | free |
| Comment | Get Many | One item per comment, with author, likes and a cursor for replies | 1 per page of 20 |
| Channel | Get | Profile: title, handle, subscribers, video count, links | 1 |
| Channel | Get Videos | One item per upload, newest, oldest or most popular first | 1 per page of 30 |
| Channel | Get Latest Videos | The ~30 most recent uploads in one request | 1 |
| Channel | Get Playlists | One item per playlist | 1 per page |
| Playlist | Get | Playlist details | 1 |
| Playlist | Get Videos | One item per video | 1 per page of 100 |
| Search | Search | Videos, channels or playlists, with type, date, duration and sort filters | 1 per page |
| Account | Get Balance | Credit balance and tier | free |

Inputs accept what you would copy from a browser:

- **Video**: an ID (`dQw4w9WgXcQ`) or any video URL (`watch?v=`, `youtu.be/`, `/shorts/`, `/embed/`, `/live/`).
- **Channel**: an `@handle`, a channel ID (`UC…`), or a channel URL.
- **Playlist**: an ID or any URL with `list=`.

### Transcripts

- **Format**: Plain Text (default), Markdown (paragraphs with timestamps, good for LLMs and notes), Timed Segments (`start`, `end`, `duration` in seconds), SRT, or WebVTT.
- **Languages** (option): caption languages in order of preference, such as `en,es,*`. `*` means the video's own language. By default you get the original audio language.
- **Word Timestamps** (option): adds per-word times to Timed Segments where YouTube has them.
- **When No Transcript** (option): by default a video without captions (or private, removed, or not in the chosen languages) gives an item with `has_transcript: false` and a `reason`, so a run over a whole channel keeps going. Choose **Fail** to stop instead. No credit is charged for these.

Every transcript item has `video_id`, `has_transcript`, `language` and `track_kind` (`manual` for uploaded captions, `asr` for YouTube's automatic ones).

### Lists

**Get Many**, **Get Videos**, **Get Playlists** and **Search** return one n8n item per result. Turn on **Return All** to follow every page, or set **Limit**. Each page is one request and one credit, so a limit of 60 channel videos costs 2 credits.

## YTAPI Trigger

Starts the workflow when any of the listed channels uploads a new video.

- **Channels**: one or more `@handles`, channel IDs or URLs, separated by commas.
- **Include Transcript** (on by default): adds the transcript to each new video, in the format and languages you choose.
- **Wait for Captions (Hours)**: YouTube often adds automatic captions minutes to hours after an upload. A new video with no transcript yet is held and checked again on each poll, for up to this many hours (default 6), and then sent with `has_transcript: false`. Set 0 to send new videos at once.
- **Poll Times**: how often to check. Each check costs 1 credit per channel: every hour is 24 credits a day per channel, every minute would be 1,440.

The first check after you activate the workflow only records the channel's current videos, so you are not flooded with old uploads. **Fetch Test Event** returns the newest video of the first channel without changing anything.

Each output item has the video (`video_id`, `title`, `channel_id`, `channel_title`, `thumbnails`, `length_text`, `published_text`) and, with Include Transcript on, the transcript fields above.

## Credits

YTAPI charges credits per successful request; requests that fail or find no transcript are free. Credits never expire. See [pricing](https://ytapi.dev/#pricing) and the [credit cost of each endpoint](https://docs.ytapi.dev/credits/).

If the balance runs out the node fails with a link to top up. For rate limits or temporary YouTube errors, turn on **Retry On Fail** in the node settings.

## Example workflows

**Every transcript of a channel into Markdown files**

1. **Manual Trigger**
2. **YTAPI** · Channel · Get Videos · Channel `@yourchannel` · Return All
3. **YTAPI** · Transcript · Get · Video `{{ $json.video_id }}` · Format Markdown
4. **Filter** · `{{ $json.has_transcript }}` is true
5. **Convert to File** (or Google Drive, Notion, a vector store)

**Summarize every new video and post it to Slack**

1. **YTAPI Trigger** · Channels `@channel1, @channel2` · Include Transcript · Format Plain Text
2. **Filter** · `{{ $json.has_transcript }}` is true
3. **OpenAI** (or any LLM node) · "Summarize this video in five bullet points: `{{ $json.text }}`"
4. **Slack** · post the title, `https://youtu.be/{{ $json.video_id }}` and the summary

**Let an AI Agent research YouTube**

Add **YTAPI** as a tool of the **AI Agent** node. The agent can search YouTube, read transcripts and comments, and cite videos with timestamps.

## Compatibility

Tested with n8n 3.4. Requires Node.js 22 or later for local development.

## Resources

- [YTAPI documentation](https://docs.ytapi.dev)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Issues and feature requests](https://github.com/ytapi/n8n-nodes-ytapi/issues)

## License

[MIT](LICENSE.md)
