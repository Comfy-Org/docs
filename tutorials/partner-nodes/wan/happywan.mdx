---
title: "HappyWan: 45-Second Video Generation With Native Audio"
description: "HappyWan in ComfyUI: text, image and reference to video, editing and extension, up to 45 seconds per render and up to 70 references, with native audio."
sidebarTitle: "HappyWan"
---
import ReqHint from "/snippets/tutorials/partner-nodes/req-hint.mdx";
import UpdateReminder from "/snippets/tutorials/update-reminder.mdx";


HappyWan is Alibaba's video model, the release that follows Wan 3.0. In ComfyUI it arrives as Partner Nodes, and one model does the work of five: text to video, image to video, reference to video, video editing and video extension. Audio is generated in the same pass as the picture, so a clip comes back with dialogue, effects and music already aligned to the timeline.

Two numbers decide most of what you can do with it. Length: a single request returns up to 45 seconds, which is enough room for a scene with a cut or two in it rather than one held beat. Inputs: up to 70 pieces of reference material can be attached at once, so a character sheet, a location, a storyboard and a voice guide can all steer the same render.

## What HappyWan is good at

- **45 seconds per render**: One continuous clip, so long takes no longer need stitching or a matching pass
- **Sound comes with the picture**: Dialogue, effects and music are generated together, and an audio reference can set the delivery. Switch `audio` off for a silent clip
- **70 reference slots**: 50 images, 10 videos and 10 audio clips in one request, addressed in the prompt as `@Image1`, `@Video1`, `@Audio1`
- **Several shots in one pass**: Describe the clip as timed segments and the cuts land inside the same generation, not between separate runs
- **Design holds across cuts**: A character, costume or product attached as a reference keeps its look from shot to shot
- **Look set by the references**: Live action, animation or a stylized treatment, whichever the attached material and the prompt ask for
- **First frame, last frame, or both**: Image to Video builds the motion between the frames you give it
- **480P to 1080P**: Seven aspect ratios, or `adaptive` to follow the reference or the first frame
- **Edit or continue an existing clip**: Rewrite a finished clip from text, or generate the part before or after it
- **Standard and Prime**: `happywan` for final renders, `happywan-prime` when you are still iterating

<ReqHint/>
<UpdateReminder/>

## HappyWan text to video workflow

Describe the shot in words and generate a clip with sound from nothing else. No input media is needed: the prompt alone drives the picture and the audio.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_happywan_t2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_happywan_t2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=happywan">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_happywan_t2v.json">
    Download JSON or search "HappyWan" in Template Library
  </Card>
</CardGroup>

#### Prompting tips

1. **Prompt order**: Scene, then action, then camera, then light, then sound. A consistent order keeps long prompts readable for the model
2. **Block long clips in time**: Past a few seconds, write the prompt as timed segments, for example `[0-3s]`, `[3-8s]`, `[8-12s]`, and give each segment its own shot, action and camera move. That is how several shots come out of one pass
3. **Direct the audio**: Room tone, effects and music (or explicitly no music) are written into the prompt, not added afterwards
4. **Duration**: 2 to 45 seconds, or `auto` to let the model choose a length that fits the prompt
5. **Ratio**: With no references the output is 16:9 under `adaptive`. Pick a fixed ratio for vertical or square formats
6. **Seeds**: Runs are not deterministic, so the same prompt and seed still produce a slightly different clip. The seed only decides whether the node re-runs
7. **Last frame**: The node also returns the final frame as an image. Feeding it into the next run is the cheapest way to keep a shot continuous

## HappyWan image to video workflow

Animate a still image, or generate the motion between a first and a last frame.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_happywan_i2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_happywan_i2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=happywan">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_happywan_i2v.json">
    Download JSON or search "HappyWan" in Template Library
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download this sample input image to try the workflow:

<CardGroup cols={1}>
  <Card title="First frame: spartan_oath_poster.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/spartan_oath_poster.png">
    First frame for the workflow, or use your own image.
  </Card>
</CardGroup>
</details>

#### Prompting tips

