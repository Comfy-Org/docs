---
title: "ByteDance Seedance 2.5 Reference to Video - ComfyUI Built-in Node Documentation"
description: "ByteDance Seedance 2.5 Reference to Video generates, edits, or extends videos using ByteDance Seedance models (Seedance 2.6, 2.5, 2.5 Draft, 2.0, 2.0 Fast"
sidebarTitle: "ByteDance Seedance 2.5 Reference to Video"
icon: "circle"
mode: wide
---

ByteDance Seedance 2.5 Reference to Video generates, edits, or extends videos using ByteDance Seedance models (Seedance 2.6, 2.5, 2.5 Draft, 2.0, 2.0 Fast, and 2.0 Mini) guided by a text prompt and optional reference images, videos, audio, or previously uploaded library assets. It uploads the references, submits a generation task, waits for completion, and returns the finished video file. Selecting `Seedance 2.5 Draft` renders a fast 480p preview instead; connect the resulting `draft_task_id` to the ByteDance Seedance 2.5 Draft to Final Video node to render the 1080p or 4k final.

## Inputs

### Common Inputs

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `model` | Model selector. Seedance 2.6 for the newest model, 720p to 4k videos up to 30 seconds; Seedance 2.5 for 480p to 4k videos up to 30 seconds; Seedance 2.5 Draft for a fast 480p preview whose `draft_task_id` output renders the 1080p or 4k final in the ByteDance Seedance 2.5 Draft to Final Video node; Seedance 2.5 Flash for 480p and 720p videos up to 30 seconds; Seedance 2.0 for maximum quality and 4k; Fast for speed optimization; Mini for the fastest, lowest-cost generation. Selecting a model changes the input widgets shown below. | DYNAMIC_COMBO | Yes | "Seedance 2.6"<br />"Seedance 2.5"<br />"Seedance 2.5 Draft"<br />"Seedance 2.5 Flash"<br />"Seedance 2.0"<br />"Seedance 2.0 Fast"<br />"Seedance 2.0 Mini" |
| `seed` | Seed controls whether the node should re-run; results are non-deterministic regardless of seed. Default: 0. | INT | Yes | 0 to 2147483647 |
| `watermark` | Whether to add a watermark to the video. Default: False. Advanced setting. | BOOLEAN | Yes | true<br />false |

### Seedance 2.6 Inputs

These inputs appear when `model` is set to "Seedance 2.6".

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `prompt` | Text prompt for video generation. Put spoken lines in double quotes to steer the generated dialogue. Default: empty string. | STRING | Yes | Multiline text |
| `resolution` | Resolution of the output video. Default: 720p. Use the exact lowercase value `"4k"` to render at 4k. | COMBO | Yes | "720p"<br />"1080p"<br />"4k" |
| `ratio` | Aspect ratio of the output video. Default: 16:9. | COMBO | Yes | "16:9"<br />"4:3"<br />"1:1"<br />"3:4"<br />"9:16"<br />"21:9"<br />"adaptive" |
| `duration` | Duration of the output video in seconds (4-30). Default: 5. | INT | Yes | 4 to 30 |
| `generate_audio` | Enable audio generation for the output video. Default: True. | BOOLEAN | Yes | true<br />false |
| `task_type` | What to do with the reference media. Every value except auto is validated when the task is submitted, so mismatched settings fail before generation starts.<br />auto: the model infers the task from the prompt and inputs, and settings that conflict with its reading fail only after generation has started.<br />reference: generate a new video guided by the reference images, videos, and audio.<br />edit: change a connected reference video (add, remove, replace); the output keeps the source clip's own length and aspect ratio, and the duration and ratio widgets are ignored.<br />extend: continue a connected reference video forward or backward; the prompt should say "extend forward", "extend backward", or "continue", the aspect ratio follows the source clip, and the output contains only the newly generated segment of the duration you set, not the source clip. Default: auto. | COMBO | Yes | "auto"<br />"reference"<br />"edit"<br />"extend" |
| `output_format` | Container format of the output video. Default: mp4. | COMBO | Yes | "mp4" |

### Seedance 2.5 Inputs

