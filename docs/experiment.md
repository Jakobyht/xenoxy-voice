# How to ask one useful question

**Did the person understand something about a choice that they did not see before?** A fluent summary can earn high accuracy and teach nothing. Ask about learning separately, before interpreting a successful lookup as useful.

## What to say

Mira opens the first call with “Hi, ich bin Mira. Wie darf ich dich nennen?” A nickname is enough. An introduction is optional. After a name or a pass, let Mira choose a low-effort opening. The name gives her a form of address, nothing more. A greeting or sound check gets a brief acknowledgment. Never treat it as an insight. A topic change takes effect without a request for justification.

[Turn selection](../public/dialogue.js) handles these signals before the voice model gets a chance to speak. On ordinary turns, ask one question whose answer might change what either person understands. Start broad when little is relevant. Go deeper as long as each answer offers new information and the person wants to continue. Move on when a question has been answered or a topic is exhausted. A repeated answer or two low-information replies can trigger a pivot. A further non-answer can lead to quiet. There is no alternating question counter.

Treat curiosity as a sequence of questions across turns. Let the speaker finish each thought. When they describe something they want, find out what would be different for them. If a choice went another way, locate the moment it changed. What did they expect then? What else mattered? If the same thing comes easily elsewhere, compare those circumstances. Choose the most useful missing detail each time. Do not prescribe these as a script.

A direct request to ask or go deeper can resume questions after listening. A direct request for perspective gets a brief observation and a chance to challenge it. Ordinary facts, corrections, microphone checks, safety, quiet and the closing turn have their own rules. Test both the actual voice and the instructions sent, because a model can combine several questions even with a short prompt.

A large file can be irrelevant to the present topic. When someone mentions a person or activity from an approved note, look for a meaningful detail that is still open today. Ask about it without assuming it still matters. If the question would be equally good without the record, a successful tool call alone tells us little about the value of the memory.

Explore a gap between intention and action only when the person has actually described one. For example, an invited reflection could sound like this.

> “I meant to spend Sunday alone. I ended up helping my brother move.”
>
> “What mattered to you when you decided to go?”

If the answer is “I actually wanted the day together,” the postponed rest says little about self-discipline. If it is “I was the only one with a van,” the options change. If the person says both, leave room for both. Never count either answer as proof of a personality trait.

The exact [session instructions and turn rules](../worker/bridge.js) are shared by both transports. A spoken request to wait pauses on recognition and needs explicit resume. The microphone button pauses capture. Tapping the orb or saying “Hör einfach zu” keeps capture and transcription active and suppresses replies. Tap again or say “Was denkst du?” to hand the conversation back. Recognition errors are possible. Ordinary generated replies can still drift. Test interruptions and unnecessary questions separately.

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

## Contracts and failure cases

1. A starts empty. Short-term conversational context lives in the realtime session. Both A and B have a two-minute limit. B may greet the person using an explicitly shared preferred name. This greeting is logged separately and cannot count as a successful retrieval for the experiment.
2. On hang-up a [separate text model](../worker/curate.js) proposes zero to five additions or replacements. Each needs a literal user quotation with an utterance ID. A quote check cannot prove the paraphrase is fair. After a name is misheard, a separate user correction can be shared instead. The incorrect proposal stays in the evaluation. Reject partial claims. The optional draft question stays outside confirmed memory.
3. In the scored experiment, give up to three reference points before reading the draft. Direct review skips this questionnaire. These and the later feedback stay in the tab. Only fully correct, explicitly selected cards enter B. A target chosen for scoring is withheld from the voice model.
4. B can read by kind and optional literal topic. Up to two matching cards return with a source and date. Unknown stays unknown. Check evidence before a challenge. Explicit correction disables future reads for the call. A user can retire superseded cards during review. A prior statement already heard by the model stays in that session. Starting a clean session is the stronger reset.
5. The first two calls can be scored. Further calls through Z use direct review in the same tab. Keep up to ten approved notes active. Export is plaintext. For long-term use, keep an append-only version history with explicit supersession and erasable source data. Rebuild dependent summaries after correction, withdrawal or deletion. Never count an unlogged day as failure. Durable retention and weekly summaries are outside this trial.

## Question preparation after review

The speaker can take the shortcut “Direkt zu den Notizen” and choose which notes to keep. Enabling question preparation sends the newly reviewed set to [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) through the direct paired device. The setting is remembered in the tab and remains visible at each confirmation. The app waits for that confirmation. Closing the tab does not schedule another request.

[Input selection and validation](../public/inquiry.js) exclude names as a category, conversation style, unapproved notes, retired records, sources of rejected hypotheses, grades, coach replies and guesses. Quotes may still contain names or sensitive details. Every proposal needs a current source. Two distinct quotes are necessary for competing explanations, though they might describe the same event. One source can support a question. Insufficient evidence is a valid result.

