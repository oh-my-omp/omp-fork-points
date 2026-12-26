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
  - **Button list.**
    - Does: lists the follow-ups again under the reply, each with a Fork button. The list is saved with the session and never sent to the model.
    - When: a turn ends and its last reply ends with the block. The buttons still work after the session is resumed.
    - Example: `• Measure startup time before and after the change [Fork]`
  - **Click.**
    - Does: copies the session up to the reply the button belongs to, opens the copy in a new pane on the right and sends the follow-up as its next message. The original session does not change.
    - When: Fork is clicked, however far the conversation has gone since.
    - Example: clicking "Measure startup time before and after the change" opens a pane where omp starts on that sentence.

The fork works in the same directory as the original session, so edits made by both at once affect each other.

## Install

```sh
omp plugin install "git+https://github.com/oh-my-omp/omp-fork-points.git#release"
```
