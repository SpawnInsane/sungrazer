# Release notes

- The workspace header now carries a gear button, a Tools menu, and a Find button. The gear opens a Settings window with a scrollable list of sections and a search field pinned at the top of that list; open it with the gear button or Ctrl+,. Sections are Terminal, Connection defaults, Command library, Keyword highlighting, Credential vault, Known hosts, Import and export, and Updates.
- Tools holds the actions that work on the current workspace: local shells, serial consoles, the command window, the byte inspector, the input composer, session logs, transcripts, and the scratchpad. Find has its own button beside it, and Ctrl+Shift+F still opens the terminal search bar.
- Settings sections show their controls directly beside the section list instead of opening their own windows. The connection defaults editor uses the same fields as the device editor and keeps its Save and Reset actions visible while you scroll. Editing and confirmation prompts still open over the settings window, so closing one returns you to the section you were in.
- Disabled buttons, including Find and the tool actions that need an open session, no longer show a busy cursor when hovered.
- Release notes in the update dialog no longer leave stray HTML comment fragments in the preview.
