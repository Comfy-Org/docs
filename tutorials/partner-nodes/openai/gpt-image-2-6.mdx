---
title: "OpenAI GPT Image 2.6: Flare and Sunburst Workflows"
description: "Generate and edit images in ComfyUI with the OpenAI GPT Image 2.6 Flare and Sunburst nodes: fast drafts, detail-first renders, GIF and SVG templates."
sidebarTitle: "GPT Image 2.6"
icon: "image"
---

import ReqHint from "/snippets/tutorials/partner-nodes/req-hint.mdx";
import UpdateReminder from "/snippets/tutorials/update-reminder.mdx";

GPT Image 2.6 is OpenAI's image model family, available in ComfyUI on the **OpenAI GPT Image 2.6** partner node. It comes in two variants:

- **Flare** (`gpt-image-2.6-flare`): returns a draft in seconds and holds the layout together on dense posters and product shots. Use it for concept passes, mood boards and typography-heavy drafts
- **Sunburst** (`gpt-image-2.6-sunburst`): spends its render budget on fine texture, small type and materials, and keeps subjects and lighting consistent across passes. Use it for finished visuals and dense layouts where detail has to hold up

Both variants do text to image and image edit, with up to 16 reference images, an optional annotation layer for local edits, quality levels from `low` to `max`, and a `complexity` control that sets how much the model plans the image before rendering. The node returns one image per run. The **OpenAI GPT Image** node runs the same 2.6 and 2.5 variants with `n` up to 8 and mask inpainting, and is where GPT Image 2 is selected.

<ReqHint/>
<UpdateReminder/>

## Getting started

1. Update ComfyUI to a nightly build after 0.44.2. The annotation layer and the GIF and SVG nodes are not in 0.44.2 or earlier builds; on Desktop, set the update channel to **Latest on GitHub**
2. In the Node Library, search for **OpenAI GPT Image 2.6** and add the node
3. Set `model` to `gpt-image-2.6-flare` or `gpt-image-2.6-sunburst`
4. Connect the node's image output to a Save Image node, or open one of the six templates below

## Node settings

- **model**: `gpt-image-2.6-flare` for fast iteration, `gpt-image-2.6-sunburst` for detail-first renders
- **prompt**: what to generate, or the edit instruction when reference images are connected
- **size**: `auto`, a preset such as `1024x1024` or `3840x2160`, or `Custom`
- **custom_width / custom_height**: used only when `size` is `Custom`, from 480 to 3840 in steps of 16
- **background**: `auto`, `opaque`, or `transparent`
- **quality**: `low`, `medium`, `high`, `xhigh`, or `max`. Affects cost and generation time
- **complexity**: `low`, `medium`, or `high` (default). How much the model plans the image before rendering
- **images**: optional reference images for editing, up to 16
- **markup / markup_alpha**: optional annotation layer for local edits. Connect a picture drawn over the first reference image to `markup`, and a mask to `markup_alpha` where white marks the annotation pixels, not the whole area to edit. Connect both or neither, and both must match the reference image's size. The Painter node's mask output fits `markup_alpha` directly; a Load Image mask needs Invert Mask first
- **seed**: kept for API compatibility, the backend does not use it yet

Flare is the cheaper way to find a prompt that works. Run it at `low` or `medium` quality until the composition holds, then re-run the winning prompt on Sunburst for the final image.

## GPT Image 2.6 Flare: Text to Image

Generate a poster from a text prompt. The template asks for rendered text and a dense layout, which is where Flare's speed matters: you can iterate on the wording without paying for final quality each time.

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_openai_gpt_image_26_flare_t2i&utm_source=comfy_docs&utm_medium=product&utm_campaign=gpt-image-2-6">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_openai_gpt_image_26_flare_t2i.json">
    Download JSON or search "GPT Image 2.6 Flare" in Template Library
  </Card>
</CardGroup>

![GPT Image 2.6 Flare Text to Image workflow preview](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_openai_gpt_image_26_flare_t2i-1.webp)

## GPT Image 2.6 Flare: Image Edit

Change one detail of a photo and leave the rest alone: keep the face, pose, framing and lighting, then change the outfit, the hair or a single object.

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_openai_gpt_image_26_flare_image_edit&utm_source=comfy_docs&utm_medium=product&utm_campaign=gpt-image-2-6">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_openai_gpt_image_26_flare_image_edit.json">
    Download JSON or search "GPT Image 2.6 Flare" in Template Library
  </Card>
</CardGroup>

![GPT Image 2.6 Flare Image Edit workflow preview](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_openai_gpt_image_26_flare_image_edit-1.webp)

Upload this file to the `Load Image` node:

