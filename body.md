# Release notes
- Multiline clipboard pastes now open a **Confirm multi-line paste** dialog that shows the destination, the clipboard contents, and how many lines the paste would run. The prompt can be dismissed for good from the dialog, or switched off in **Settings → Terminal**, and a paste from the terminal context menu always shows its destination first.
- The paste dialog can pace a paste one line at a time with an **Override line send delay** interval, so a slow or busy console keeps up; pressing any key stops the remaining lines. Applications that enable bracketed paste still receive the clipboard as a single block.
- The app icon and README logo now carry the sungrazer mark: a comet whose tail curls into an S as it crosses a coronal sun, replacing the old terminal-prompt glyph.
- The workspace header now carries the sungrazer mark beside the product name instead of a terminal glyph, and the README screenshots are re-shot to show it.
- The README opens with the current stable and pre-release version, plus one badge for each installer platform that downloads it.
