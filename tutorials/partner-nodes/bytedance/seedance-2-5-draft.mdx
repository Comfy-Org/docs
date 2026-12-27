---
title: "Seedance 2.5 Draft Mode: 480p Preview, Then 1080p or 4K"
description: "Iterate cheaply with Seedance 2.5 Draft mode in ComfyUI: render a 480p preview, then render the 1080p or 4K final from its draft_task_id."
sidebarTitle: "Seedance 2.5 Draft"
---
import ReqHint from "/snippets/tutorials/partner-nodes/req-hint.mdx";
import UpdateReminder from "/snippets/tutorials/update-reminder.mdx";


Seedance 2.5 Draft mode renders a fast, low-cost 480p preview before you commit to a full 1080p or 4K render, so you can iterate on a prompt, a first frame, or a set of reference images without paying for full-resolution generations.

Draft mode is available on three Seedance 2.5 workflows. Select **Seedance 2.5 Draft** as the model on the Text to Video, First-Last-Frame to Video, or Reference to Video node:

- **Text to video (T2V)**: iterate on the prompt and the duration
- **Image to video (I2V)**: iterate on the first frame
- **Reference to video (R2V)**: iterate on the reference images and the storyboard

Resolution is locked to 480p in draft mode, and each run returns both the preview and a `draft_task_id` that the final render uses. The final render node offers 1080p and 4K.

<ReqHint/>
<UpdateReminder/>

<video controls className="w-full aspect-video" src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/output/api_seedance2_5_draft_t2v.mp4"></video>

## How the two stages work

Every draft workflow runs in two stages:

1. **Create the draft**: run the Seedance 2.5 node with the **Seedance 2.5 Draft** model to get the 480p preview and its `draft_task_id`, which the **Save Text** node writes to a `.txt` file in the output folder. Rerun with a different prompt or input until the draft looks right.
2. **Render the final**: copy the `draft_task_id` from that `.txt` file into the `draft_task_id` field on the **ByteDance Seedance 2.5 Draft to Final Video** node, set `resolution` to 1080p or 4K, and run it. The node renders the final and reuses what the draft was created with, including the prompt, the input, the duration, the aspect ratio, and the audio setting, so there is nothing to re-enter.

Each template puts the two stages in separate node groups, named **Stage 1: Create and preview the draft video** and **Stage 2: Render the final video from the draft task ID**. Leave Stage 1 bypassed once you are happy with the draft, because a second run of the draft node creates a new draft instead of reusing the one you reviewed.

## Workflow templates

<CardGroup cols={2}>
  <Card title="Run Draft Text-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_5_draft_t2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-5">
    Try the Draft Text-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Draft Text-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_5_draft_t2v.json">
    Download the workflow JSON.
  </Card>
  <Card title="Run Draft Image-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_5_draft_i2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-5">
    Try the Draft Image-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Draft Image-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_5_draft_i2v.json">
    Download the workflow JSON.
  </Card>
  <Card title="Run Draft Reference-to-Video on Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_seedance2_5_draft_r2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=seedance-2-5">
    Try the Draft Reference-to-Video workflow instantly on Comfy Cloud.
  </Card>
  <Card title="Download Draft Reference-to-Video workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_seedance2_5_draft_r2v.json">
    Download the workflow JSON.
  </Card>
</CardGroup>

## Input materials

The draft image-to-video and reference-to-video templates use these sample inputs:

<CardGroup cols={3}>
  <Card title="First frame" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/friends_enjoying_boba.png">
    Download sample first frame
  </Card>
  <Card title="Reference image" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/yellow_mech_character_sheet.png">
    Download sample reference image
  </Card>
  <Card title="Storyboard" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/mech_comic_storyboard.png">
    Download sample storyboard
  </Card>
</CardGroup>

## Tips

- **Run only the stage you need**: select the Stage 1 nodes and press `Ctrl+B` (`Cmd+B` on macOS) to bypass them, then select the Stage 2 nodes and press `Ctrl+B` again to enable them, so only the final render runs
- **Keep the draft task ID**: the **Save Text** node writes it to a `.txt` file in the output folder, and Stage 2 reads it from there
- **Drafts stay renderable for 7 days** after they are created, so render the final within that window

See [Seedance 2.5](/tutorials/partner-nodes/bytedance/seedance-2-5) for the model overview, the standard workflows, and video editing.
