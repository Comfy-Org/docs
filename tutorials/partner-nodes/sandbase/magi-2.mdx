---
title: "MAGI-2 in ComfyUI: Text, Image, and Reference to Video"
description: "Run MAGI-2 Partner Nodes in ComfyUI for 1080p video up to 30 seconds with native audio, from text, frames, or up to 20 mixed references."
sidebarTitle: "MAGI-2"
---
import ReqHint from "/snippets/tutorials/partner-nodes/req-hint.mdx";
import UpdateReminder from "/snippets/tutorials/update-reminder.mdx";

MAGI-2 is Sand.ai's video model, available in ComfyUI as three Partner Nodes. Every run returns a 1080p clip of 4 to 30 seconds with native audio, so dialogue, foley, and score arrive with the picture.

## What MAGI-2 is good at

- **Instruction following**: crowded scenes, several subjects, and long shots keep the layout you describe
- **Native audio**: sound is generated in the same pass as the video, no separate audio step
- **First and last frame**: animate toward a chosen end frame, not only away from a start frame
- **Reference consistency**: hold a character, location, camera move, or voice across shots

<ReqHint/>
<UpdateReminder/>

## Text to video

Generate a clip from a prompt alone.

<img src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_magi2_t2v-1.webp" alt="MAGI-2 text to video workflow" />

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_magi2_t2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=magi-2">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_magi2_t2v.json">
    Download JSON or search "MAGI-2: Text to Video" in Template Library
  </Card>
</CardGroup>

1. Write the prompt. Describe the scene, the action, and the sound you want
2. Set `duration` (4 to 30 seconds) and `aspect_ratio` (16:9, 9:16, 1:1, 4:3, 3:4, or 21:9)
3. Leave `generate_audio` on to get sound with the video
4. Click **Run**

Output resolution is 1080p. Changing the seed re-runs the node, but results vary even with the same seed.

## Image to video

Animate a first frame, optionally toward a last frame.

<img src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_magi2_i2v-1.webp" alt="MAGI-2 image to video workflow" />

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_magi2_i2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=magi-2">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_magi2_i2v.json">
    Download JSON or search "MAGI-2: Image to Video" in Template Library
  </Card>
</CardGroup>

<Card title="Download Sample Input Image" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/forest_rhino_ukiyoe.png">
  Get the example first frame for this workflow.
</Card>

1. Load the first frame in the `first_frame` input. Connect `last_frame` only when you want a fixed end frame
2. Describe the motion in the prompt
3. Keep `aspect_ratio` on `auto` to match the first frame, or pick a ratio. MAGI-2 stretches frames to the ratio you choose
4. Click **Run**

## Reference to video

Guide the clip with reference media so characters, locations, camera moves, and voices stay consistent.

<img src="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/api_magi2_r2v-1.webp" alt="MAGI-2 reference to video workflow" />

<CardGroup cols={2}>
  <Card title="Run on Comfy Cloud" icon="cloud" href="https://cloud.comfy.org/?template=api_magi2_r2v&utm_source=comfy_docs&utm_medium=product&utm_campaign=magi-2">
    Open in Comfy Cloud
  </Card>
  <Card title="Download Workflow" icon="download" href="https://github.com/Comfy-Org/workflow_templates/blob/main/templates/api_magi2_r2v.json">
    Download JSON or search "MAGI-2: Reference to Video" in Template Library
  </Card>
</CardGroup>

<CardGroup cols={2}>
  <Card title="Download Sample Character Sheet" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/alien_scout_character_sheet.png">
    Character reference used by the example prompt.
  </Card>
  <Card title="Download Sample Location Plate" icon="image" href="https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/input/alien_canyon_fog_plate.png">
    Location reference used by the example prompt.
  </Card>
</CardGroup>

1. Connect reference images, videos, or audio clips. The node accepts 10 images, 5 videos, and 5 audio clips
2. Refer to them in the prompt as `@Image1`, `@Video1`, and `@Audio1`. Numbering restarts per type and follows input order
3. Set `duration` and `aspect_ratio`, then click **Run**

References have limits: videos must be at least 2 seconds, each type is trimmed to 30 seconds in total, and audio shorter than 2 seconds is padded with silence.
