# Apple Reminders Color Mapping Notes

## Topic
Understanding and normalizing color usage for Apple Reminders icons when read via AppleScript.

## Observation
While comparing the colors that come back from the AppleScript reminder objects with how the icons actually appear in the Reminders UI, I noticed that the colors no longer match the documented color codes one-to-one:
- The raw AppleScript color codes do not visually correspond to the current colors used for the icons in the Reminders app.
- This is **not** just a simple overlay or global filter applied on top of the old palette.
- Instead, Apple seems to be using a newer, curated set of colors that only loosely corresponds to the legacy color values exposed in scripting.

## Approach
Because of this mismatch, I decided to **explicitly remap** the colors:
- I manually color‑picked the on‑screen colors for each relevant emblem/icon as it appears in the current Reminders UI.
- I then created a JSON mapping (`oldcolorstonewcolors.json`) that maps from the legacy/script-exposed colors to the new, visually correct colors.
- The goal is to match what users actually see in the Reminders app today, not what the old color codes technically say.

## Accuracy and Caveats
- For **emblems and standard icons**, the new mapped colors look very close to the real UI and feel robust enough for practical use.
- For **emoji-based icons**, the mapping can be less reliable, because emoji rendering may vary slightly between contexts and platforms.
- Overall, this mapping is a pragmatic, visually driven solution that corrects the outdated color values coming from AppleScript so the plugin reflects the modern Reminders color design more faithfully.

