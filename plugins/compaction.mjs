export const activeTaskInstruction = [
  'If the conversation is working on a tracked item, such as an issue, ticket, or task file,',
  'keep a short "Active work" section in the summary with: the active tracked item and its tracker,',
  'its current stage, where its definition of done is recorded, its delivery gate,',
  'and any other items started or handed off in this conversation with their state.',
  'Tell the continuing agent to re-read the active tracked item before its next write,',
  'because the summary is not its current state.',
].join(' ');

export function keepActiveTask(compaction) {
  compaction.system.push({ type: 'text', text: activeTaskInstruction });
}
