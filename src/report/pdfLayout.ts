import type { jsPDF } from 'jspdf';

export const PAGE = { width: 210, height: 297, left: 15, top: 24, inner: 180, bottom: 271 };
export const INK = '#1c2623';
export const SECONDARY = '#4c5c58';
export const ACCENT = '#245b51';
export const RULE = '#b7c3bf';
export const PAPER = '#f1f5f3';
export const CHAPTER_FONT = 'NotoSans';

export interface TextStyle {
  size?: number;
  bold?: boolean;
  color?: string;
  align?: 'left' | 'center' | 'right';
  angle?: number;
}

export interface Column {
  label: string;
  width: number;
  align?: 'left' | 'right';
}

interface TableOptions {
  title?: string;
  empty?: string;
  cellFill?: (row: number, column: number) => string | undefined;
  cellLink?: (row: number, column: number) => string | undefined;
}

// Das eingebettete Noto Sans enthält diese mathematischen Glyphen nicht.
function printable(value: string) {
  return value.replaceAll('≥', 'mindestens ').replaceAll('≤', 'höchstens ')
    .replaceAll('→', 'zu').replaceAll('≈', 'ca.').replaceAll('−', '-')
    .replace(/ {2,}/g, ' ');
}

export class ReportLayout {
  y = PAGE.top;
  private section = '';

  constructor(
    readonly pdf: jsPDF,
    readonly projectName: string,
    private readonly date: string,
    private readonly author?: string,
  ) {}

  private font(style: TextStyle) {
    this.pdf.setFont(CHAPTER_FONT, style.bold ? 'bold' : 'normal');
    this.pdf.setFontSize(style.size ?? 10);
    this.pdf.setTextColor(style.color ?? INK);
  }

  text(value: string, x: number, y: number, style: TextStyle = {}) {
    this.font(style);
    this.pdf.text(printable(value), x, y, { align: style.align, angle: style.angle, baseline: 'top' });
  }

  wrap(value: string, width: number, style: TextStyle = {}): string[] {
    this.font(style);
    return this.pdf.splitTextToSize(printable(value).trim() || ' ', width) as string[];
  }

  fitted(value: string, width: number, style: TextStyle = {}): string {
    this.font(style);
    const singleLine = printable(value).replace(/\s+/g, ' ').trim();
    if (this.pdf.getTextWidth(singleLine) <= width) return singleLine;
    const characters = Array.from(singleLine);
    const head = this.wrap(singleLine, width, style)[0];
    characters.length = Array.from(head).length;
    while (characters.length && this.pdf.getTextWidth(characters.join('') + '…') > width) characters.pop();
    return characters.join('').trimEnd() + '…';
  }

  block(value: string, x: number, y: number, width: number, style: TextStyle = {}, limit = Infinity) {
    const lines = this.wrap(value, width, style);
    const display = lines.length > limit
      ? [...lines.slice(0, limit - 1), this.fitted(lines.slice(limit - 1).join(' '), width, style)]
      : lines;
    const lineHeight = (style.size ?? 10) * 0.45;
    display.forEach((line, index) => this.text(line, x, y + index * lineHeight, style));
    return y + display.length * lineHeight;
  }

  line(x1: number, y1: number, x2: number, y2: number, color = RULE, width = 0.22) {
    this.pdf.setDrawColor(color).setLineWidth(width).line(x1, y1, x2, y2);
  }

  fill(x: number, y: number, width: number, height: number, color: string) {
    this.pdf.setFillColor(color).rect(x, y, width, height, 'F');
  }

  heading(title: string, size = 21) {
    const style = { size, bold: true };
    const lineHeight = size * 0.47;
    for (const line of this.wrap(title, PAGE.inner, style)) {
      this.space(lineHeight);
      this.text(line, PAGE.left, this.y, style);
      this.y += lineHeight;
    }
    this.y += 3;
  }

  paragraph(value: string, style: TextStyle = {}, width = PAGE.inner, x = PAGE.left) {
    const lineHeight = (style.size ?? 10) * 0.45;
    for (const line of this.wrap(value, width, style)) {
      this.space(lineHeight);
      this.text(line, x, this.y, style);
      this.y += lineHeight;
    }
    this.y += 2.5;
  }

  start(section: string, title?: string, subtitle?: string) {
    this.section = section;
    this.y = PAGE.top;
    this.line(PAGE.left, 20, PAGE.width - PAGE.left, 20);
    this.text('kubiqo', PAGE.left, 12.5, { size: 11, bold: true, color: ACCENT });
    const style = { size: 8.5, color: SECONDARY };
    if (section && !title) this.text(this.fitted(section, 115, style), PAGE.width - PAGE.left, 14, { ...style, align: 'right' });
    if (title) this.heading(title);
    if (subtitle) this.paragraph(subtitle, { color: SECONDARY });
  }

  chapter(title: string, subtitle?: string) {
    this.pdf.addPage();
    this.pdf.outline.add(null, title, { pageNumber: this.pdf.getNumberOfPages() });
    this.start(title, title, subtitle);
  }

  private continued() {
    this.pdf.addPage();
    this.start(this.section);
  }

  space(height: number) {
    if (this.y + height > PAGE.bottom) this.continued();
  }

