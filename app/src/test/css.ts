import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 进了项目以后的那一份样式表，从磁盘上读原文（测试环境不处理样式）。
 * 这里是把样式原文拆开来、拿去页面上对的几个小工具。
 */
export const INDEX_CSS = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8');

/** 去掉注释的：一条一条数规则的时候，不让注释里的花括号和分号捣乱。 */
export function plainCss(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** 一条规则：包着它的条件（最外面那层在前）、它自己的选择器、花括号里的声明。 */
export interface CssRule {
  conditions: string[];
  selector: string;
  /** 花括号里的，换行压成空格 */
  body: string;
}

/**
 * 把样式表拆成一条条规则。`@media` 这类只有条件的，条件记在包在它里面的规则上。
 * 给了 motion 就只留这种设置下生效的：条件里只认 prefers-reduced-motion 这一种，
 * 别的条件（窗口多宽之类）测试里排不了版，都当它成立。
 */
export function rulesOf(css: string, motion?: 'reduce' | 'no-preference'): CssRule[] {
  const plain = plainCss(css);
  const out: CssRule[] = [];
  const conditions: string[] = [];
  let headFrom = 0;
  let bodyFrom = 0;
  for (let i = 0; i < plain.length; i++) {
    const ch = plain[i];
    if (ch === '{') {
      conditions.push(plain.slice(headFrom, i).trim());
      headFrom = i + 1;
      bodyFrom = i + 1;
    } else if (ch === '}') {
      const head = conditions.pop();
      if (head === undefined) throw new Error('样式表里多了一个右花括号');
      // @media 自己没有声明，只有包在它里面的规则才有
      if (!head.startsWith('@') && (motion === undefined || conditions.every((cond) => !cond.includes('prefers-reduced-motion') || cond.includes(`prefers-reduced-motion: ${motion}`)))) {
        // 条件要抄一份：conditions 这个数组接下来还要接着用
        out.push({ conditions: [...conditions], selector: head.replace(/\s+/g, ' ').trim(), body: plain.slice(bodyFrom, i).replace(/\s+/g, ' ').trim() });
      }
      headFrom = i + 1;
    } else if (ch === ';' && conditions.length === 0) {
      // 最外面自己结尾的语句（@import 这样的）
      headFrom = i + 1;
    }
  }
  return out;
}

/** 一条规则里用逗号分开的几个选择器。括号里的逗号（`:where(甲, 乙)`）不算。 */
export function splitSelectors(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      out.push(selector.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(selector.slice(from).trim());
  return out.map((one) => one.replace(/\s+/g, ' '));
}

/** 测试里摆不出来的几种状态。 */
const STATES = new Set(['hover', 'active']);

/**
 * 去掉「悬停」「按下」这几种测试里摆不出来的状态，其余原样留着：
 * 拿去页面上对，这条规则选中的东西到底有没有。括号里的也照样去。
 */
export function withoutStates(selector: string): string {
  let out = '';
  for (let i = 0; i < selector.length; i++) {
    if (selector[i] !== ':') {
      out += selector[i];
      continue;
    }
    const match = /^:([a-zA-Z-]+)/.exec(selector.slice(i));
    // 单个冒号后面不是名字（比如 ::before 的头一个）：原样留着
    if (!match) {
      out += selector[i];
      continue;
    }
    const name = match[1];
    const afterName = i + match[0].length;
    let end = afterName;
    let inner = '';
    if (selector[afterName] === '(') {
      let depth = 1;
      const from = afterName + 1;
      end = from;
      while (depth > 0) {
        const ch = selector[end++];
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      inner = selector.slice(from, end - 1);
    }
    if (!STATES.has(name)) out += selector.slice(i, afterName) + (inner ? `(${withoutStates(inner)})` : '');
    i = end - 1;
  }
  return out;
}
