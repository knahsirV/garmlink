// Markdown -> tokens. The tokens ARE the intermediate representation: both the
// derivation layer (plan.ts) and the renderer (render/blocks.js) read
// them, so neither has to reconstruct from HTML what the parser already knew.
//
// Parsing is marked's; the only thing added here is the plan's own callout rule.
import { Lexer } from '../vendor/marked.esm.js';

// The token shapes marked produces that the plan's readers look at. Anything
// else is carried along untouched.
export interface Inline { type: string; raw?: string; text?: string; tokens?: Inline[] }
export interface Cell { text?: string; tokens: Inline[] }
export interface ListItem { text?: string; tokens: Inline[] }
export interface Table { type: 'table'; raw?: string; header: Cell[]; rows: Cell[][] }
export interface List { type: 'list'; raw?: string; ordered?: boolean; start?: number | ''; items: ListItem[] }
export interface Heading { type: 'heading'; raw?: string; depth: number; text?: string; tokens: Inline[] }
export interface Paragraph { type: 'paragraph'; raw?: string; text: string; tokens: Inline[] }
export interface Callout { type: 'callout'; raw?: string; label: Inline[]; tokens: Inline[] }
export interface OtherBlock { type: 'space' | 'code' | 'hr' | 'blockquote' | 'html' | 'def' | 'text'; raw?: string; text?: string; tokens?: Inline[] }
export type Block = Table | List | Heading | Paragraph | OtherBlock;
export type Token = Block | Callout;

// "**Label:** body" reads as an annotation on the surrounding section. A label
// with no body is a lead-in for the list or table that follows and stays a
// plain paragraph.
const CALLOUT = /^\*\*(.+?):\*\*\s*(.*)$/;

export function tokenize(md: string): Token[] {
  return markCallouts(Lexer.lex(md.replace(/\r\n/g, '\n')));
}

// Paragraphs wrap at the source's line width, and a callout's body regularly
// runs past it. Match on the unwrapped text, the way the old line-joining
// parser did, or a two-line callout stops being recognised.
function unwrap(text: string): string {
  return text.replace(/\n/g, ' ');
}

export function markCallouts(tokens: Block[]): Token[] {
  return tokens.map((token): Token => {
    if (token.type !== 'paragraph') return token;
    const m = unwrap(token.text).match(CALLOUT);
    if (!m || !m[2].trim()) return token;
    return {
      type: 'callout',
      raw: token.raw,
      label: Lexer.lexInline(m[1]),
      tokens: Lexer.lexInline(m[2])
    };
  });
}

// The visible text of an inline token run, with the markup removed — what the
// reader sees, and so what column widths and every text match must measure.
// Links and raw HTML are deliberately reduced to their text: the plan is plain
// markdown by contract, and this is where that stays true.
export function plainText(tokens: readonly Inline[] | null | undefined): string {
  if (!tokens) return '';
  return tokens.map(token => {
    switch (token.type) {
      // A block-level text token (a list item's body) carries its own inline
      // tokens; an inline one is already plain.
      case 'text':
        return token.tokens ? plainText(token.tokens) : token.text || '';
      case 'codespan':
      case 'escape':
      case 'html':
        return token.text || '';
      case 'strong':
      case 'em':
      case 'del':
      case 'link':
        return plainText(token.tokens);
      case 'br':
        return ' ';
      default:
        return token.text || '';
    }
  }).join('');
}

// A table cell's own text, markup removed.
export const cellText = (cell: Cell): string => plainText(cell.tokens).trim();

// Header names, lowercased — every lookup in plan.ts is by name, never by
// position, so a column added after Note cannot silently shift a reader.
export const tableHeaders = (table: Table): string[] => table.header.map(c => cellText(c).toLowerCase());

export const rowCells = (row: Cell[]): string[] => row.map(cellText);
