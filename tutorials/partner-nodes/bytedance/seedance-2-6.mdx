---
title: "Seedance 2.6 - AI video generation with native 4K"
description: "Generate 30-second clips with synchronized audio, native 4K output, multimodal references, and video editing using Seedance 2.6 in ComfyUI"
sidebarTitle: "Seedance 2.6"
---
import ReqHint from "/snippets/tutorials/partner-nodes/req-hint.mdx";
import UpdateReminder from "/snippets/tutorials/update-reminder.mdx";


Seedance 2.6 is ByteDance's video creation model, announced on December 16, 2026. Compared with Seedance 2.5, it renders fast-paced action more convincingly, produces more polished visuals, and follows prompts more precisely. It generates clips of up to 30 seconds in a single pass, with synchronized audio, at 720p, 1080p, or native 4K.

## What Seedance 2.6 is good at

- **High-motion performance**: Renders fast-paced action more convincingly than Seedance 2.5
- **Visual quality**: Produces more polished visuals
- **Prompt adherence**: Follows prompts more precisely, including the order and timing of actions
- **Native 4K**: Outputs 720p, 1080p, or native 4K video at 24 fps
- **Audio-video sync**: Generates picture and sound together, with audio on by default
- **Multimodal referencing**: Accepts up to 30 reference images, 10 video clips, and 10 audio clips in one request
- **Editing and extension**: Edits an existing clip, or extends it forward or backward, from a prompt
- **Flash tier**: A faster, lower-cost Seedance 2.6 option that renders 480p, 720p and 1080p clips up to 30 seconds
- **Duration**: 4 to 30 second clips in a single generation

<ReqHint/>
<UpdateReminder/>

## Available workflows

### Text to video (T2V)

Generate a clip from a prompt alone, at 720p, 1080p, or 4K, with synchronized sound and music.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_t2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Text-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_t2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Text-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Text-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_t2v.json">
    Download the JSON, or search "Seedance 2.6: Text to Video" in Template Library.
  </Card>
</CardGroup>

1. Write the shot into **prompt**. Spoken lines go in double quotes to steer the generated dialogue
2. Set `resolution` to `720p`, `1080p`, or `4k`, then pick `ratio` (`16:9` by default, `adaptive` available) and `duration` from 4 to 30 seconds
3. Keep `generate_audio` enabled to render sound with the picture, then click **Queue**

### Image to video (I2V)

Animate one image into a moving shot. The workflow uses **ByteDance Seedance 2.6 First-Last-Frame to Video** with the image as the opening frame. The node also takes an optional last frame to lock both ends of the shot, and the output keeps the aspect ratio of the first frame.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_i2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Image-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_i2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Image-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Image-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_i2v.json">
    Download the JSON, or search "Seedance 2.6: Image to Video" in Template Library.
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download this sample input image to try the workflow:

<CardGroup cols={1}>
  <Card title="Input image" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/fish_head_skateboarder.png">
    Download sample input image
  </Card>
</CardGroup>
</details>

1. Load the image into `first_frame`. Connect a second image to `last_frame` when the shot has to end on a specific frame
2. Describe the motion, camera, and sound in **prompt**. The node has no `ratio` widget: it sends `adaptive`, so the output follows the first frame's own aspect ratio
3. Pick `resolution` and `duration`, then click **Queue**

### Reference to video (R2V)

Guide a new clip with reference media. Images carry subjects, props, and settings, a clip lends its motion or camera, and audio sets the voice or the score. The output includes synchronized sound and lip-synced dialogue.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_r2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Reference-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_r2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Reference-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Reference-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_r2v.json">
    Download the JSON, or search "Seedance 2.6: Reference to Video" in Template Library.
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download these four sample reference images to try the workflow:

<CardGroup cols={2}>
  <Card title="Pilot" icon="user" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/masked_pilot.png">
    Character reference
  </Card>
  <Card title="Interceptor" icon="plane" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/twin_engine_interceptor.png">
    Vehicle reference
  </Card>
  <Card title="Ring" icon="circle" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/ring_spaceship.png">
    Prop reference
  </Card>
  <Card title="Canyon" icon="mountain" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/volcanic_canyon.png">
    Setting reference
  </Card>
</CardGroup>
</details>

1. Connect reference media to the **reference_images**, **reference_videos**, and **reference_audios** groups. A request takes up to 30 images, 10 videos, and 10 audio clips. Each reference video is 2 to 30 seconds long, and the reference videos total, like the reference audio total, stays within 30 seconds
2. Address each reference in the prompt by name: `@image1` is the first image slot, `@image2` the second, `@video1` the first clip, and `@audio1` the first audio
3. Keep `task_type` on `reference` to generate a new clip. Leave `auto_downscale` enabled so a reference clip that exceeds the pixel budget of the selected resolution is resized instead of rejected
4. Pick `resolution`, `ratio`, and `duration`, then click **Queue**

### Video editing

Edit an existing clip by describing the change in natural language. Replace a subject, add or remove objects, or change part of the frame. The workflow uses **ByteDance Seedance 2.6 Reference to Video** with `task_type` set to `edit`.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_video_editing.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Video Editing on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_video_editing&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Video Editing workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Video Editing workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_video_editing.json">
    Download the JSON, or search "Seedance 2.6: Video Editing" in Template Library.
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download this sample clip and a replacement character to try the workflow:

<CardGroup cols={2}>
  <Card title="Input video" icon="video" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/capybara_pizza_delivery.mp4">
    Download sample input video
  </Card>
  <Card title="Replacement character" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/sloth_courier.png">
    Download sample character image
  </Card>
</CardGroup>
</details>

