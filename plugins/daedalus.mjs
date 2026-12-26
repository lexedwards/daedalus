import { Plugin } from '@opencode/plugin';
import { readSkills } from './skills.mjs';
import { readAgents } from './agents.mjs';
import { keepActiveTask } from './compaction.mjs';
import { keepJudgesNeutral } from './neutral-prompt.mjs';

export default Plugin.define({
  id: 'daedalus',
  async setup(ctx) {
    const [skills, agents] = await Promise.all([readSkills(), readAgents()]);
    await ctx.skill.transform((editor) => {
      for (const skill of skills) {
        if (!editor.get(skill.id)) editor.add(skill);
      }
    });
    await ctx.agent.transform((editor) => {
      for (const agent of agents) {
        if (!editor.get(agent.id)) editor.update(agent.id, (draft) => Object.assign(draft, agent));
      }
    });
    await ctx.session.hook('compaction', keepActiveTask);
    await ctx.session.hook('prompt', keepJudgesNeutral(ctx.session));
  },
});
