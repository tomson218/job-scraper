// Konwencja projektu: importy tylko przez alias "@/..." (nie "./x" ani "../x") – łatwiej przenosić pliki
// i od razu widać, z którego feature'a coś pochodzi.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..");
const RELATIVE_IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*["']\.{1,2}\//;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(e.name) ? [path] : [];
  });
}

describe("konwencje importów", () => {
  it("w src/ nie ma importów względnych – tylko alias @/", () => {
    const offenders = sourceFiles(SRC).flatMap((file) =>
      readFileSync(file, "utf-8").split("\n").flatMap((line, i) =>
        RELATIVE_IMPORT.test(line) ? [`${relative(SRC, file)}:${i + 1}  ${line.trim()}`] : []));
    expect(offenders, "zamień na import z \"@/...\"").toEqual([]);
  });
});