  table(columns: readonly Column[], rows: readonly (readonly string[])[], options: TableOptions = {}) {
    if (!rows.length) {
      if (options.empty) this.paragraph(options.empty, { color: SECONDARY });
      return;
    }
    const padding = 1.65;
    const lineHeight = 3.8;
    const body = { size: 8.6 };
    const head = { size: 8.3, bold: true, color: ACCENT };
    const header = columns.map((column) => {
      const width = column.width - padding * 2;
      const lines = this.wrap(column.label, width, head);
      return lines.length <= 4 ? lines : [...lines.slice(0, 3), this.fitted(lines.slice(3).join(' '), width, head)];
    });
    const headerHeight = Math.max(...header.map((lines) => lines.length)) * lineHeight + padding * 2;
    const tableWidth = columns.reduce((width, column) => width + column.width, 0);
    const measured = rows.map((row) => {
      const cells = columns.map((column, j) => this.wrap(row[j] ?? '', column.width - padding * 2, body));
      const lineCount = Math.max(...cells.map((lines) => lines.length));
      return { cells, lineCount, height: lineCount * lineHeight + padding * 2 };
    });
    const freshCapacity = PAGE.bottom - PAGE.top - headerHeight;
    const title = options.title;
    const titleHeight = title ? this.wrap(title, tableWidth, { size: 12.8, bold: true }).length * 5.76 + 3 : 0;
    const drawTitle = (continuation = false) => {
      if (!title) return;
      this.y = this.block(continuation ? `${title} · Fortsetzung` : title, PAGE.left, this.y, tableWidth, { size: 12.8, bold: true }) + 3;
    };

    const draw = (cells: string[][], style: TextStyle, height: number, fill?: string, row?: number) => {
      if (fill) this.fill(PAGE.left, this.y, tableWidth, height, fill);
      let x = PAGE.left;
      columns.forEach(({ width, align }, i) => {
        const background = row === undefined ? undefined : options.cellFill?.(row, i);
        if (background) this.fill(x, this.y, width, height, background);
        const textX = align === 'right' ? x + width - padding : x + padding;
        const url = row === undefined ? undefined : options.cellLink?.(row, i);
        cells[i].forEach((line, j) => this.text(line, textX, this.y + padding + j * lineHeight, { ...style, align, color: url ? ACCENT : style.color }));
        if (url && cells[i].length) this.pdf.link(x, this.y, width, height, { url });
        x += width;
      });
      this.y += height;
      this.line(PAGE.left, this.y, PAGE.left + tableWidth, this.y);
    };

    const newPage = () => {
      this.continued();
      drawTitle(true);
      draw(header, head, headerHeight, PAPER);
    };

    const openingRows = measured.slice(0, 2).reduce((sum, row) => sum + row.height, 0);
    this.space(titleHeight + headerHeight + Math.min(openingRows, freshCapacity / 2));
    drawTitle();
    draw(header, head, headerHeight, PAPER);
    measured.forEach(({ cells, lineCount: rowLines, height }, i) => {
      // Zwei letzte kurze Zeilen gemeinsam umbrechen, damit keine Einzelzeile eine Folgeseite füllt.
      if (i === measured.length - 2) {
        const remainingHeight = height + measured[i + 1].height;
        if (remainingHeight > PAGE.bottom - this.y && remainingHeight < freshCapacity - titleHeight - 8) newPage();
      }
      for (let offset = 0; offset < rowLines;) {
        let availableLines = Math.floor((PAGE.bottom - this.y - padding * 2) / lineHeight);
        const remaining = rowLines - offset;
        const fitsOnFreshPage = remaining * lineHeight + padding * 2 < freshCapacity - titleHeight - 8;
        if (availableLines <= 0 || (remaining > availableLines && fitsOnFreshPage)) {
          newPage();
          availableLines = Math.floor((PAGE.bottom - this.y - padding * 2) / lineHeight);
        }
        const count = Math.min(remaining, availableLines);
        draw(cells.map((lines) => lines.slice(offset, offset + count)), body, count * lineHeight + padding * 2, i % 2 ? '#f8faf9' : undefined, i);
        offset += count;
      }
    });
    this.y += 7;
  }

  image(data: string, x: number, y: number, width: number, height: number) {
    const { width: pixelsX, height: pixelsY } = this.pdf.getImageProperties(data);
    const scale = Math.min(width / pixelsX, height / pixelsY);
    const renderedWidth = pixelsX * scale;
    const renderedHeight = pixelsY * scale;
    this.fill(x, y, width, height, PAPER);
    this.pdf.addImage(data, 'JPEG', x + (width - renderedWidth) / 2, y + (height - renderedHeight) / 2, renderedWidth, renderedHeight);
  }

  footers() {
    const pages = this.pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      this.pdf.setPage(i);
      this.line(PAGE.left, 276, PAGE.width - PAGE.left, 276);
      const style = { size: 8.2, color: SECONDARY };
      this.text(this.fitted([this.projectName, this.date, this.author].filter(Boolean).join(' · '), 148, style), PAGE.left, 280, style);
      this.text(`${i} / ${pages}`, PAGE.width - PAGE.left, 280, { ...style, align: 'right' });
    }
  }
}
