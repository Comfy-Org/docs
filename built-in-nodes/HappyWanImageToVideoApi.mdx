---
title: "HappyWan Image to Video - ComfyUI Built-in Node Documentation"
description: "This node generates a video from a first frame, a last frame, or both using the HappyWan model."
sidebarTitle: "HappyWan Image to Video"
icon: "circle"
mode: wide
---

This node generates a video from a first frame, a last frame, or both using the HappyWan model. Connect at least one of the two frames and describe the motion you want; the node sends the request to the Wan API and returns the finished clip together with its final frame, so you can chain further shots from where the video ended.

## Inputs

### Common Inputs

| Parameter | Description | Data Type | Required | Range |
| --- | --- | --- | --- | --- |
| `model` | The HappyWan model variant to use. `happywan-prime` is the higher-fidelity variant and is priced higher. | DYNAMIC_COMBO | Yes | `"happywan"`<br />`"happywan-prime"` |

### happywan and happywan-prime Inputs

Both model variants expose the same parameter set except `resolution`: `happywan-prime` also offers `"4K"` and `"4K HDR"`, and `"4K HDR"` renders an HDR output.

| Parameter | Description | Data Type | Required | Range |
| --- | --- | --- | --- | --- |
| `first_frame` | The frame the video starts from. Connect `first_frame`, `last_frame`, or both; the node fails when neither is connected. | IMAGE | No | Single image, 240 to 8000 px per side, aspect ratio up to 8:1 |
| `last_frame` | The frame the video ends on. Connect `first_frame`, `last_frame`, or both. | IMAGE | No | Single image, 240 to 8000 px per side, aspect ratio up to 8:1 |
| `prompt` | Describes the motion and the scene. May be left empty. | STRING | Yes | Up to 25000 characters |
| `resolution` | Output resolution. (default: `"720P"`) | COMBO | Yes | `"480P"`<br />`"720P"`<br />`"1080P"`<br />`"4K"`<br />`"4K HDR"` |
| `ratio` | Output aspect ratio. With `"adaptive"`, the output keeps the shape of the first frame, or of the last frame when it is the only one connected; the other values crop the frame. | COMBO | Yes | `"adaptive"`<br />`"16:9"`<br />`"9:16"`<br />`"1:1"`<br />`"4:3"`<br />`"3:4"`<br />`"21:9"` |
| `duration` | Output duration in seconds. With `"auto"`, the model chooses the length, up to 45 seconds. (default: `"5"`) | COMBO | Yes | `"auto"`<br />`"2"` through `"45"` (integer seconds) |
| `audio` | Whether the output video contains an audio track. (default: true) | BOOLEAN | Yes | true<br />false |
| `seed` | Seed controls whether the node should re-run; results are non-deterministic regardless of seed. (default: 42) | INT | Yes | 0 to 2147483647 |
| `watermark` | Whether to add an AI-generated watermark to the result. Advanced option. (default: false) | BOOLEAN | Yes | true<br />false |

**Constraints:**

- At least one of `first_frame` and `last_frame` must be connected, otherwise the node raises an error.
- Each connected frame must be a single image, not a batch, must be 240 to 8000 pixels on each side, and must not be more extreme than 8:1 in either direction.
- With `ratio` set to `"adaptive"`, the output takes the shape of the connected frame. Any other value crops the frame to that ratio.

## Outputs

| Output Name | Description | Data Type |
| --- | --- | --- |
| `video` | The generated video. Includes an audio track when `audio` is enabled. | VIDEO |
| `last_frame` | The final frame of the generated video, usable as the first frame of a following shot. | IMAGE |

> This documentation was AI-generated. If you find any errors or have suggestions for improvement, please feel free to contribute! [Edit on GitHub](https://github.com/Comfy-Org/embedded-docs/blob/main/comfyui_embedded_docs/docs/HappyWanImageToVideoApi/en.md)

---
**Source fingerprint (SHA-256):** `23527e4ff2e46ecbc7bdb0d8bb25980d9b3806691bcf2c08998b0eec0e13b7bc`