<CardGroup cols={1}>
  <Card title="Input image: young_man_windblown.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/young_man_windblown.png">
    The example input image, or use your own
  </Card>
</CardGroup>

## GPT Image 2.6 Sunburst: Text to Image

Generate a finished poster with rendered type and fine texture. The template prompt describes one layer at a time: scene, subject, typography, small graphic elements, then the palette and render style.

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_openai_gpt_image_26_sunburst_t2i&utm_source=comfy_docs&utm_medium=product&utm_campaign=gpt-image-2-6">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_openai_gpt_image_26_sunburst_t2i.json">
    Download JSON or search "GPT Image 2.6 Sunburst" in Template Library
  </Card>
</CardGroup>

![GPT Image 2.6 Sunburst Text to Image workflow preview](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_openai_gpt_image_26_sunburst_t2i-1.webp)

## GPT Image 2.6 Sunburst: Image Edit

Edit a photo while the camera angle, framing, subject position and light stay identical. Sunburst renders fine texture and small type, so posters and dense scenes hold up on the second or third pass.

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_openai_gpt_image_26_sunburst_image_edit&utm_source=comfy_docs&utm_medium=product&utm_campaign=gpt-image-2-6">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_openai_gpt_image_26_sunburst_image_edit.json">
    Download JSON or search "GPT Image 2.6 Sunburst" in Template Library
  </Card>
</CardGroup>

![GPT Image 2.6 Sunburst Image Edit workflow preview](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_openai_gpt_image_26_sunburst_image_edit-1.webp)

Upload this file to the `Load Image` node:

<CardGroup cols={1}>
  <Card title="Input image: api_openai_gpt_image_26_sunburst_image_edit_input.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/api_openai_gpt_image_26_sunburst_image_edit_input.png">
    The example input image, or use your own
  </Card>
</CardGroup>

## GPT Image 2.6 GIF: Animated output

The **OpenAI GPT Image 2.6 GIF** node generates an animated GIF from a prompt and returns its frames and frame rate. Connect `frames` and `fps` to **Save Animated WEBP**, **Save Animated PNG**, or **Save WEBM** to write the file.

- **model**: `gpt-image-2.6-flare` or `gpt-image-2.6-sunburst`
- **size**: 12 frame sizes from `384x384` to `1280x720` or `720x1280`, `512x512` by default. Larger frames only fit fewer frames
- **frame_count**: 2 to 16 frames, 9 by default. Frames are billed in steps: 2-8, 9, 10-12, 13-16
- **frame_duration_ms**: how long each frame stays on screen, 20 to 2000 ms, 200 by default. `fps` comes from it, so 200 ms gives 5 fps
- **background**: `opaque` or `transparent`. Transparency is kept by Save Animated WEBP, Save Animated PNG and Save WEBM with vp9
- **quality** and **complexity**: quality of each frame, and how much the model plans the animation
- **seed**: controls whether the node re-runs; results are non-deterministic regardless of seed

![GPT Image 2.6 Flare animated GIF workflow preview](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_openai_gpt_image_26_flare_gif-1.webp)

<CardGroup cols={1}>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_openai_gpt_image_26_flare_gif.json">
    Download JSON or search "GPT Image 2.6 Flare: Animated GIF Loop" in Template Library
  </Card>
</CardGroup>

The template prompts for a flat sticker loop and saves the result as an animated WebP, since core ComfyUI has no GIF encoder. Ask for the motion in the prompt: a 9 frame loop at 200 ms runs at 5 fps.

## GPT Image 2.6 SVG: Vector output

The **OpenAI GPT Image 2.6 SVG** node generates an editable SVG from a prompt. The result is vector markup, so shapes and text stay editable in a vector editor. Connect its `svg` output to **Save SVG** to write the `.svg` file.

- **model**: `gpt-image-2.6-flare` or `gpt-image-2.6-sunburst`
- **size**: `1024x1024`, `1024x1536`, or `1536x1024`
- **background**: `auto`, `opaque`, or `transparent`
- **quality** and **complexity**: quality of the reference image the SVG is drawn from, and how much the model plans it
- **seed**: controls whether the node re-runs; results are non-deterministic regardless of seed

![GPT Image 2.6 Sunburst vector SVG workflow preview](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_openai_gpt_image_26_sunburst_svg-1.webp)

<CardGroup cols={1}>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_openai_gpt_image_26_sunburst_svg.json">
    Download JSON or search "GPT Image 2.6 Sunburst: Vector SVG" in Template Library
  </Card>
</CardGroup>

The template asks for an explicit hex palette and one bold stroke weight, which is what keeps shapes closed. Lettered artwork is still unreliable, so it asks for no text. The canvas cannot open an `.svg` file; reopen the graph from the template JSON or the queue.
