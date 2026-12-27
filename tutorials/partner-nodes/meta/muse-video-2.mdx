---
title: "Muse Video 2.0: 30-second AI video generation with audio in ComfyUI"
description: "Run Meta's Muse Video 2.0 in ComfyUI: text to video and image to video with generated audio from 4 to 30 seconds, plus video editing and video extension."
sidebarTitle: "Muse Video 2.0"
---

import ReqHint from "/snippets/tutorials/partner-nodes/req-hint.mdx";
import UpdateReminder from "/snippets/tutorials/update-reminder.mdx";

Meta Muse Video 2.0 is Meta's video model, available in ComfyUI through three Partner Nodes: `Meta Muse Video` for text to video and image to video, `Meta Muse Video Edit` for editing or restyling existing footage, and `Meta Muse Video Extend` for continuing a clip. Each node carries a `model` selector set to `muse-video-2.0`. The model generates video with audio, and the prompt also directs the sound.

## What Muse Video 2.0 is good at

- **Video with sound from one prompt**: describe the subject, the movement, the camera angle and the audio you want in a single prompt
- **4 to 30 seconds per run**: `duration` takes anything from 4 to 30 seconds, and the node defaults to 10
- **Text to video and image to video on the same node**: connect a reference image and it becomes the starting frame. One image sets the first frame, and further images act as references, up to 20 in total
- **Six aspect ratios**: 16:9, 9:16, 4:3, 3:4, 1:1 and 21:9
- **Editing existing footage**: name a clip as `@Video1` and describe the change, and the model keeps the motion, camera move and audio you ask it to preserve
- **Reference audio**: up to 5 reference audio clips in the generate and edit nodes, addressed in the prompt as `@Audio1`, `@Audio2` and so on

## Use it

The templates are cloud API templates: they need a Comfy account with credits, download no model files, and require ComfyUI 0.49.4 or newer. Video is billed per second of generated video, and the edit and extend nodes are billed per second of input video as well. See [Partner Nodes pricing](/tutorials/partner-nodes/pricing) for per-model rates and [Concurrency limits](/tutorials/partner-nodes/concurrency-limits) for how many requests you can have in flight.

<ReqHint/>
<UpdateReminder/>

## Workflows

### Muse Video 2.0: Text to Video

Generate a shot with sound from a text prompt. The example prompt asks for one continuous tracking shot of a red floatplane lifting off an alpine lake, with the engine hum and splashing water described in the prompt.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_meta_muse_video_2_t2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_meta_muse_video_2_t2v&utm_source=docs&utm_medium=referral&utm_campaign=meta-muse-video-2">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_meta_muse_video_2_t2v.json">
    Download JSON or search "Muse Video 2.0: Text to Video" in Template Library
  </Card>
</CardGroup>

No input files are needed. Write the prompt, set `duration` and `ratio`, then run the workflow.

### Muse Video 2.0: Image to Video

Animate a still image. The first image becomes the starting frame, and the prompt describes what moves while the model continues the shot, here a whale passing over the camera through a submerged city.

**Input materials**

<CardGroup cols={1}>
  <Card title="Input image: pelagic_avenue.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/pelagic_avenue.png">
    A humpback whale rising through a sunken city avenue of glowing skyscrapers, seen from below
  </Card>
</CardGroup>

Opening the template from Template Library loads the image for you; if you import the downloaded JSON, download `pelagic_avenue.png` and select it in the `LoadImage` node.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_meta_muse_video_2_i2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_meta_muse_video_2_i2v&utm_source=docs&utm_medium=referral&utm_campaign=meta-muse-video-2">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_meta_muse_video_2_i2v.json">
    Download JSON or search "Muse Video 2.0: Image to Video" in Template Library
  </Card>
</CardGroup>

Set `ratio` to match the image you start from. Extra images connected on the same node work as references asked for in the prompt, and the example prompt names its image as `@Image1`.

### Muse Video 2.0: Video Editing

Edit existing footage with an instruction while keeping the motion. The example replaces the ginger cat with a white tiger and asks for the paw placement, walking speed, framing, camera motion and audio to stay as they are.

**Input materials**

<CardGroup cols={1}>
  <Card title="Input video: muse_ginger_cat.mp4" icon="video" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/muse_ginger_cat.mp4">
    A ginger cat walking down a sunlit cobalt-blue alley
  </Card>
</CardGroup>

Opening the template from Template Library loads the clip for you; if you import the downloaded JSON, download `muse_ginger_cat.mp4` and select it in the `LoadVideo` node.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_meta_muse_video_2_edit.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_meta_muse_video_2_edit&utm_source=docs&utm_medium=referral&utm_campaign=meta-muse-video-2">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_meta_muse_video_2_edit.json">
    Download JSON or search "Muse Video 2.0: Video Editing" in Template Library
  </Card>
</CardGroup>

Up to 5 clips can be connected, named `@Video1`, `@Video2` and so on. Each input clip has to be 24 fps at 1280x720, 720x1280, 960x720, 720x960, 720x720 or 1680x720, at least 4 seconds long and at most 50 MB, with all inputs together within 30 seconds.

### Muse Video 2.0: Video Extend

Continue a clip from its last frame. The example extends a five-second peony time lapse so the flower opens fully and a honeybee lands on the stamens.

**Input materials**

<CardGroup cols={1}>
  <Card title="Input video: muse_peony_bud.mp4" icon="video" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/muse_peony_bud.mp4">
    A coral pink peony in bud against a dark green backdrop
  </Card>
</CardGroup>

Opening the template from Template Library loads the clip for you; if you import the downloaded JSON, download `muse_peony_bud.mp4` and select it in the `LoadVideo` node.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_meta_muse_video_2_extend.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_meta_muse_video_2_extend&utm_source=docs&utm_medium=referral&utm_campaign=meta-muse-video-2">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_meta_muse_video_2_extend.json">
    Download JSON or search "Muse Video 2.0: Video Extend" in Template Library
  </Card>
</CardGroup>

`duration` is the length of the added section, not the length of the finished clip, and the node returns only the continuation. Join it to the original clip if you want one continuous file. The input clip follows the same 24 fps, size, 4-second and 50 MB limits as the editing workflow.
