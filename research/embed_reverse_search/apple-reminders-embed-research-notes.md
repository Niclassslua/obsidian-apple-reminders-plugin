# Apple Reminders Emblem Research Notes

## Topic
How Apple Reminders transmits emblem icon metadata when reminders are exported or read through AppleScript.

## Background
During development, I needed to understand how reminder icons are transmitted by the Apple Reminders app when data is read through AppleScript-based extraction.

At first, AI-assisted coding guidance told me AppleScript did not expose this icon information at all. That turned out to be wrong. After checking AppleScript documentation directly, I confirmed the data is exposed.

## Core Finding
AppleScript does expose reminder emblem/icon information, but the values are not delivered in the familiar SF Symbols naming style.

Instead, the app returns generic labels such as:
- `symbol 1`
- `symbol 2`
- etc.

These symbolic references map to Apple's internal icon set. The corresponding visuals now exist in the SF Symbols ecosystem, but the AppleScript output is still too generic to identify icons directly without extra mapping work.

## Why This Was Difficult
- The output format (`symbol N`) is somewhat descriptive, but still too generic compared to SF Symbols names, which are far clearer and easier to look up.
- There was little to no practical documentation online for this exact workflow.
- Most discussions I found were from macOS tinker/reverse-engineering threads and did not provide a reliable shortcut.
- The practical conclusion everywhere was basically: create and test everything manually.
- This was honestly frustrating, because even after I figured out how to read the values, I still did not have a usable mapping.

## AI-Assisted Reconstruction (Useful but Not Reliable)
At one point, I used Anthropic/Claude-based deep research and got a generated mapping table to infer possible icon matches. Surprisingly, this let me reconstruct more than half of the icon mappings by educated guessing from an Ai.

However, the inferred mapping quality was too loose and ambiguous for production use. It was not robust enough to guarantee that behavior would remain correct after routine changes or future updates.

For that reason, I treated AI-assisted guessing as a temporary acceleration tool, not as a source of truth. The final process had to be anchored in manual creation, scripted automation, and direct verification.

## What I Had To Do
After confirming that icon metadata is technically available, the next problem was building a usable mapping between `symbol N` values and actual icons.

To do this, I created a manual dataset by generating 71 reminders by hand and observing their outputs.

Because this was repetitive and error-prone, I then built Hammerspoon scripts to automate key parts of the process:
- Bulk creation flow for the 71 reminder/icon cases
- Repeatable extraction support for comparison and verification

## Outcome So Far
1. Confirmed that AppleScript does transmit reminder icon/emblem symbol data.
2. Confirmed that the transmitted values are generic symbolic identifiers, not clear SF Symbols-style names.
3. Established a reproducible workflow (manual baseline + Hammerspoon automation) to reverse-map and verify icon behavior.

## Next Step
Document and formalize the verification script and validation methodology (covered in the next research entry).
