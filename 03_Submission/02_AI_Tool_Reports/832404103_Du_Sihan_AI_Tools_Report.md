# Individual AI Tools Use Report

**Author:** Du Sihan (杜思翰) · Student ID: 832404103 · Group 14 — Polaris  
**Module:** CS385FZ Mobile Application Development · Maynooth International Engineering College · 2026–27 S1  
**Date:** 30 December 2026

## 1. Tools used and their roles

| Tool | Role | How I used it |
|---|---|---|
| Doubao Work (desktop AI assistant) | Development assistant | Read the React Native/Expo client code, drafted and revised the voice-input and read-aloud components, added English copy, proposed Playwright checks, and helped build the subtitle pipeline for the demo video. |
| DeepSeek API (`deepseek-chat`) | Product runtime service, not my coding assistant | Used by the Polaris backend for outline, question and explanation generation when an API key is configured. I did not use it to write my code or report, and I did not handle any API key. |
| Browser Web Speech API and Expo Speech | Product APIs, not generative AI tools | Used in the implemented frontend to turn speech into text and to read outlines aloud. They are platform speech services, not tools I used to generate my deliverables. |

## 2. How I used AI in my part of the project

My responsibility in Group 14 was the frontend and interaction work: page and UI components, screenshots and the demonstration video. For the remaining tasks I owned the voice frontend interaction, a frontend regression check, a new demonstration video and screenshots, the submission README, and this report. I used Doubao Work throughout as a coding and drafting assistant, not as a substitute for testing or for my own decisions.

**Voice frontend.** I asked the assistant to inspect the existing home, search and document-detail screens before suggesting changes. The resulting work added a `useVoiceInput` hook and a microphone button. On the web the button requests microphone permission first and then uses the browser's `SpeechRecognition` API with a `zh-CN` or `en-US` locale chosen from the interface language. On native it was written to record with `expo-audio` and upload the file to the agreed backend contract, `POST /api/voice/transcribe`, as a multipart `audio` field. The same implementation covered denied permission, missing microphone, silence, network failure, unsupported browser and an unconnected service, each with a specific message in Chinese and English. I also had the assistant draft a read-aloud bar for ordinary documents: it strips Markdown, splits the text into paragraphs, uses `expo-speech`, and offers play/pause, a speed cycle from 1× to 2×, and a paragraph progress indicator.

**Integration and copy.** I gave the assistant concrete file paths and constraints: keep the existing layout and theme, place the microphone beside the existing search input, do not add a new screen, and add every new string to both language dictionaries. It then edited `client/app/(tabs)/index.tsx`, `client/app/search.tsx`, `client/app/documents/[id].tsx` and `client/lib/en.part2.ts`. I reviewed the changes rather than accepting them blindly.

**Testing and media.** For the regression check, I used the assistant to turn my checklist into small Playwright scripts that drive Expo Web at a phone-width viewport. For the video, it helped write a Playwright recording script and an ffmpeg/Pillow pipeline that burns one caption per time window onto the recorded footage. I also asked it to draft the README and `client/VOICE_UI.md` from verified facts that I supplied.

## 3. Checking, correcting and owning AI output

I treated every AI response as a draft. Before keeping a change I checked it in three ways.

- **Static checks and code review.** After the frontend edits I read the changed files and ran `npx tsc --noEmit` in `client/`; the final run passed. I checked imports, component props before using them, and kept unrelated files untouched. The dependency additions (`expo-audio`, `expo-asset`) were checked in `package.json` and `app.json` instead of being taken on trust.
- **Running the app at phone width.** In Expo Web (430 × 932) I tested the real states, not just the happy path. With microphone permission denied the page showed the explanatory message. With permission granted and a fake media stream the button changed to the red stop state and the text “正在聆听，请说话…” appeared, and tapping stop exited cleanly. For read-aloud I checked “正在朗读 第 1 / 2 段”, switching to 1.25× and pausing with “已暂停 · 点播放从当前段继续”. I also re-checked the existing profile layout, settings appearance, background images, global avatar synchronisation, podcast seeking and the English interface, because my edits could have affected shared components and dictionaries.
- **Not claiming what was not verified.** The local backend did not yet have `/api/voice/transcribe`, so the end-to-end speech-to-text path could not pass; the frontend shows a specific “service not connected” notice on a 404. The automated browser had no installed speech voices, so I could not verify audible read-aloud output, only the state machine. Android and Expo Go were not tested on a real device. In `VOICE_UI.md` I corrected wording that could have implied a device test and listed these limits explicitly. For the report and README I told Chen Yimin to describe them as pending rather than passed.
- **Checking media against the real result.** The four screenshots and the 2:01.88 `demo.mp4` came from recorded Expo Web sessions with the demonstration account. I extracted frames from the finished MP4 and checked specific timestamps; this caught a caption where the English-switching sentence ran across two steps, so I split it into two captions and re-rendered. I also verified the file properties (1280 × 720, H.264, 25 fps, no audio track, about 1.78 MB) before writing them in the README, and marked the final ZIP as not yet generated instead of inventing a size or hash. No screenshot or test record was fabricated.

## 4. Reflection

AI was most useful for scaffolding a multi-state React Native feature, enumerating edge-case messages and writing repetitive test and media scripts. It was less reliable for facts about the running product: whether a permission dialog appears, whether an API endpoint exists, how a caption lands on screen, or what the final report page count is. Those had to be established by running the app, reading files and inspecting output.

I also kept the boundary of responsibility clear. Feature choices for Polaris were made by the team; AI proposed code and text, while I decided what to keep and remain accountable for my submitted frontend, screenshots, video and documentation. No secrets were pasted into prompts or committed. After Chen Yimin connects the speech backend, the next step is a joint end-to-end test and a real-device check; until then the README and this report describe that part as unverified.