1. Connect the clip to edit into **reference_videos**, and any images, clips, or audio it should draw from into the reference groups. Name them in the prompt, for example `@video1` for the source clip and `@image1` for the replacement character
2. Keep `task_type` on `edit`. The edited clip must be 4 to 30 seconds long, and the output keeps its length and aspect ratio, so `duration` and `ratio` are ignored
3. Pick `resolution` (720p, 1080p, or 4k), then click **Queue**

Every `task_type` value except `auto` is validated when the task is submitted, so a mismatched setting fails before generation starts. With `auto`, the model reads the task from the prompt and inputs, and a setting that conflicts with that reading fails only after generation has started.

### Video extend

Continue a shot from its closing frames into a new clip. Seedance 2.6 keeps the characters, framing, and look of the source and generates only the segment you ask for, so one take can grow in as many rounds as the story needs.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_video_extend.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Video Extend on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_video_extend&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Video Extend workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Video Extend workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_video_extend.json">
    Download the JSON, or search "Seedance 2.6: Video Extend" in Template Library.
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download this sample input video to try the workflow:

<CardGroup cols={1}>
  <Card title="Input video" icon="video" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/kangaroo_handbag.mp4">
    Download sample input video
  </Card>
</CardGroup>
</details>

1. Connect the clip to `video_1` and keep `task_type` on `extend`. The source clip must be 1.9 to 30 seconds long, and its last 5 seconds give the model the context it continues from
2. Open the prompt with the direction, for example "extend forward from the last frame of @video1", then describe only the new segment
3. Set `duration` to the length of the new segment, from 4 to 30 seconds, and pick `resolution` (720p, 1080p, or 4k). The aspect ratio follows the source clip, so the `ratio` widget does not change an extension
4. Click **Queue**. One output saves the extension on its own, the other saves the full clip with the extension appended

For a backward extension, feed the start of the source, ask to extend backward, and put the new segment first in both the picture and the audio.

### Flash: faster 480p, 720p and 1080p {#flash}

Seedance 2.6 Flash is the faster, lower-cost tier of the same model. It renders 480p, 720p and 1080p clips up to 30 seconds, and accepts up to 10 reference images, 5 reference videos, and 5 reference audio clips. Set **model** to `Seedance 2.6 Flash` in any Seedance 2.6 node, or start from one of the four Flash templates. Reference media uses the same `@image1`, `@video1`, and `@audio1` numbering as the workflows above.

#### Flash text to video

Turn a written shot into a 480p, 720p or 1080p clip with synchronized sound. It takes no input media, so pacing and staging are decided entirely in the prompt.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_flash_t2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Flash Text-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_flash_t2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Flash Text-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Flash Text-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_flash_t2v.json">
    Download the JSON, or search "Seedance 2.6 Flash: Text to Video" in Template Library.
  </Card>
</CardGroup>

#### Flash image to video

Animate a still into a moving shot, with an optional second image to lock the ending. The first frame sets the aspect ratio, and the node has no `ratio` widget.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_flash_i2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Flash Image-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_flash_i2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Flash Image-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Flash Image-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_flash_i2v.json">
    Download the JSON, or search "Seedance 2.6 Flash: Image to Video" in Template Library.
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download these sample input images to try the workflow:

<CardGroup cols={2}>
  <Card title="First frame" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/porch_morning.png">
    Download sample first frame
  </Card>
  <Card title="Last frame" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/porch_sneeze.png">
    Download sample last frame, optional
  </Card>
</CardGroup>
</details>

#### Flash reference to video

Keep a character, a setting, and a set of props consistent across shots. Each image holds one role, and a storyboard image describes the order of the action.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_flash_r2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Flash Reference-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_flash_r2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Flash Reference-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Flash Reference-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_flash_r2v.json">
    Download the JSON, or search "Seedance 2.6 Flash: Reference to Video" in Template Library.
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download these five sample reference images to try the workflow:

<CardGroup cols={2}>
  <Card title="Character" icon="user" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/mouse_gym_turnaround.png">
    `@image1`, one character from three angles
  </Card>
  <Card title="Setting: bedroom" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/mouse_gym_den.png">
    `@image2`, the interior of the den
  </Card>
  <Card title="Setting: kitchen" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/mouse_gym_kitchen_floor.png">
    `@image3`, the kitchen floor
  </Card>
  <Card title="Prop" icon="circle" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/mouse_gym_prop.png">
    `@image4`, the prop the shot is built around
  </Card>
  <Card title="Storyboard" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/mouse_gym_beats.png">
    `@image5`, action order only
  </Card>
</CardGroup>
</details>

Image numbers follow the order of the connected inputs, so keep each reference on its own slot when swapping files. In the template, the references are already assigned to the roles above.

#### Flash video editing

Change the wardrobe or the setting of an existing clip while the source keeps its own timing and framing. The source video is `@video1`, and each image is a separate reference.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_6_flash_video_editing.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run Flash Video Editing on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_6_flash_video_editing&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-6">
    Try the Flash Video Editing workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Flash Video Editing workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_6_flash_video_editing.json">
    Download the JSON, or search "Seedance 2.6 Flash: Video Editing" in Template Library.
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download this sample clip and the two reference images to try the workflow:

<CardGroup cols={1}>
  <Card title="Input video" icon="video" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/gallery_leap.mp4">
    `@video1`, the clip being edited
  </Card>
</CardGroup>

<CardGroup cols={2}>
  <Card title="Background" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/mirror_salt_lake.png">
    `@image1`, the replacement setting
  </Card>
  <Card title="Outfit" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/vermilion_silk.png">
    `@image2`, the replacement wardrobe
  </Card>
</CardGroup>
</details>

Keep `task_type` on `edit`: the output keeps the length and aspect ratio of the source clip, so check the result length before syncing audio to it.

## Get started

1. Update ComfyUI to the latest version (0.49.4 or later)
2. Go to Template Library, search for `Seedance 2.6`
