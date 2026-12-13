# Release notes

- Sungrazer SSH is released under the Mozilla Public License 2.0 instead of the MIT License. You can keep using it at work, modify it, and ship it inside a commercial or closed product; the difference is that changes to Sungrazer SSH's own files have to be published under the same license, so a fork cannot be closed off and resold as a private product.
- The Sungrazer SSH name and logo are now covered by a trademark policy, so a fork has to use its own name and icon.
- Contributors now sign a contributor license agreement, which keeps the project able to publish a commercial edition alongside the free one. You keep the copyright to your work.
- Switchyard SSH is now **Sungrazer SSH**. The installer, window title, repository, and device library folder all carry the new name.
- The command line is now `sungrazer-ssh`: use `sungrazer-ssh --list-sessions`, `sungrazer-ssh --export`, and `sungrazer-ssh --import`, and set `SUNGRAZER_SSH_CONFIG_DIR` to point the headless commands at another device library.
- The repository, the installer, and the app window now use the Sungrazer SSH name, so a new install sits beside the old one instead of updating it.
- The README screenshots are re-shot for Sungrazer SSH: the sidebar header, the Settings window, the session editor with its SSH options, and the status bar security badge all show the current name and layout, captured from a demo device library.
- Sungrazer SSH now identifies itself as `dev.sungrazer.ssh` under the sungrazer.dev domain instead of a personal namespace. Your device library and saved passwords are carried over from the previous identifier the first time you launch, so nothing has to be re-entered.