1. **At least one frame**: The node needs a first frame, a last frame, or both. With both, the model generates the motion between them
2. **Adaptive ratio**: Under `adaptive` the output keeps the shape of the first frame, or of the last frame when that is the only one. Other ratios crop the frame
3. **No reference images here**: Reference images, videos and audio belong to the Reference to Video node, and cannot be combined with a first or last frame in one request
4. **Prompt**: Describe what moves, how the camera behaves and what the scene sounds like, rather than restating the still
5. **Continue a shot**: Connect the `last_frame` output to the first frame of the next run, so the next clip starts where this one ended

## HappyWan reference to video workflow

Build the shot from reference material and give each reference a job in the prompt.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_happywan_r2v.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_happywan_r2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=happywan">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_happywan_r2v.json">
    Download JSON or search "HappyWan" in Template Library
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download these sample input images to try the workflow:

<CardGroup cols={2}>
  <Card title="Scene: scene_wide.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/scene_wide.png">
    Environment plate for the scene.
  </Card>
  <Card title="Creature sheet: monster_sheet.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/monster_sheet.png">
    Design reference for the creature.
  </Card>
  <Card title="Character sheet: astronaut_sheet.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/astronaut_sheet.png">
    Design reference for the astronaut.
  </Card>
  <Card title="Storyboard: alien_predator_storyboard.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/alien_predator_storyboard.png">
    Storyboard read as the shot list.
  </Card>
</CardGroup>
</details>

#### Prompting tips

1. **Name every reference**: Refer to the inputs as `@Image1`, `@Video1`, `@Audio1`, numbered per type in input order. The sample prompt assigns the scene, the creature sheet, the character sheet and the storyboard to `@Image1` to `@Image4`
2. **State the scale relationship**: Say how big each subject is and how far away, for example "small in the near foreground" against "small at that distance". Staging notes like that hold across hard cuts
3. **What can be a reference**: Character and creature sheets, untextured 3D models, multi-panel grids, environment plates, product shots, and audio for voice or music direction
4. **Limits**: Up to 50 images, 10 videos and 10 audio clips. Each image must be at least 240 by 240 pixels, with one image per input. Each video is 2 to 45 seconds, at most 4096 pixels on the long edge and 100 MB, at 24 to 60 fps, with all reference videos together at 45 seconds or less. Each audio clip is 2 to 45 seconds, 45 seconds or less in total
5. **Ratio**: Under `adaptive` the output shape follows the reference media, and falls back to 16:9 with no references
6. **Prompt or reference**: Provide a prompt or at least one reference, or the node returns an error. Prompts can run to 25000 characters

## HappyWan video edit workflow

Re-render an existing clip with a text instruction. The performance, motion, framing and timing of the source stay, and only what the prompt describes changes.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_happywan_video_edit.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_happywan_video_edit&utm_source=comfy_docs&utm_medium=product&utm_campaign=happywan">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_happywan_video_edit.json">
    Download JSON or search "HappyWan" in Template Library
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download this sample clip and product image to try the workflow:

<CardGroup cols={2}>
  <Card title="Source clip: hw_product_source.mp4" icon="video" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/hw_product_source.mp4">
    The clip to edit.
  </Card>
  <Card title="Product reference: product_mint_carton.png" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/product_mint_carton.png">
    The product to place in frame.
  </Card>
</CardGroup>
</details>

#### Prompting tips

1. **Tag the clip**: The clip you load is `@Video1`. Other connected media are `@Image1`, `@Video2` and `@Audio1`
2. **No duration or ratio control**: The output keeps the length and shape of the source clip, and a few frames can be lost. Slice long clips with the video nodes before editing them
3. **One change per pass**: The model can carry several changes in one request, but a single clean change per pass holds fidelity better. Open with the edit, then the lock list, for example "same camera, same motion, same framing, same light". Anything left unspecified tends to drift
4. **Keep the silhouette**: A replacement object close in shape to the original keeps hands and contact points lining up
5. **Cost of an edit**: Edits render roughly 1.5 to 2 times slower than a fresh generation of the same length, and audio is regenerated with the picture
6. **Source clip limits**: 2 to 45 seconds, at most 4096 pixels on the long edge and 100 MB, at 24 to 60 fps

## HappyWan video extension workflow

Generate what happens next. The last frame of the source becomes the first frame of the new part, and the camera keeps its momentum so the two read as one take.

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/thumbnail/api_happywan_video_extend.mp4"></video>

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_happywan_video_extend&utm_source=comfy_docs&utm_medium=product&utm_campaign=happywan">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_happywan_video_extend.json">
    Download JSON or search "HappyWan" in Template Library
  </Card>
