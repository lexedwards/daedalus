const subagentLine = 'You are a subagent spawned by another session.\n';
const judges = new Set(['peer-reviewer', 'adversarial', 'security-analyst']);

export function keepJudgesNeutral(sessions) {
  return async (event) => {
    if (!event.prompt.text.startsWith(subagentLine)) return;
    const session = await sessions.get({ sessionID: event.sessionID });
    if (session.parentID && judges.has(session.agent)) {
      event.prompt.text = event.prompt.text.slice(subagentLine.length);
    }
  };
}