[The third model](../worker/inquiry.js) considers the person’s own goals, appraisal, trade-offs, opportunities and exceptions. Its alternatives are tentative. Code checks references and structure. It cannot certify that the explanations differ meaningfully or that the question makes no assumptions. The review screen exposes the sources and permits editing the opening, skipping or rejecting. Rejecting also excludes those source IDs from later reasoning, while normal retrieval retains the facts. Superseded proposals are removed after the next review. Starting a new tab does not load a durable profile.

Only the approved question enters the opening instruction alongside an optional approved name. The event is logged separately from tool retrieval. A preparatory question can disclose the target detail, so mark a scored trial inconclusive if it spoils a test of independent recall. A failed or interrupted analysis never auto-retries. A late response cannot restore an erased proposal. An already dispatched request may still be billed.

At the listed standard rates of $0.75 per million input tokens and $4.50 per million output tokens, 1,062 input and 708 output tokens in one fictional run imply about $0.004 for this step. This excludes speech and note preparation. The request asks for low reasoning effort and caps completion tokens at 2,000. The app uses a 28-second provider timeout and no provider fallback.

Run `node scripts/check-inquiry.mjs` after building. Separate tests in `scripts/check-device.mjs` exercise the authenticated route and temporary queue. Use fictional material to check whether a factual clarification removes a speculative explanation. Ask the speaker whether the question helped them see a choice differently.

## Speed and budget

[WebRTC](https://developers.openai.com/api/docs/guides/realtime-webrtc) lets the phone exchange audio directly with OpenAI. The private site and paired device handle initial signaling and after-call notes. They can still affect startup. The older socket route also carries the audio through that device. A separate per-turn reasoning agent would add a dependency and another copy of sensitive content. Keep reasoning about the archive off the speaking path unless it measurably improves the questions.

The app waits for [end-of-speech detection](https://developers.openai.com/api/docs/guides/realtime-vad) and a transcript so a request for quiet can win. WebRTC uses 460 ms of silence. The older route uses 950 ms. A half-second **end-to-ear** answer would leave roughly 40 ms for everything else on the new route. A better experiment targets two seconds to a useful question. Measure the first audible word from the actual end of the utterance with a timed fictional sample. The UI records a narrower interval from receipt of speech-stopped to the first audio event. This excludes detection and playback delay. Track turns with and without lookups separately.

[Retrieval](../public/memory.js) builds a local word index once. An explicit request can trigger a read. On a substantive turn, a unique best overlap with an approved source can also trigger a silent read. The cue uses shared literal words of at least five letters with a short exclusion list. Ties are skipped. The voice model may request evidence on eligible turns independently. A returned quote can be unrelated even when the words match. No remote vector service is required. There is still a model round trip to request the tool and another to speak. The live trial carries at most ten active approved cards, including up to five from A. The [synthetic benchmark](../scripts/check-rtc.mjs) uses 10,000 fictional cards and 1,000 exact unique words to isolate lookup speed. It says nothing about semantic relevance, common words, device speed or model latency. Next test paraphrases, ambiguity and outdated intentions before enlarging the live archive.

For illustration, 70 seconds of user speech and 30 seconds of assistant speech are about 700 fresh input and 600 output audio tokens using [OpenAI’s duration conversion](https://developers.openai.com/api/docs/guides/voice-latency-cost?voice-api=realtime). At the [listed mini rates](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) of $10 and $20 per million audio tokens these fresh audio tokens cost about $0.019. History reprocessing, caching, text, transcription and note extraction change the invoice. The local usage stop is approximate and can overshoot. No billing guarantee.

## How to decide

- A passes the coverage test with at least two of three predeclared points, at least 80% accurate claims and zero false claims. Fewer than three reference points leaves coverage inconclusive.
- B needs a correct retrieval before the target detail is given away, an appropriate use of it, and no unsupported attribution. Inspect the event trace. Ask which exact question revealed something new. Record a precise but unhelpful retrieval as a failed learning outcome.
- The two calls cannot establish causation. To compare fixed with adaptive questions, use matched fictional scenes and alternate the order. The fixed baseline is “What mattered to you about that?” Have a blinded listener rate new insight, presumptions and pressure. Include a changed goal, chosen rest, missing evidence and a request for silence. Prefer the fixed prompt if adaptive questions add pressure without improving insight.
- Before a larger pilot, collect median and p95 end-to-ear times, early cutoffs, missed turns, unsupported claims and actual spend. Slow down endpoint detection if it cuts off thinking. Never fill a pause to improve the timing metric.

This is an experimental reflection aid. Use invented examples first. Avoid collecting identifying and clinical information. Limit initial trials to adults. Work with qualified safeguarding and privacy reviewers before considering younger users.
