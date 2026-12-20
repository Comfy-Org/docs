---
title: "Kling 4.5 Preview in ComfyUI: Text and Image to Video"
description: "Generate multi-shot video with Kling 4.5 Preview in ComfyUI from text or frames, 3 to 45 seconds with native audio: draft at 480p, finish at 1080p."
sidebarTitle: "Kling 4.5 Preview"
---
import ReqHint from "/snippets/tutorials/partner-nodes/req-hint.mdx";
import UpdateReminder from "/snippets/tutorials/update-reminder.mdx";

**Kling 4.5 Preview** is Kling AI's preview video model, available in ComfyUI as Partner Nodes. It generates up to 45 seconds of video in a single generation, follows complex prompts with greater precision, and renders dialogue, music and sound effects natively. Two templates ship with it, and a third node, **Kling 4.5 Draft to Final**, turns a 480p draft into the same video at 1080p.

## What Kling 4.5 Preview is good at

- **Up to 45 seconds in one generation**: set `duration` from 3 to 45 in 1-second steps
- **Stronger prompt understanding**: follows a prompt of up to 16,000 tokens that specifies shot order, visual details, character actions and narrative pacing, and fills in unspecified details while preserving the core intent
- **Motion and camera work**: tracking shots, orbits and fly-throughs stay steady, and characters convey emotion through expressions, tone and gestures, reacting naturally in dialogue
- **Dialogue, music and sound effects**: multilingual dialogue with precise lip sync and natural delivery, music across a wide range of styles, and layered ambient sound and action effects
- **Draft mode**: test an idea with a lower-cost 480p draft, then render the final video at 1080p
- **Frames or text**: Text to Video works from a prompt alone; Image to Video uses a first frame, or first and last frames
- **Frame references**: name connected frames in the prompt as `@Image1` and `@Image2`

## Use it

These nodes run through the Kling API, so they need a Comfy account with credits and download no model files locally. See [Partner Nodes pricing](/tutorials/partner-nodes/pricing) for per-second rates and [Concurrency limits](/tutorials/partner-nodes/concurrency-limits) for how many requests you can have in flight.

<ReqHint/>
<UpdateReminder/>

## Kling 4.5 Preview: Text to Video {#api_kling45_preview_t2v}

Generates a multi-shot clip from a prompt alone. No input files are required.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_kling45_preview_t2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_kling45_preview_t2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=kling-4-5-preview">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_kling45_preview_t2v.json">
    Download JSON or search "Kling 4.5 Preview: Text to Video" in Template Library
  </Card>
</CardGroup>

1. Write the prompt into **Kling 4.5 Text to Video**. A prompt of up to 16,000 tokens can specify shot order, visual details, character actions and narrative pacing
2. Pick `aspect_ratio` and `duration`, and keep `resolution` at `480p` for a draft
3. Click **Queue**

## Kling 4.5 Preview: Image to Video {#api_kling45_preview_i2v}

Animates from still frames: an optional first frame, an optional last frame, or both. The clip takes the aspect ratio of the first frame, or of the last frame when it is the only one connected.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_kling45_preview_i2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_kling45_preview_i2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=kling-4-5-preview">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_kling45_preview_i2v.json">
    Download JSON or search "Kling 4.5 Preview: Image to Video" in Template Library
  </Card>
</CardGroup>

**Input material**

<CardGroup cols={1}>
  <Card title="samurai_standoff_battlefield.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/samurai_standoff_battlefield.png">
    Load into `first_frame`
  </Card>
</CardGroup>

1. Connect a `first_frame`, a `last_frame`, or both
2. Describe the action, the camera, and the sound. Name connected frames in the prompt as `@Image1` and `@Image2`; a `last_frame` connected alone is `@Image1`. A prompt is required when only `last_frame` is connected
3. Pick `duration`, and keep `resolution` at `480p` for a draft
4. Click **Queue**

## Draft and final

A `480p` run is a draft. The **Kling 4.5 Text to Video** and **Kling 4.5 Image to Video** nodes return a `draft_id` output, and **Kling 4.5 Draft to Final** renders that draft as the same video at `1080p`, with the same shots, motion, and audio.

Both templates already wire the draft path:

1. Run the workflow at `480p`. The `Save Text` node shows the `draft_id`
2. Copy the `draft_id`
3. Select the **Kling 4.5 Draft to Final** node and press `Ctrl-B` to enable it
4. Paste the `draft_id` into the node
5. Run only that node with [Partial Execution](/interface/features/partial-execution)

<Note>
- Set the source node's seed control to `fixed` before the next run, otherwise it generates a new draft instead of reusing the one you reviewed
- A draft can be finalized for 14 days
- Each **Kling 4.5 Draft to Final** run is billed again at the 1080p rate for the draft's length
- Only `480p` runs produce a `draft_id`. If you set `resolution` to `1080p`, disconnect the `draft_id` output
</Note>

## Prompt notes

Kling's official prompting guidance covers what to put in a prompt:

- **Order the prompt by motion**: format and duration, opening frame and subject position, the start, development and end of the action, one primary camera move and its speed, environment and physical effects, lighting and lens, continuity anchors such as identity, wardrobe, product structure, logo and architecture, then necessary constraints such as no extra subjects, deformation, text or watermark
- **Plan shots by length**: 5 seconds fits one action and one camera move; 10 seconds fits one action with setup and result, or two simple connected beats; use 15 seconds or more for a compact multi-beat sequence
- **Write multi-shot prompts shot by shot**: give each shot a duration, framing, one narrative task, the subject action, the camera movement and a continuity anchor, and keep the shot durations summing to the total duration
- **Prompt length**: up to 16,000 tokens

## Settings

| Setting | What it does |
|---|---|
| `resolution` | `480p` (default) or `1080p`. A `480p` result is a draft for **Kling 4.5 Draft to Final** |
| `duration` | Clip length in seconds, from 3 to 45. Default 5 |
| `aspect_ratio` | Text to Video only: `16:9`, `9:16`, `1:1`, `21:9`, `4:3`, or `3:4`. Image to Video follows the frame instead |
| `prompt` | The prompt for the shot, up to 16,000 tokens. Required in Text to Video and when Image to Video has only `last_frame` connected |
| `first_frame` | Image to Video: the opening frame |
| `last_frame` | Image to Video: the closing frame. Refers to connected frames in order as `@Image1` and `@Image2` |
| `seed` | Controls whether the node re-runs; results are non-deterministic regardless of the seed |
| `draft_id` | Draft to Final: the `draft_id` output of a `480p` run, or a pasted draft ID |

Images can be up to 30 MB, must be at least 300 x 300 px, and must have an aspect ratio between 2:5 and 5:2.

## Get started

1. Update ComfyUI to 0.49.0 or newer: these workflows use the Kling 4.5 nodes
2. Open the Template Library and search for `Kling 4.5 Preview`
3. Drag a template onto the canvas, replace the sample inputs if it has any, then click **Queue**
