---
title: "MiniMax H3 Prompt Guide in ComfyUI: Shots, Dialogue, Styles"
description: "Write MiniMax H3 video prompts in ComfyUI: official guides, shot and cut rules, dialogue tags, canvas size and style embeddings."
sidebarTitle: "Prompt guide"
---

H3 expects shots, camera, dialogue, and SFX in one multimodal prompt. This page collects official guides, cross-workflow tips, shot/dialogue rules, and style embeddings.

## Official guides

- [Base modes](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md) (T2VA, I2VA, FL2VA, L2VA): timed shots, camera, audio
- [Full-reference mode](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md) (R2V): rewrite structure, reference labels, retention markers

Installable [H3 skills](https://github.com/MiniMax-AI/MiniMax-H3/tree/main/skills) package these for agents.

Applied per template: [T2V/I2V](/tutorials/video/minimax/minimax-h3-native), [R2V](/tutorials/video/minimax/minimax-h3-native#minimax-h3-reference-to-video-r2v), [Multiframe](/tutorials/video/minimax/minimax-h3-multiframe#prompt-writing-guide), [Fun ControlNet](/tutorials/video/minimax/minimax-h3-fun-controlnet#prompting-tips).

## General tips

I2VA opens with a fixed image-alignment line, blank line, then body fields. FL2VA/L2VA use their own alignment line; T2VA starts at the fields directly:

```text
integrated_multimodal_description: [Shot 1] ...
overall_soundscape: ...
non_diegetic_music: ...
```

Write prompts in **English**. Dialogue/lyrics in `<d>` tags; on-screen text verbatim in its original language.

1. **Scene first**: Overall scene, then timed shots inside `[Shot 1]` of `integrated_multimodal_description`
2. **One block**: Shots, camera, and audio together
3. **Resolution**: Native **1344×768** at 16:9; multiples of **32**. The templates open below that, see Canvas size
4. **Length**: `length` is frames at 24fps (default **124** ≈ 5s), snapped to **17k+5**
5. **On-screen text**: English double quotes per string, verbatim (e.g. `A red neon sign reading "营业中"`). Spoken lines use `<d>`, not quotes
6. **R2V audio markers**: In retention analysis, mark each audio ref as `fully_copy`, `partially_copy`, `reference`, or `weak_reference` to match how the clip is used (see official ref guide table)
7. **Audio fields**: `overall_soundscape` = ambient/SFX/non-verbal (1–4 sentences; `N/A` only if truly silent). Dialogue and diegetic music stay in shots. `non_diegetic_music` = score only (1–3 sentences; `N/A` if none). If unwanted speech appears, fill both fields explicitly
8. **No negatives**: `BasicGuider` runs at `cfg` 1 with no negative branch. Ban lists add unwanted concepts. State what should appear (or use R2V retention fields: `fully_preserved`, `partially_preserved`, etc.)
9. **Reference sheets (R2V)**: One image can hold multiple panels. Give the sheet its own `<Picture N>` (not only inside `<Subject N>`), describe panels, and point shots at a panel (e.g. full front view of `<Picture 2>`). Label panels clearly

Workflow-specific tags and controls live on each workflow page.

## Canvas size

Set the canvas before you tune the prompt. Change `megapixels` on the `Resolution Selector` node; every template opens below the native canvas:

| Template | Aspect | Size at 0.4 MP |
| --- | --- | --- |
| T2V | 16:9 | 864×480 |
| I2V | 1:1 | 640×640 |
| R2V | 16:9 | 864×480 |

For 16:9 the native canvas is **1344×768**, which the template's Size Settings Reference note lists at **0.98** MP. The selector does not clamp above it, so a larger canvas costs render time without adding detail.

Canvas size changes the video latent, the audio latent follows clip length only, and both are generated in the same pass. The audio therefore sits beside a differently shaped video latent at every size, so the same prompt and seed give different dialogue and follow the prompt to a different degree. In R2V, a larger canvas also shrinks the reference images less, so identity holds better.

To keep a take that already works, upscale the finished clip instead of re-rendering it on a new canvas. See [Video upscale](/tutorials/utility/video-upscale).

## Shots and cuts

Number shots `[Shot 1]`, `[Shot 2]`, … `[Shot 1]` starts at 0.00s and takes no timestamp. Each later shot opens with a cut time:

```text
[Shot 2] At 00:03.500, the camera cuts to...
```

- Cut times increase and stay within clip duration (`length` at 24fps)
- Use a single timestamp (`At 00:05.000`), not a range like `[5s-8s]`
- Phrase cuts as actions: `the camera cuts to`, `the shot transitions to`, etc. Dissolves/fades/wipes when needed

A cut introduces new information about the subject, space, state, viewpoint, or time. State can also change inside one continuous shot. When only the distance or a slight angle changes, keep one shot and move the camera.

### Camera motion

Write the move as an action inside the shot: motion type, then amplitude and speed.

```text
[Shot 1] ... The camera pushes in with small amplitude at slow speed toward the letter in her hands.
[Shot 2] At 00:03.500, the camera pans right with large amplitude at fast speed, revealing the open doorway.
```

| Dimension | Values |
| --- | --- |
| Motion type | `Zoom In` / `Zoom Out`, `Push In` / `Pull Out`, `Pan Left` / `Pan Right`, `Truck Left` / `Truck Right`, `Tilt Up` / `Tilt Down`, `Pedestal Up` / `Pedestal Down`, `Arc Shot`, `Tracking Shot`, `Static Shot`, `Shake Slightly` / `Shake Strongly`, `POV`, `Roll Clockwise` / `Roll Counterclockwise` |
| Amplitude | `with small amplitude`, `with large amplitude` |
| Speed | `at slow speed`, `at fast speed` |

`Zoom In` / `Zoom Out` change the focal length while the camera body stays still; `Push In` / `Pull Out` move the camera itself.

Small and large are the only amplitude values, slow and fast the only speeds. Omit both when the medium range and normal pacing are what you want.

Write the move into the action. Do not stack the words as labels at the end of the sentence.

## Camera motion

A camera move has a motion type, an amplitude, and a speed. Name the motion type. Medium amplitude and normal speed are assumed, so add `with small amplitude` / `with large amplitude`, `at slow speed` / `at fast speed` only when they change the move.

| Motion type | How the camera moves |
|---|---|
| `Zoom In` / `Zoom Out` | Focal length changes, camera remains stationary |
| `Push In` / `Pull Out` | Camera moves toward or away from the subject |
| `Pan Left` / `Pan Right` | Lens pivots horizontally, camera remains stationary |
| `Truck Left` / `Truck Right` | Camera slides sideways |
| `Tilt Up` / `Tilt Down` | Lens pivots vertically, camera remains stationary |
| `Pedestal Up` / `Pedestal Down` | Camera rises or drops |
| `Arc Shot` | Camera circles the subject |
| `Tracking Shot` | Camera follows a moving subject |
| `Static Shot` | Camera position and lens remain still |
| `POV` | The subject's point of view |
| `Roll Clockwise` / `Roll Counterclockwise` | Camera rolls around the lens axis |
| `Shake Slightly` / `Shake Strongly` | Camera shake |

Write the move as an action inside the shot paragraph, not as labels stacked at the end of a sentence:

```text
The camera pushes in with small amplitude at slow speed toward the folded letter in her hands.
The camera pans right with large amplitude at fast speed, revealing the open doorway.
The camera holds a static shot as the runner exits the frame.
```

The vocabulary has no angle or distance values. Express how much the frame changes with the amplitude, and describe the framing (medium shot, wide shot) in the shot's own text.

## Dialogue and speakers

- **Speaker IDs**: `(S1)`, `(S2)`, … for every voice (including off-screen/singing). IDs index speakers, not character numbers, and a speaker keeps the same ID across shots. Speaking or singing together: `(S1,S2)`. Characters who never vocalize get no ID
- **`<d>` content**: ID, action, and delivery outside tags; inside tags, language tag + spoken words verbatim, in the shot paragraph where spoken
- **Voice identity**: On first appearance, give enough outside the tag to fix the voice: character type, age, gender, on-screen or off-screen, pitch, timbre, speaking rate, accent. Use the attributes the shot needs
- **Accent and audio references**: Write the accent into the identifying phrase, not the `[English]` tag: `(S2) answers in a low cockney voice`. With a voice reference, name it in the same phrase: `answering in the voice referenced from <Audio 1>`
- **Cut-off lines**: Use `<cutoff>` at the point where the clip ends mid-line
- **Punctuation in `<d>`**: Keep `, . ? !`; drop decorative repeats and emoji; use `[unclear]` when unsure. Ellipses often hurt intelligibility. Close each line with one terminal mark before `</d>`, with no repeated marks (`?!?`) and nothing after the tag (`ready?</d>.`)
- **Retention analysis (R2V)**: It records what each reference keeps, not what is said. Write no dialogue or lyrics there and no `(Sx)` IDs. Every spoken line stays inside `<d>` in the shot where it is heard
- **Timbre-only audio references**: When `<Audio N>` supplies only timbre, rhythm, emotion, or delivery, do not reuse its words. Write the new line in `<d>` and mark the audio `reference`, for example `<Audio 2>: reference - the target speaker follows <Audio 2>'s voice timbre and measured delivery without copying the original signal`
- **Voiceover**: Use `says in an off-screen voiceover` and state lips stay closed after `</d>`. Cross-cut dialogue: `<scenetrans>` at both sides plus audio carries over
- **Multi-speaker + audio refs**: Wrong-speaker assignment can happen. Tie lines to visible events, not timecodes. If needed, generate per-speaker audio externally and reference with the right marker (`fully_copy` vs `partially_copy`)

## Prompt embeddings

[ComfyUI#15697](https://github.com/Comfy-Org/ComfyUI/pull/15697) supports `embedding:name` in H3 prompts. Place files in `ComfyUI/models/embeddings/`.

[Comfy-Org/MiniMax-H3/embeddings](https://huggingface.co/Comfy-Org/MiniMax-H3/tree/main/embeddings) lists **10** community style embeddings ([silveroxides](https://huggingface.co/silveroxides), [discussion #50](https://huggingface.co/Comfy-Org/MiniMax-H3/discussions/50); unofficial). Trigger word = filename without extension:

| Embedding | Effect (by name) |
|---|---|
| `minimaxh3_art_is_explosion` | Explosive art composition |
| `minimaxh3_blooming_flowers` | Flowers blooming |
| `minimaxh3_bullet_time` | Bullet-time effect |
| `minimaxh3_dark_magic` | Dark magic atmosphere |
| `minimaxh3_fire_breath` | Fire-breath effect |
| `minimaxh3_four_seasons` | Four seasons transition |
| `minimaxh3_kiss_camera` | Kiss scene camera move |
| `minimaxh3_spiral_ascent` | Spiraling ascent |
| `minimaxh3_storm_magic` | Storm magic |
| `minimaxh3_truman_show` | Truman Show style |
