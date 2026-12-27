---
title: "HappyWan Reference to Video - ComfyUI Built-in Node Documentation"
description: "This node generates a video from a text prompt plus optional reference images, videos, and audio using the HappyWan model."
sidebarTitle: "HappyWan Reference to Video"
icon: "circle"
mode: wide
---

This node generates a video from a text prompt plus optional reference images, videos, and audio using the HappyWan model. Reference media can be combined freely and mentioned in the prompt as `@Image1`, `@Video1`, and `@Audio1`, so the model can carry a character, a style, or a soundtrack from your references into the new clip.

## Inputs

### Common Inputs

| Parameter | Description | Data Type | Required | Range |
| --- | --- | --- | --- | --- |
| `model` | The HappyWan model variant to use. `happywan-prime` is the higher-fidelity variant and is priced higher. | DYNAMIC_COMBO | Yes | `"happywan"`<br />`"happywan-prime"` |

### happywan and happywan-prime Inputs

Both model variants expose the same parameter set except `resolution`: `happywan-prime` also offers `"4K"` and `"4K HDR"`, and `"4K HDR"` renders an HDR output.

| Parameter | Description | Data Type | Required | Range |
| --- | --- | --- | --- | --- |
| `prompt` | Describes the video. Refer to connected reference media as `@Image1`, `@Video1`, `@Audio1`, numbered per type in input order. May be left empty. | STRING | Yes | Up to 25000 characters |
| `resolution` | Output resolution. (default: `"720P"`) | COMBO | Yes | `"480P"`<br />`"720P"`<br />`"1080P"`<br />`"4K"`<br />`"4K HDR"` |
| `ratio` | Output aspect ratio. With `"adaptive"`, the output shape is derived from the connected reference images and videos, and is 16:9 when neither is connected; audio-only references do not change the shape. | COMBO | Yes | `"adaptive"`<br />`"16:9"`<br />`"9:16"`<br />`"1:1"`<br />`"4:3"`<br />`"3:4"`<br />`"21:9"` |
| `duration` | Output duration in seconds. With `"auto"`, the model chooses the length, up to 45 seconds. (default: `"5"`) | COMBO | Yes | `"auto"`<br />`"2"` through `"45"` (integer seconds) |
| `audio` | Whether the output video contains an audio track. (default: true) | BOOLEAN | Yes | true<br />false |
| `seed` | Seed controls whether the node should re-run; results are non-deterministic regardless of seed. (default: 42) | INT | Yes | 0 to 2147483647 |
| `watermark` | Whether to add an AI-generated watermark to the result. Advanced option. (default: false) | BOOLEAN | Yes | true<br />false |

### Reference Inputs

| Parameter | Description | Data Type | Required | Range |
| --- | --- | --- | --- | --- |
| `reference_images` | Growable slot: connect up to 50 reference images. References are numbered as image1 to image50 in input order. | IMAGE | No | 0 to 50 images |
| `reference_videos` | Growable slot: connect up to 10 reference videos. References are numbered as video1 to video10 in input order. | VIDEO | No | 0 to 10 videos |
| `reference_audios` | Growable slot: connect up to 10 reference audio clips. References are numbered as audio1 to audio10 in input order. | AUDIO | No | 0 to 10 audio clips |

**Constraints:**

- Provide a prompt or at least one reference input, otherwise the node raises an error.
- Reference tags in the prompt must match connected inputs. For example, `@Image1` is the first connected reference image and `@Video2` is the second connected reference video; tags are numbered separately per type in input order, and a tag that points past the number of connected inputs is rejected.
- Each reference image must contain exactly one image, not a batch, must be at least 240×240 pixels, and must not be more extreme than 8:1 in either direction.
- Each reference video must be 2 to 45 seconds long, 24 to 60 fps, 240 to 4096 pixels on each side, and at most 8:1 in either direction. The node re-encodes it to H.264 MP4 before upload, and that encoded copy must stay under 200 MB, so a source file under 200 MB can still be rejected. The combined duration of all reference videos must not exceed 45 seconds. HDR videos (HDR or HDR PQ) are not accepted; connect an SDR video.
- Each reference audio clip must be 2 to 45 seconds long, and the combined duration of all reference audio clips must not exceed 45 seconds.

## Outputs

| Output Name | Description | Data Type |
| --- | --- | --- |
| `video` | The generated video. Includes an audio track when `audio` is enabled. | VIDEO |
| `last_frame` | The final frame of the generated video, usable as the first frame of a following shot. | IMAGE |

> This documentation was AI-generated. If you find any errors or have suggestions for improvement, please feel free to contribute! [Edit on GitHub](https://github.com/Comfy-Org/embedded-docs/blob/main/comfyui_embedded_docs/docs/HappyWanReferenceToVideoApi/en.md)

---
**Source fingerprint (SHA-256):** `83789b49acec94bb46b7e6ecda7e89f638ed568d5c2cfa48576a0f96b57afbf3`
