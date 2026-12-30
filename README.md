# omp-fork-points

English | [简体中文](README.zh-CN.md)

In Tern, every follow-up a reply proposes gets a Fork button: one click forks the session at that reply and starts the fork on that follow-up.

- **Marking follow-ups**
  - **Guidance.**
    - Does: asks the model to write its follow-ups as one list between two HTML comment lines at the end of the reply, even when there is only one.
    - When: omp runs with its native view in a Tern pane; it arrives with the main session's messages. Plain terminals and subagents never get it.
    - Example:

      ```markdown
      <!-- fork -->

      - Add a regression test for the empty-input case
      - Measure startup time before and after the change

      <!-- /fork -->
      ```
  - **Plain terminals.**
    - Does: hides the comment lines, so the block reads as an ordinary list without buttons.
    - When: a session is opened outside Tern, including one that has buttons in Tern.
    - Example: the block above shows only "- Add a regression test for the empty-input case" and "- Measure startup time before and after the change".
- **Forking**
  - **Buttons.**
    - Does: Tern draws a Fork button at the end of each follow-up, inside the reply itself. Nothing is added to the session or sent to the model.
    - When: a finished reply ends with the block, including replies in a resumed session.
    - Example: `- Measure startup time before and after the change [Fork]`
  - **Tern plugin.**
    - Does: installs the bundled Tern plugin `omp-fork-points`, which draws the buttons, through `tern plugin install`. A copy linked with `tern plugin link` is left alone.
    - When: a session starts in Tern and the installed copy is missing or differs from the bundled one.
    - Example: `tern plugin list` shows `omp-fork-points`.
  - **Click.**
    - Does: copies the session up to the reply the button belongs to, opens the copy in a new pane on the right and sends the follow-up as its next message. The original session does not change.
    - When: Fork is clicked, however far the conversation has gone since.
    - Example: clicking "Measure startup time before and after the change" opens a pane where omp starts on that sentence.

The fork works in the same directory as the original session, so edits made by both at once affect each other.

## Install

```sh
omp plugin install https://github.com/oh-my-omp/omp-fork-points#release
```
