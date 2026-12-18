// The two entry points plan-lib uses from the vendored marked build. The token
// shapes they return are described in plan-lib/markdown.ts.
import type { Block, Inline } from '../plan-lib/markdown.ts';

export declare const Lexer: {
  lex(src: string): Block[];
  lexInline(src: string): Inline[];
};