These inputs appear when `model` is set to "Seedance 2.5".

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `prompt` | Text prompt for video generation. Put spoken lines in double quotes to steer the generated dialogue. Default: empty string. | STRING | Yes | Multiline text |
| `resolution` | Resolution of the output video. Default: 720p. Use the exact lowercase value `"4k"` to render at 4k. The Seedance 2.5 Draft model renders 480p only; to get 4k, render the draft's final with the ByteDance Seedance 2.5 Draft to Final Video node and set that node's `resolution` to `"4k"` (its default is `"1080p"`). If you rerun the Draft, set its seed control to fixed first (or paste the `draft_task_id` of the draft you reviewed into that node); otherwise the rerun makes a new draft and the final will not match the one you reviewed. | COMBO | Yes | "480p"<br />"720p"<br />"1080p"<br />"4k" |
| `ratio` | Aspect ratio of the output video. Default: 16:9. | COMBO | Yes | "16:9"<br />"4:3"<br />"1:1"<br />"3:4"<br />"9:16"<br />"21:9"<br />"adaptive" |
| `duration` | Duration of the output video in seconds (4-30). Default: 5. | INT | Yes | 4 to 30 |
| `generate_audio` | Enable audio generation for the output video. Default: True. | BOOLEAN | Yes | true<br />false |
| `task_type` | What to do with the reference media. Every value except auto is validated when the task is submitted, so mismatched settings fail before generation starts.<br />auto: the model infers the task from the prompt and inputs, and settings that conflict with its reading fail only after generation has started.<br />reference: generate a new video guided by the reference images, videos, and audio.<br />edit: change a connected reference video (add, remove, replace); the output keeps the source clip's own length and aspect ratio, and the duration and ratio widgets are ignored.<br />extend: continue a connected reference video forward or backward; the prompt should say "extend forward", "extend backward", or "continue", the aspect ratio follows the source clip, and the output contains only the newly generated segment of the duration you set, not the source clip. Default: auto. | COMBO | Yes | "auto"<br />"reference"<br />"edit"<br />"extend" |
| `output_format` | Container format of the output video. Default: mp4. | COMBO | Yes | "mp4" |

### Seedance 2.5 Draft Inputs

These inputs appear when `model` is set to "Seedance 2.5 Draft". The parameter set matches Seedance 2.5 above, except that `resolution` offers only `"480p"` (default `"480p"`).

### Seedance 2.5 Flash Inputs

These inputs appear when `model` is set to "Seedance 2.5 Flash".

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `prompt` | Text prompt for video generation. Put spoken lines in double quotes to steer the generated dialogue. Default: empty string. | STRING | Yes | Multiline text |
| `resolution` | Resolution of the output video. (default: `"720p"`) | COMBO | Yes | "480p"<br />"720p" |
| `ratio` | Aspect ratio of the output video. Default: 16:9. | COMBO | Yes | "16:9"<br />"4:3"<br />"1:1"<br />"3:4"<br />"9:16"<br />"21:9"<br />"adaptive" |
| `duration` | Duration of the output video in seconds (4-30). Default: 5. | INT | Yes | 4 to 30 |
| `generate_audio` | Enable audio generation for the output video. Default: True. | BOOLEAN | Yes | true<br />false |
| `task_type` | What to do with the reference media. Every value except auto is validated when the task is submitted, so mismatched settings fail before generation starts.<br />auto: the model infers the task from the prompt and inputs, and settings that conflict with its reading fail only after generation has started.<br />reference: generate a new video guided by the reference images, videos, and audio.<br />edit: change a connected reference video (add, remove, replace); the output keeps the source clip's own length and aspect ratio, and the duration and ratio widgets are ignored.<br />extend: continue a connected reference video forward or backward; the prompt should say "extend forward", "extend backward", or "continue", the aspect ratio follows the source clip, and the output contains only the newly generated segment of the duration you set, not the source clip. Default: auto. | COMBO | Yes | "auto"<br />"reference"<br />"edit"<br />"extend" |
| `output_format` | Container format of the output video. Default: mp4. | COMBO | Yes | "mp4" |

### Seedance 2.0 Inputs

These inputs appear when `model` is set to "Seedance 2.0".

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `prompt` | Text prompt for video generation. Default: empty string. | STRING | Yes | Multiline text |
| `resolution` | Resolution of the output video. | COMBO | Yes | "480p"<br />"720p"<br />"1080p"<br />"4k" |
| `ratio` | Aspect ratio of the output video. Default: adaptive. | COMBO | Yes | "16:9"<br />"4:3"<br />"1:1"<br />"3:4"<br />"9:16"<br />"21:9"<br />"adaptive" |
| `duration` | Duration of the output video in seconds (4-15). Default: 7. | INT | Yes | 4 to 15 |
| `generate_audio` | Enable audio generation for the output video. Default: True. | BOOLEAN | Yes | true<br />false |

### Seedance 2.0 Fast and Seedance 2.0 Mini Inputs

These inputs appear when `model` is set to "Seedance 2.0 Fast" or "Seedance 2.0 Mini". Both models share the same input set.

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `prompt` | Text prompt for video generation. Default: empty string. | STRING | Yes | Multiline text |
| `resolution` | Resolution of the output video. | COMBO | Yes | "480p"<br />"720p" |
| `ratio` | Aspect ratio of the output video. Default: adaptive. | COMBO | Yes | "16:9"<br />"4:3"<br />"1:1"<br />"3:4"<br />"9:16"<br />"21:9"<br />"adaptive" |
| `duration` | Duration of the output video in seconds (4-15). Default: 7. | INT | Yes | 4 to 15 |
| `generate_audio` | Enable audio generation for the output video. Default: True. | BOOLEAN | Yes | true<br />false |

