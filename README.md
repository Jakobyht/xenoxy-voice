# Xenoxy

Can a short conversation help you see a choice differently? Can a later conversation use the right piece of your history without assuming your priorities stayed the same?

The hosted experience is a single voice room in German. End a call and you can immediately start another. A separate text model extracts source-linked events in the background. Up to ten excerpts and one possible follow-up question stay in the current tab. The speaker can correct Mira in conversation or clear the tab’s memory from the privacy dialog. Earlier two-call scoring and manual review remain separate offline research tools.

## Try it locally

Use Node 22.16 or later. These commands exercise fictional records without credentials or network model calls.

```sh
npm test
npm start
```

Open [the local rehearsal](http://127.0.0.1:49320/) in one tab. The rehearsal is scripted. It cannot measure model performance. Clear the exercise in the interface when finished.

## System

- `public/continuity.js` serializes background work, verifies quotes and removes late results after deletion.
- `worker/bridge.js` controls realtime audio turns, interruptions and bounded read-only tools.
- `worker/curate.js` extracts and checks quotations after the call.
- `worker/inquiry.js` runs the third model after automatic evidence checks. It proposes a tentative explanation, a distinct alternative, a counterexample and one question. It can also ask a neutral question or abstain.
- `public/inquiry.js` checks the evidence and separates a possible question from the explanations.
- `scripts/device.mjs` is an optional local relay. It needs a separately configured private deployment, server-side provider credentials, an authorized device connection and the ws package. The demo does not start it.

The repository contains no hosted credentials, conversation logs or deployment identity. Never put provider keys in the frontend. A real deployment requires owner authentication, explicit data-flow disclosures and a separate cost decision. This is a reflection experiment, not clinical care.

## The experiment

Read [How to ask one useful question](docs/experiment.md) for the psychology, prompt decisions, memory boundaries, response-time targets and ways to falsify them.

The direct path uses WebRTC between browser and provider. A private paired device exchanges the offer and answer and later runs the documentation step. The device can stay online with the optional continuous setting. On direct WebRTC the cost guard and a two-minute idle timeout apply. The fallback route retains its original two-minute call limit. The alternative path carries encrypted audio frames through the device. Both paths use the same turn controller. Running the local rehearsal or tests does not contact a model.

For an optional local WebRTC loopback check, build with `node scripts/build.mjs`, set `CHROME_BIN` to an installed Chrome executable and run `node scripts/check-browser.mjs`. It creates a temporary profile, uses a synthetic microphone and a local peer, and checks audio packets in both directions, playback, pause, resume and hang-up. It cannot verify model access or mobile permissions.
