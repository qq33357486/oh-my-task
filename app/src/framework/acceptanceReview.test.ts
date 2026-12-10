import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toLf } from './manifest';

// 测试在 app/ 下跑，仓库根是它的上一级。
const repoRoot = join(process.cwd(), '..');
const disk = (path: string) => toLf(readFileSync(join(repoRoot, path), 'utf8'));

const AGENTS = '.omt/AGENTS.md';
const WORKFLOW = '.omt/工作流/默认工作流.md';

/**
 * 期望的文字抄自任务夹 static-independent-acceptance 的 design.md「文字定稿」（2026-12-10）。
 * 故意在这里另抄一份，不从 design.md 读：规则文件改了字、这里没跟着改，测试就红，
 * 改的人必须回任务夹把定稿一起改。
 */
const EXPECTED = {
  workflowTerm:
    '| 独立验收 | 新开的 AI 对做的 AI 的改动做的静态评审：读改动、测试和测试记录，对照任务夹核；不跑测试，不用工具验 |',
  workflowTest:
    '3. **测**（AI）：按任务夹里的验收场景测。要跑的都在这一步跑完：自动测试，和自动测不了、要用工具验的那些。测完把测试记录写进任务夹：在哪个提交上、跑了什么、结果是什么，每条验收场景对到哪几条测试；用工具验的，步骤、量到的数和截图也记上。独立验收和人类验收只读这份记录，不再重跑。',
  workflowReview:
    '4. **独立验收**（新开的 AI）：静态评审，不重跑。读做的 AI 的改动、测试和测试记录，对照任务夹的需求和验收场景、项目规则，核三样：改动做对了没有、做全了没有，有没有做任务夹里没有的事；每条验收场景对上的测试，读下来是不是真的在验这条场景说的那件事；记录和代码对不对得上。不跑测试，不用工具验。读下来认为哪条测试测不到点上的，记成不通过，写明是哪一处。只看代码判不了的，不自己跑：列出来交回「测」，由做的 AI 跑了补进记录，这不算独立验收不过。结论和依据写进任务夹的「独立验收的记录」。',
  workflowMust: '10. 测试都由做的 AI 跑，用工具验的也算。独立验收只做静态评审，不重跑；人类验收时 AI 也不重跑。',
  // 「常见错误」整行钉住：「修正」那一格是告诉它该怎么做，只钉「现象」那一格，改坏了修正也红不了。
  workflowPitfall:
    '| 独立验收把做的 AI 跑过的测试又跑了一遍 | 独立验收只做静态评审：读改动、测试和记录。要跑的交回「测」，由做的 AI 跑 |',
  agentsVerify:
    '- 「OpenSpec 提示 review or verify before archiving」（待办全勾完时出现）：不等于再验一遍。独立验收已经通过、之后代码没再动的，直接交人类验收。',
};

/** 整行比对之外再逐句找一遍：哪一句没对上，报错里能直接看到是哪一句。 */
const WORKFLOW_PHRASES = [
  '能自动测的先自动测',
  '自动测不了的，由做的 AI 用工具验，步骤和结果记进任务夹',
  '这两样都做不到的留给人亲手验',
  'AI 这时不重跑测试，把「做」的汇报和独立验收的记录交给人',
];

/** 旧做法的说法，不许再出现：验收用例不再有「由新开的 AI 用工具验」这一档。 */
const WORKFLOW_ABSENT = ['由新开的 AI 用工具验'];

const lineStarting = (text: string, prefix: string) => text.split('\n').find((line) => line.startsWith(prefix));

describe('独立验收怎么做（规则文档里的文字）', () => {
  it('默认工作流名词表「独立验收」那一行和定稿逐字相同', () => {
    expect(lineStarting(disk(WORKFLOW), '| 独立验收 |')).toBe(EXPECTED.workflowTerm);
  });

  it('默认工作流「测」那一步和定稿逐字相同', () => {
    expect(lineStarting(disk(WORKFLOW), '3. **测**')).toBe(EXPECTED.workflowTest);
  });

  it('默认工作流「独立验收」那一步和定稿逐字相同', () => {
    expect(lineStarting(disk(WORKFLOW), '4. **独立验收**')).toBe(EXPECTED.workflowReview);
  });

  it('默认工作流「强制」第 10 条和定稿逐字相同', () => {
    expect(lineStarting(disk(WORKFLOW), '10. ')).toBe(EXPECTED.workflowMust);
  });

  it('默认工作流「常见错误」里那一行和定稿逐字相同', () => {
    expect(lineStarting(disk(WORKFLOW), '| 独立验收把做的 AI 跑过的测试又跑了一遍 |')).toBe(EXPECTED.workflowPitfall);
  });

  it('.omt/AGENTS.md「review or verify」那一条和定稿逐字相同', () => {
    expect(lineStarting(disk(AGENTS), '- 「OpenSpec 提示 review or verify before archiving」')).toBe(EXPECTED.agentsVerify);
  });

  it.each(WORKFLOW_PHRASES)('默认工作流里有「%s」', (phrase) => {
    expect(disk(WORKFLOW), `缺的是这一句：${phrase}`).toContain(phrase);
  });

  it.each(WORKFLOW_ABSENT)('默认工作流里找不到「%s」', (phrase) => {
    expect(disk(WORKFLOW), `不该再出现：${phrase}`).not.toContain(phrase);
  });
});
