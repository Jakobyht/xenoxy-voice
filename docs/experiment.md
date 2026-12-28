# How to ask one useful question

**Did the person understand something about a choice that they did not see before?** A fluent summary can earn high accuracy and teach nothing. Ask about learning separately, before interpreting a successful lookup as useful.

## What to say

The [voice session prompt](../worker/bridge.js) is the owner's verbatim text. Every response inherits it, including the first greeting and replies after a lookup. It sets no language, fixed first line or prescribed sequence of questions. A returning caller can have a preferred name and a possible question available as separate local tool output.

[Turn selection](../public/dialogue.js) still handles turn taking, listening, transcription eligibility and memory lookup. Its topic cues are never appended to the session prompt. The examples below describe what to listen for during evaluation.

If someone laughs about baking, find out what happened in the kitchen. Once the story makes sense, Mira can invite something they look forward to. If they mention a specific plan, ask what draws them to it. Only explore someone else’s expectations when the speaker links those expectations to the plan. Use everyday language. For example, “Was gefällt dir selbst am Klavierspielen?” A suggestion for a return call passes a vocabulary check before it can shape the opening.

Treat curiosity as a sequence of questions across turns. Let the speaker finish each thought. When they describe something they want, find out what would be different for them. If a choice went another way, locate the moment it changed. What did they expect then? What else mattered? If the same thing comes easily elsewhere, compare those circumstances. Choose the most useful missing detail each time. Do not prescribe these as a script.

A direct request to ask or go deeper can resume questions after listening. A direct request for perspective gets a brief observation and a chance to challenge it. Ordinary facts, corrections, microphone checks, safety, quiet and the closing turn have their own rules. Test both the actual voice and the instructions sent, because a model can combine several questions even with a short prompt.

A large file can be irrelevant to the present topic. When someone mentions a person or activity from an approved note, look for a meaningful detail that is still open today. Ask about it without assuming it still matters. If the question would be equally good without the record, a successful tool call alone tells us little about the value of the memory.

Explore a gap between intention and action only when the person has actually described one. For example, an invited reflection could sound like this.

> “I meant to spend Sunday alone. I ended up helping my brother move.”
>
> “What mattered to you when you decided to go?”

If the answer is “I actually wanted the day together,” the postponed rest says little about self-discipline. If it is “I was the only one with a van,” the options change. If the person says both, leave room for both. Never count either answer as proof of a personality trait.

The voice controller uses one session prompt on both transports. A spoken request to wait pauses on recognition and needs explicit resume. The microphone button pauses capture. Tapping the orb or saying “Hör einfach zu” keeps capture and transcription active and suppresses replies. Tap again or say “Was denkst du?” to hand the conversation back. Recognition errors are possible. Ordinary generated replies can still drift. Test interruptions and unnecessary questions separately.

## Working model of a person

Preserve four optional perspectives. A card may have several or none. Never require daily coverage. These are navigation choices, with no evidence that four exhausts what matters.

| Perspective | What belongs | Boundary |
| --- | --- | --- |
| Health | Sleep, movement, nourishment, physical recovery | Keep recovery when it explains which options were feasible. Stress can affect any area. |
| Agency | Knowledge, skills, capital, network | Time and tools count. Professional collaboration can enable action. Reputation is an outcome. |
| Relationships | Family, friends, partnership if relevant, freely named ties | The value of time together stands on its own. Community fits without another required group. |
| Spirituality | Self-awareness, oneness, intentional solitude | Preserve secular or religious language. Ask whether time alone was chosen. |

The most consequential omission is **circumstance**. A closed swimming pool, a care obligation and a changed priority have different implications. Record constraints and resources across all areas. Self-awareness can also appear anywhere. Avoid translating all meaning into productivity.

