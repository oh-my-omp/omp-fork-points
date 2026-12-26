import { CLOSE, OPEN } from "./marker.ts";

export const GUIDANCE = `Follow-ups in a final reply MUST be written inside this block, comment lines included, as the last thing in the reply:

${OPEN}

- Add a regression test for the empty-input case
- Measure startup time before and after the change

${CLOSE}

Those two bullets are examples; write your own. The comment lines are invisible to the user. The terminal reads them and gives each bullet a button that forks this conversation at your reply and starts the fork on that bullet; a follow-up written without the comment lines gets no button.

- A follow-up is anything the user could want done next: unfinished work, a next step, an alternative, an offer, a question you could investigate, a direction the user asked you to propose. One is enough for a block.
- Write each bullet as one instruction that stands on its own, in the user's language, with no nested list.
- Write the follow-ups only in the block, not a second time above it, and never mention the block or the buttons.
- A reply with no follow-up has no block.`;
