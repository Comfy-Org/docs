---
title: "Kling 4.5 Image to Video - ComfyUI Built-in Node Documentation"
description: "Generates a video with audio that starts on a first frame, ends on a last frame, or both, 3 to 45 seconds long, using the Kling 4.5 model."
sidebarTitle: "Kling 4.5 Image to Video"
icon: "circle"
mode: wide
---

Generates a video with audio that starts on a first frame, ends on a last frame, or both, 3 to 45 seconds long, using the Kling 4.5 model. The video takes the aspect ratio of the first frame, or of the last frame when it is the only one. At 480p the result is a draft: connect the node's `draft_id` output to Kling 4.5 Draft to Final to render the same video at 1080p.

## Inputs

### Common Inputs

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `model` | Model selector. `"kling-4.5-preview"` renders 480p drafts or 1080p finals, 3 to 45 seconds long. Selecting a model reveals its inputs below. | DYNAMIC_COMBO | Yes | `"kling-4.5-preview"` |

### kling-4.5-preview Inputs

These inputs appear when `model` is set to `"kling-4.5-preview"`. At least one of the frame inputs must be connected.

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `first_frame` | Optional frame the video starts on. | IMAGE | No | - |
| `last_frame` | Optional frame the video ends on. | IMAGE | No | - |
| `prompt` | Optional description of the motion. Required when only `last_frame` is connected. Refer to the connected frames in order as `@Image1` and `@Image2`; a `last_frame` connected alone is `@Image1`. Default: empty string. | STRING | Yes | Multiline text |
| `resolution` | Resolution of the output video. A 480p result is a draft: Kling 4.5 Draft to Final turns it into the same video at 1080p. Default: `"480p"`. | COMBO | Yes | `"480p"`<br />`"1080p"` |
| `duration` | Length of the generated video in seconds. Default: 5. | INT | Yes | 3 to 45 |
| `seed` | Seed controls whether the node should re-run; results are non-deterministic regardless of seed. Default: 42. | INT | Yes | 0 to 2147483647 |

**Constraints and behavior:**

* Connect `first_frame`, `last_frame`, or both; at least one frame is required.
* When only `last_frame` is connected, a prompt must be provided.
* Every frame must be at least 300x300 pixels with an aspect ratio between 2:5 and 5:2.
* A prompt that mentions `@ImageN` raises an error when fewer than N frames are connected.
* Only 480p results are drafts. When `resolution` is set to `"1080p"`, disconnect the `draft_id` output; a linked `draft_id` raises an error.

## Outputs

| Output Name | Description | Data Type |
|-------------|-------------|-----------|
| `video` | The generated video, downloaded from the provider once the task completes. | VIDEO |
| `draft_id` | Kling ID of a 480p result. Connect it to Kling 4.5 Draft to Final to render the 1080p final. | STRING |

> This documentation was AI-generated. If you find any errors or have suggestions for improvement, please feel free to contribute! [Edit on GitHub](https://github.com/Comfy-Org/embedded-docs/blob/main/comfyui_embedded_docs/docs/Kling45ImageToVideoNode/en.md)

---
**Source fingerprint (SHA-256):** `dfa325f64d7385864852f2d9d415befb884c3cd70d5bc069ce089ce4bdd43f58`