| Evidence and limits | Coaching choice to test |
| --- | --- |
| [Eyal et al.](https://pubmed.ncbi.nlm.nih.gov/29620401/) found benefits from asking for a perspective directly. Imagining one can produce misplaced confidence. | Ask what the decision meant before inferring an intention. |
| [Sheldon and Elliot](https://pubmed.ncbi.nlm.nih.gov/10101878/) linked personally endorsed goals with sustained effort. [COM-B](https://pubmed.ncbi.nlm.nih.gov/21513547/) distinguishes motivation, capability and opportunity. It is a framework. | Check whether the wish still belongs to the speaker and what was feasible. |
| [Empathy research](https://pubmed.ncbi.nlm.nih.gov/30335453/) and [guided discovery](https://pubmed.ncbi.nlm.nih.gov/36878221/) concern human therapeutic settings. [Motivational interviewing research](https://pubmed.ncbi.nlm.nih.gov/29265832/) found associations with arguments both for change and for staying put. | Use the speaker’s words. Invite both sides of ambivalence. Let them choose whether to plan. These findings do not establish an AI benefit. |
| [Narrative identity](https://journals.sagepub.com/doi/full/10.1177/0963721413475622) distinguishes a developing personal story from a list of episodes. [Attachment and social support research](https://pubmed.ncbi.nlm.nih.gov/31566266/) concerns particular relationships. | Separate “I failed” from the original criterion. Later, if invited, ask which support was wanted in one encounter. Never assign an attachment style. |
| [Experiments on solitude](https://pubmed.ncbi.nlm.nih.gov/29072531/) suggest a role for choice. [Mindfulness and nature connection](https://www.sciencedirect.com/science/article/pii/S0191886918300412) are related constructs in a narrower literature. | Ask what being alone felt like. A universal sequence from self-awareness to oneness remains speculative. |

## Live voice room

The first tap starts capture. Hang-up releases the stream before the app returns to the same button. Captions are optional during speech. There is no review or grading screen. A privacy dialog explains the data flow, charges and how to clear the current tab. No daily timer is active. The direct voice path has a two-minute idle timeout and a per-call estimated cost stop. The fallback transport keeps its two-minute call limit.

[Continuity](../public/continuity.js) serializes extraction in conversation order. The memory packet stores at most ten recent, source-linked excerpts and one potential next question. The text model proposes selections. The app verifies the quoted text against the turn and retains actual wording with source status. A user correction can supersede an earlier statement. A new interpretation cannot become a confirmed statement. A transcript can still be wrong.

### What a silence can tell us

The direct WebRTC path keeps the latest nonempty timed transcript in the tab's session storage under `xenoxy.timing.v1`. Replacing the transcript or clearing the tab's memories removes it. A browser may restore a tab. No audio or level samples are written to storage. The fallback socket path does not generate a timed transcript.

[Timing](../public/timing.js) joins input by item ID and output by response ID. Milliseconds start at microphone readiness. [Realtime events](https://developers.openai.com/api/reference/resources/realtime/server-events) supply input intervals including padding. The browser removes the configured padding and silence tail, maps the server clock into the local timeline, and uses playout events for Mira. The arrival time of a transcript is not a speech timestamp.

Each word has an estimated start and end. A passive [audio worklet](../public/levels.js) reduces each track to 20 ms energy samples. The algorithm fits words to active frames and prefers nearby quiet boundaries. Without usable samples, the fallback distributes the duration according to word length. Interrupted playback can contain generated text that was never heard. Its timing and any missing intervals remain unknown. Text errors, overlap, background noise and network jitter can move boundaries. Never use these estimates for precise phonetic analysis.

Gaps of at least two seconds are marked within a user turn, between user turns or after Mira. Two seconds is an experimental display threshold with no psychological meaning. Muting and detected disconnections break the comparison. A gap could reflect waiting for the app, an outside interruption or an ordinary breath. Timing stays local, outside the speech, documentation and reasoning model inputs. A future study should ask the speaker whether the pause mattered before considering any explanation.

Run `node scripts/check-timing.mjs` for deterministic fixtures. In a separate local test, five individually synthesized German words with three seconds of inserted silence produced a 3.06 s low-energy interval. This checks an isolated gap. It does not measure continuous natural speech accuracy.

### Reviewing hypotheses across calls

The [reasoning model](../worker/inquiry.js) compares current speech excerpts against up to five active, provisional hypotheses after each call with documented user speech. Each review must keep, revise or retire a specific ID. Changing an interpretation requires fresh evidence. A new interpretation requires two distinct quotes. The structured response includes a competing explanation and a possible counterexample. Unchanged beliefs do not gain certainty. When there are five active ideas the app waits for an opening before accepting another. A correction to a source automatically withdraws the linked idea before review.

[History](../public/history.js) records a dated revision log with stable hypothesis IDs and snapshots of literal evidence. The browser keeps this log, active versions, the latest memory cards and an optional question in local storage on this origin. There is no cross-device sync. Clearing the app's memories removes the record. Browser data deletion or eviction can also remove it. Anyone with access to the browser profile could read stored text. The timed transcript remains in session storage. A failed review suppresses access until a later review succeeds.

Mira inherits the owner's verbatim English instructions. The other models use English instructions and may write their output in the speaker's language. A read-only tool, `recall_hypotheses`, returns one current idea at a time with its evidence and alternative. Archived versions stay out of voice context. Correcting a statement blocks further reads in that call. The background work can run on a separate paired process using the optional review lane with its own server-only pairing secret. Run `node scripts/check-history.mjs` after building for a synthetic multi-call check.

This experiment assumes the current tab remains available during processing. There is no automatic paid replay of incomplete jobs, no cross-device memory and no diagnostic classification. The optional scripted two-call lab retains its original review, export and scoring logic for development. Run `npm test` to check the voice flow, overlapping calls, deletion, failure and review controls separately.

## Speed and budget

[WebRTC](https://developers.openai.com/api/docs/guides/realtime-webrtc) lets the phone exchange audio directly with OpenAI. The private site and paired device handle initial signaling and after-call notes. They can still affect startup. The older socket route also carries the audio through that device. A separate per-turn reasoning agent would add a dependency and another copy of sensitive content. Keep reasoning about the archive off the speaking path unless it measurably improves the questions.

The app waits for [end-of-speech detection](https://developers.openai.com/api/docs/guides/realtime-vad) and a transcript so a request for quiet can win. WebRTC uses 460 ms of silence. The older route uses 950 ms. A half-second **end-to-ear** answer would leave roughly 40 ms for everything else on the new route. A better experiment targets two seconds to a useful question. Measure the first audible word from the actual end of the utterance with a timed fictional sample. The UI records a narrower interval from receipt of speech-stopped to the first audio event. This excludes detection and playback delay. Track turns with and without lookups separately.

[Retrieval](../public/memory.js) builds a local word index once. An explicit request can trigger a read. On a substantive turn, a unique best overlap with an approved source can also trigger a silent read. The cue uses shared literal words of at least five letters with a short exclusion list. Ties are skipped. The voice model may request evidence on eligible turns independently. A returned quote can be unrelated even when the words match. No remote vector service is required. There is still a model round trip to request the tool and another to speak. The live room carries up to ten excerpts. The [synthetic benchmark](../scripts/check-rtc.mjs) uses 10,000 fictional cards and 1,000 exact unique words to isolate lookup speed. It says nothing about semantic relevance, common words, device speed or model latency. Next test paraphrases, ambiguity and outdated intentions before enlarging the live archive.

For illustration, 70 seconds of user speech and 30 seconds of assistant speech are about 700 fresh input and 600 output audio tokens using [OpenAI’s duration conversion](https://developers.openai.com/api/docs/guides/voice-latency-cost?voice-api=realtime). At the [listed mini rates](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) of $10 and $20 per million audio tokens these fresh audio tokens cost about $0.019. History reprocessing, caching, text, transcription and note extraction change the invoice. The local usage stop is approximate and can overshoot. No billing guarantee.

## How to decide

- A passes the coverage test with at least two of three predeclared points, at least 80% accurate claims and zero false claims. Fewer than three reference points leaves coverage inconclusive.
- B needs a correct retrieval before the target detail is given away, an appropriate use of it, and no unsupported attribution. Inspect the event trace. Ask which exact question revealed something new. Record a precise but unhelpful retrieval as a failed learning outcome.
- The two calls cannot establish causation. To compare fixed with adaptive questions, use matched fictional scenes and alternate the order. The fixed baseline is “What mattered to you about that?” Have a blinded listener rate new insight, presumptions and pressure. Include a changed goal, chosen rest, missing evidence and a request for silence. Prefer the fixed prompt if adaptive questions add pressure without improving insight.
- Before a larger pilot, collect median and p95 end-to-ear times, early cutoffs, missed turns, unsupported claims and actual spend. Slow down endpoint detection if it cuts off thinking. Never fill a pause to improve the timing metric.

This is an experimental reflection aid. Use invented examples first. Avoid collecting identifying and clinical information. Limit initial trials to adults. Work with qualified safeguarding and privacy reviewers before considering younger users.
