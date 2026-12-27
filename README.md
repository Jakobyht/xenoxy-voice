# Xenoxy

Can a two-minute conversation help you see a choice differently? Can a later conversation use the right piece of your history without assuming your priorities stayed the same?

This research prototype starts with two conversations in German and supports further calls in the same tab. A starts with no notes. After hang-up a text model proposes up to five source-linked observations. You decide what to carry forward. B can retrieve only the approved records. The review asks what you learned and which evidence supports the question.

## Try it locally

Use Node 22.16 or later. These commands exercise fictional records without credentials or network model calls.

```sh
npm test
npm start
```

Open [the local rehearsal](http://127.0.0.1:49320/) in one tab. The rehearsal is scripted. It cannot measure model performance. Clear the exercise in the interface when finished.

## System

- `public/protocol.js` separates reports, model proposals, user judgments and verified retrievals.
- `worker/bridge.js` controls realtime audio turns, interruptions and bounded read-only tools.
- `worker/curate.js` extracts and checks quotations after the call.
- `worker/inquiry.js` runs an optional third model after note review. It proposes a tentative explanation, a distinct alternative, a counterexample and one question. It can also ask a neutral question or abstain.
- `public/inquiry.js` checks the evidence and separates an approved opening question from the explanations.
- `scripts/device.mjs` is an optional local relay. It needs a separately configured private deployment, server-side provider credentials, an authorized device connection and the ws package. The demo does not start it.

The repository contains no hosted credentials, conversation logs or deployment identity. Never put provider keys in the frontend. A real deployment requires owner authentication, explicit data-flow disclosures and a separate cost decision. This is a reflection experiment, not clinical care.

## The experiment

Read [How to ask one useful question](docs/experiment.md) for the psychology, prompt decisions, memory boundaries, response-time targets and ways to falsify them.

The direct path uses WebRTC between browser and provider. A private paired device exchanges the offer and answer and later runs the documentation step. The device can stay online with the optional continuous setting. The two-minute conversation limit still applies. The alternative path carries encrypted audio frames through the device. Both paths use the same turn controller. Running the local rehearsal or tests does not contact a model.

For an optional local WebRTC loopback check, build with `node scripts/build.mjs`, set `CHROME_BIN` to an installed Chrome executable and run `node scripts/check-browser.mjs`. It creates a temporary profile, uses a synthetic microphone and a local peer, and checks audio packets in both directions, playback, pause, resume and hang-up. It cannot verify model access or mobile permissions.