</CardGroup>

<details className="prose" style={{marginBottom:"1rem"}}>
<summary>Input materials</summary>

Download this sample clip to try the workflow:

<CardGroup cols={1}>
  <Card title="Source clip: hw_fighter_source.mp4" icon="video" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/hw_fighter_source.mp4">
    The clip to continue.
  </Card>
</CardGroup>
</details>

#### Prompting tips

1. **Only the new part comes back**: The node returns the extension on its own, not source plus extension. Join the two with a video concatenate node if you want a single file
2. **Duration**: 2 to 45 seconds for the new part, or `auto`. The source clip and the new part together must stay at or under 90 seconds
3. **One move, one speed**: A single slow pull-out or crane-up reads far better than several camera moves in the same pass
4. **Say what must not happen**: No cut, no snap zoom, no new subject, no scene change. Extensions drift when the move is vague
5. **Extend backward**: Start the prompt with "Before this clip, ..." to generate the part that comes before the source
6. **Audio and limits**: Sound is generated per pass, so crossfade about 0.2 seconds where two parts are joined. The source clip is 2 to 45 seconds, at most 4096 pixels on the long edge and 100 MB, at 24 to 60 fps

## Get started

1. Update ComfyUI to version 0.47.4 or newer, or use the latest [Comfy Desktop](https://www.comfy.org/download)
2. Go to Template Library, search for `HappyWan`
3. Load one of the five workflows: text to video, image to video, reference to video, video edit or video extension
4. Sign in with your Comfy account and make sure you have enough [credits](/interface/credits)
5. Connect the input materials, write the prompt, and run

## FAQs

<AccordionGroup>
  <Accordion title="What is HappyWan?">
    HappyWan is Alibaba's all-in-one video generation model, the generation after Wan 3.0, available in ComfyUI through Partner Nodes. One model handles text to video, image to video from a first and/or last frame, reference to video, video editing and video extension, and generates clips with synchronized audio.
  </Accordion>
  <Accordion title="How long can a HappyWan clip be?">
    Up to 45 seconds in a single pass. The duration option accepts 2 to 45 seconds, or `auto` to let the model choose a length from the prompt. A video extension run adds up to 45 more seconds, with the source clip and the new part together at 90 seconds or less.
  </Accordion>
  <Accordion title="Does HappyWan generate audio?">
    Yes. Dialogue, sound effects and music are generated together with the picture, and audio can also be fed in as a reference. Turn the `audio` option off for silent video.
  </Accordion>
  <Accordion title="What is the difference between happywan and happywan-prime?">
    Both are selected on the `model` option of every HappyWan node. `happywan-prime` is the faster version with the same capabilities, and it is billed at a higher per-second rate. Use it for drafts and iteration, and the standard `happywan` for final renders.
  </Accordion>
  <Accordion title="Can HappyWan edit or extend an existing video?">
    Yes. Video Edit re-renders a clip from a text instruction and keeps its length and framing. Video Extension generates the part before or after a clip and returns only the new part, which you join to the source yourself.
  </Accordion>
  <Accordion title="How many references does HappyWan accept?">
    Up to 70 in one request: 50 images, 10 videos and 10 audio clips. Reference videos are 2 to 45 seconds each with a 45 second combined limit, and so are reference audio clips.
  </Accordion>
  <Accordion title="Can HappyWan keep a character consistent across shots?">
    Yes. Put the character, costume or product on a reference input and name it in the prompt, and the design is held across the shots inside one generation. That is what the reference to video workflow is for: separate references for the character, the environment and the storyboard, each with its own job.
  </Accordion>
  <Accordion title="Does HappyWan render on-screen text and speech in other languages?">
    Yes. Dialogue, music and on-screen text are generated in dozens of languages and dialects. Put the exact wording you want on screen in the prompt, in the language it should appear in.
  </Accordion>
  <Accordion title="How is HappyWan billed?">
    Per second of generated video, at a rate set by the output resolution, with a higher rate for `happywan-prime`. Video Edit and Video Extension also process a source clip, so their rate falls between the input and output price. See [Partner Node pricing](/tutorials/partner-nodes/pricing).
  </Accordion>
</AccordionGroup>