### Reference Inputs

These growable reference slots are available for all models. The maximum number of slots differs per model: Seedance 2.6 and Seedance 2.5 support up to 30 images, 10 videos, 10 audios, and 30 assets; Seedance 2.5 Flash supports up to 10 images, 5 videos, 5 audios, and 10 assets; Seedance 2.0, 2.0 Fast, and 2.0 Mini support up to 9 images, 3 videos, 3 audios, and 9 assets. Seedance 2.5 Draft shares the Seedance 2.5 limits.

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `reference_images` | Growable slot: connect 1..N reference images that guide the output. The count limit is per model (see model sections). Images are validated for aspect ratio (0.4 to 2.5) and auto-downscaled to a maximum side of 6000 pixels. | IMAGE | No | 1..9 slots (Seedance 2.0 family)<br />1..30 slots (Seedance 2.6 / 2.5 / 2.5 Draft)<br />1..10 slots (Seedance 2.5 Flash) |
| `reference_videos` | Growable slot: connect 1..N reference videos. The count limit is per model (see model sections). Each video must be at least 1.8 seconds long and must fit the pixel limits for the selected model and resolution. | VIDEO | No | 1..3 slots (Seedance 2.0 family)<br />1..10 slots (Seedance 2.6 / 2.5 / 2.5 Draft)<br />1..5 slots (Seedance 2.5 Flash) |
| `reference_audios` | Growable slot: connect 1..N reference audio tracks. The count limit is per model (see model sections). Each audio must be at least 1.8 seconds long. | AUDIO | No | 1..3 slots (Seedance 2.0 family)<br />1..10 slots (Seedance 2.6 / 2.5 / 2.5 Draft)<br />1..5 slots (Seedance 2.5 Flash) |
| `reference_assets` | Growable slot: connect 1..N asset ID strings for media already uploaded to the Seedance virtual library. Each asset must be Active. You can refer to an asset in the prompt with tokens such as `asset1` or `asset 1`; the node replaces them with the asset's positional label (for example "Image 2" or "Video 1"). | STRING | No | 1..9 slots (Seedance 2.0 family)<br />1..30 slots (Seedance 2.6 / 2.5 / 2.5 Draft)<br />1..10 slots (Seedance 2.5 Flash) |
| `auto_downscale` | Automatically downscale reference videos that exceed the model's pixel budget for the selected resolution. Aspect ratio is preserved; videos already within limits are untouched. Default: True. | BOOLEAN | No | true<br />false |
| `auto_upscale` | Automatically upscale reference videos that are below the model's minimum pixel count for the selected resolution. Aspect ratio is preserved; videos already meeting the minimum are untouched. Note: upscaling a low-resolution source does not add real detail and may produce lower-quality generations. Default: False. Advanced setting. | BOOLEAN | No | true<br />false |

**Note:** At least one reference image, video, or asset is required to run the node (Seedance 2.6, Seedance 2.5 and Seedance 2.5 Flash also accepts audio-only references). Reference videos and audios must each be at least 1.8 seconds long, and the combined duration of all reference videos (and separately, all reference audios) must not exceed the selected model's maximum total seconds. Reference images must have an aspect ratio between roughly 2:5 and 5:2 (0.4 to 2.5), be at least 300x300 pixels, and are automatically downscaled to a maximum side of 6000 pixels. The `task_type` "edit" and "extend" options are only available with Seedance 2.6, Seedance 2.5 and Seedance 2.5 Flash and both require at least one reference video; when "edit" is used, the output keeps the source clip's own length and aspect ratio and the `duration` and `ratio` widgets are ignored, and when "extend" is used, the output contains only the newly generated segment at the duration you set. Referenced assets must be in Active status, otherwise the task fails. Every run returns its task ID as `draft_task_id`, but only a `Seedance 2.5 Draft` run's ID can be rendered by the ByteDance Seedance 2.5 Draft to Final Video node, so with any other model the output must be left unconnected, otherwise the run fails.

## Outputs

| Output Name | Description | Data Type |
|-------------|-------------|-----------|
| `video` | The generated video, downloaded from the provider once the generation task completes. Contains audio when audio generation is enabled. | VIDEO |
| `draft_task_id` | Task ID returned by the run. Only a `Seedance 2.5 Draft` run produces a draft that the ByteDance Seedance 2.5 Draft to Final Video node can render; with any other model the output must be left unconnected, otherwise the run fails. | STRING |

> This documentation was AI-generated. If you find any errors or have suggestions for improvement, please feel free to contribute! [Edit on GitHub](https://github.com/Comfy-Org/embedded-docs/blob/main/comfyui_embedded_docs/docs/ByteDance2ReferenceNodeV2/en.md)

---
**Source fingerprint (SHA-256):** `0812d9bb723c984c3f81b2717023f94b7f8a9b79cf0ae5380903e4b3467416f4`
