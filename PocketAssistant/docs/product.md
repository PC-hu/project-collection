# Product contract

One person opens the app, types or deliberately taps Talk, reviews the recognized words, and sends the request. They can ask for a short explanation, draft a task, or save a note. Task means a durable checklist entry, without scheduling or performing external work. The phone is idle until asked. A press explicitly signals that the user is addressing the assistant.

Acceptance checks:
- On first launch, zero mic use and no account, network or storage permission prompt. Typing works without a recognizer.
- Talk requests permission from the visible screen. Stop, leaving the screen, failure and a 15 second deadline cancel recognition. No raw audio files or ambient upload.
- Show proposed content before disk writes. Reopening the app reads approved items from the chosen folder. Export a selected item and confirm deletion. A revoked grant produces a recoverable message.
- Local answers name supported topics. Unknown questions get an honest fallback. Speech output requires an explicit tap.
- Verify package signature, install and launch where infrastructure permits. On a physical phone compare baseline and app idle over matched screen-off intervals, then repeat with 20 activated requests, logging recognition latency, battery and model availability. Report measured results only.

One optional online text request requires entering a trusted HTTPS destination and an ephemeral credential, reviewing the exact question, then pressing Send once. Online answers never invoke memory or another action.

Version 0.2 adds a separate, default-off, one-shot local phrase session and independent one-request speech gateways. Check notification, Stop, permission revocation and leaving the foreground. Test the detector with positive and negative audio, and verify cloud speech request contracts with a local TLS fake. Hardware acoustic accuracy and power are separate field acceptance checks.
