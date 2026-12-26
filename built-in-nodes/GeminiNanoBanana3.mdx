---
title: "Gemini Nano Banana 3 - ComfyUI Built-in Node Documentation"
description: "This node generates or edits images with Google's Gemini Nano Banana 3 model through the Comfy API."
sidebarTitle: "Gemini Nano Banana 3"
icon: "circle"
mode: wide
---

This node generates or edits images with Google's Gemini Nano Banana 3 model through the Comfy API. Send a text prompt to create a new image, or connect up to 14 reference images and an optional mask to edit them. The `resolution` input selects a preset output size (1K, 2K, 4K, or 8K), each with its own aspect ratio, or a custom pixel size.

## Inputs

### Common Inputs

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `images` | Optional reference images to edit, up to 14. Growable slot: connect `image_1` through `image_14`. | IMAGE | No | 0 to 14 images |
| `mask` | Paint what should change in image 1 in white, including shadows, and describe only that change. Gray above 50% counts as white, so soft edges have no effect, and the edit can blend slightly past the edge. The output keeps image 1's size, resized into the 512 x 512 to 2048 x 2048 range if needed; `resolution` is ignored. | MASK | No | - |
| `prompt` | Text prompt describing the image to generate or the edits to apply. Must not be empty. (default: empty) | STRING | Yes | N/A |
| `resolution` | Output size preset. `1K`, `2K`, `4K`, and `8K` each expose an `aspect_ratio` input; `custom` exposes `width` and `height`. (default: 1K) | DYNAMIC_COMBO | Yes | `"1K"`<br />`"2K"`<br />`"4K"`<br />`"8K"`<br />`"custom"` |
| `background` | Background handling. `transparent` returns images with an alpha channel; `auto` lets the model decide. (default: auto) | COMBO | Yes | `"auto"`<br />`"opaque"`<br />`"transparent"` |
| `thinking_level` | Thinking level the model uses before answering. (default: MEDIUM) | COMBO | Yes | `"MINIMAL"`<br />`"MEDIUM"`<br />`"HIGH"` |
| `seed` | The model ignores the seed. Change it to run the node again with the same inputs. (default: 42) | INT | Yes | 0 to 18446744073709551615 |
| `response_modalities` | Determines the response format. `IMAGE` returns only images; `IMAGE+TEXT` returns images and a text response. Advanced parameter. | COMBO | Yes | `"IMAGE"`<br />`"IMAGE+TEXT"` |
| `system_prompt` | Foundational instructions that dictate the model's behavior. Defaults to a built-in prompt that always produces an image. Not sent with a mask: Google's mask edits do not accept a system prompt. Advanced parameter. | STRING | No | N/A |
| `input_detail` | How much detail the model reads from each input image. It rarely changes results; higher levels cost slightly more. `auto` uses Google's default (`high`). With a mask, image 1 always uses the default. (default: `"auto"`) | COMBO | No | `"auto"`<br />`"low"`<br />`"medium"`<br />`"high"`<br />`"ultra_high"` |

### Preset Resolution Inputs (1K, 2K, 4K, 8K)

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `aspect_ratio` | Output aspect ratio. `auto` lets the model choose; at 2K and above with input images it uses the first image's ratio when that ratio is in this list, otherwise the output follows the input's shape. (default: auto) | COMBO | Yes | `"auto"`<br />`"1:1"`<br />`"2:3"`<br />`"3:2"`<br />`"3:4"`<br />`"4:3"`<br />`"4:5"`<br />`"5:4"`<br />`"9:16"`<br />`"16:9"`<br />`"21:9"`<br />`"1:4"`<br />`"4:1"`<br />`"1:8"`<br />`"8:1"` |

### Custom Resolution Inputs

| Parameter | Description | Data Type | Required | Range |
|-----------|-------------|-----------|----------|-------|
| `width` | Output width in pixels. (default: 1536) | INT | Yes | 512 to 5632 (step 32) |
| `height` | Output height in pixels. (default: 1024) | INT | Yes | 512 to 5632 (step 32) |

**Note:** With the `custom` resolution, width × height must not exceed 2048 × 2048 pixels, and the aspect ratio must not exceed 8:1. Sizes that break either limit raise an error.

**Note:** At most 14 reference images can be connected to the `images` input; exceeding this limit raises an error.

## Outputs

| Output Name | Description | Data Type |
|-------------|-------------|-----------|
| `images` | The generated or edited image or images. Same-size images come out as one batch; when the sizes differ, each image comes out separately and the next nodes run once per image. | IMAGE |
| `text` | Text returned by the model. Empty when no text is returned, such as when `response_modalities` is set to `IMAGE`. | STRING |

> This documentation was AI-generated. If you find any errors or have suggestions for improvement, please feel free to contribute! [Edit on GitHub](https://github.com/Comfy-Org/embedded-docs/blob/main/comfyui_embedded_docs/docs/GeminiNanoBanana3/en.md)

---
**Source fingerprint (SHA-256):** `3600c4450625dc3daae922ad6431267389772269441e08307e62b374fc4cfe0c`
