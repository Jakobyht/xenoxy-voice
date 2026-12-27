# Xenoxy

Can a two-minute conversation help you see a choice differently? Can a later conversation use the right piece of your history without assuming your priorities stayed the same?

This research prototype pairs two conversations in German. A starts with no notes. After hang-up a text model proposes up to five source-linked observations. You decide what to carry forward. B can retrieve only the approved records. The review asks what you learned and which evidence supports the question.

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
- `scripts/device.mjs` is an optional local relay. It needs a separately configured private deployment, server-side provider credentials, an authorized device connection and the ws package. The demo does not start it.

The repository contains no hosted credentials, conversation logs or deployment identity. Never put provider keys in the frontend. A real deployment requires owner authentication, explicit data-flow disclosures and a separate cost decision. This is a reflection experiment, not clinical care.
