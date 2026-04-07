# Hammerspoon Script Research Notes

## Topic
Why I built a Hammerspoon automation script for Apple Reminders emblem mapping, and what it actually does.

## Why This Exists
After I figured out that AppleScript does return emblem data (`symbol N`), I still had the real problem: turning that into something usable.

Doing this by hand was painful. I had to create 71 reminders just to build a baseline mapping, and repeating that manually was slow and annoying.

So I wrote a Hammerspoon script to automate the repetitive part.

## What The Script Does (Only the Relevant Part)
- It automates bulk creation steps for the 71 reminder/emblem cases.
- It gives me a repeatable process instead of manual click chaos.
- It makes verification possible, because I can run the same flow again and compare outputs.

That is basically it. The script is not magic; it just removes repetitive UI work so the mapping/verification workflow is practical.

## What It Is Not
- It does not solve icon naming by itself.
- It does not replace validation logic.
- It does not guarantee correctness unless I still check results.

## Quick Note on the Recorder
There is also a recorder in this folder, but it is not a major technical piece in this research.

It is basically vibe-coded scaffolding that does the one thing it needs to do. I got it working in a few tries with OpenAi Codex and moved on.
