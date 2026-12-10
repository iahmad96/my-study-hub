# My Study Hub

A personal English study page. It runs on GitHub Pages and works on a computer and a phone.

- `index.html`: the page.
- `github.js`: saves the study data to a separate **private** repository (`my-study-hub-data`) and keeps all devices in sync. No study data and no key are in this repository.
- `tests/sync.test.mjs`: checks the sync. Run `node tests/sync.test.mjs`.

Each device needs a fine-grained GitHub token once, limited to `my-study-hub-data` with **Contents: Read and write**. It is stored only in that browser.
