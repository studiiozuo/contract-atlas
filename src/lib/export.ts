import "server-only";
import { Document, HeadingLevel, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType } from "docx";
import ExcelJS from "exceljs";
import type { Opportunity } from "./types";
import { buildFinancialModel } from "./engine/financial";

function runs(text: string): TextRun[] {
  // **bold** support; everything else plain.
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((t) => (t.startsWith("**") ? new TextRun({ text: t.slice(2, -2), bold: true }) : new TextRun(t)));
}

export async function markdownToDocx(title: string, md: string): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [new Paragraph({ text: title, heading: HeadingLevel.TITLE })];
  const lines = md.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\|.*\|$/.test(line.trim())) {
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
        const cells = lines[i].trim().slice(1, -1).split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      i--;
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: rows.map((r, ri) => new TableRow({ children: r.map((c) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: c, bold: ri === 0 })] })] })) })),
        }),
      );
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      children.push(new Paragraph({ text: h[2], heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][h[1].length - 1] }));
      continue;
    }
    const b = line.match(/^\s*[-*]\s+(.*)$/);
    if (b) {
      children.push(new Paragraph({ children: runs(b[1]), bullet: { level: 0 } }));
      continue;
    }
    const n = line.match(/^\s*\d+\.\s+(.*)$/);
    if (n) {
      children.push(new Paragraph({ children: runs(n[1]), bullet: { level: 0 } }));
      continue;
    }
    children.push(new Paragraph({ children: runs(line) }));
  }
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

export async function complianceXlsx(opp: Opportunity): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Contract Atlas";
  const ws = wb.addWorksheet("Compliance matrix");
  ws.columns = [
    { header: "#", key: "n", width: 5 },
    { header: "Requirement", key: "text", width: 70 },
    { header: "Mandatory", key: "m", width: 11 },
    { header: "Category", key: "cat", width: 16 },
    { header: "Status", key: "status", width: 20 },
    { header: "Note", key: "note", width: 40 },
    { header: "Section", key: "sec", width: 16 },
    { header: "Quote", key: "quote", width: 60 },
    { header: "Quote verified", key: "qv", width: 14 },
  ];
  opp.requirements.forEach((r, i) =>
    ws.addRow({ n: i + 1, text: r.text, m: r.mandatory ? "Yes" : "No", cat: r.category, status: r.compliance, note: r.complianceNote ?? "", sec: r.citation?.section ?? "", quote: r.citation?.quote ?? "", qv: r.citation?.quoteVerified ? "Yes" : "No" }),
  );
  ws.getRow(1).font = { bold: true };
  const fin = buildFinancialModel(opp.financial, opp.publishedValue);
  const ps = wb.addWorksheet("Pricing & cash flow");
  ps.addRows([
    ["Revenue", fin.revenue, fin.revenueBasis],
    ["Material cost", fin.materialCost, opp.financial.supplierQuoteVerified ? "verified quote" : "estimate"],
    ["Labor", fin.laborCost],
    ["Transport", fin.transportCost],
    ["Insurance", fin.insuranceCost],
    ["Bonding", fin.bondingCost],
    ["Compliance", fin.complianceCost],
    ["Admin", fin.adminCost],
    ["Contingency", fin.contingency],
    ["Financing", fin.financingCost],
    ["Contribution profit", fin.contributionProfit],
    ["Peak working capital", fin.peakWorkingCapital],
    [],
    ["Month", "Inflow", "Outflow", "Net", "Cumulative"],
    ...fin.cashFlow.map((c) => [c.month, c.inflow, c.outflow, c.net, c.cumulative]),
  ]);
  ps.getColumn(1).width = 24;
  ps.getColumn(2).numFmt = "$#,##0";
  return Buffer.from(await wb.xlsx.writeBuffer());
}
