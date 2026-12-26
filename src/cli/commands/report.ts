import { c, check, cross, dot } from "../ui";
import { formatDuration } from "../../engine/utils";
import path from "node:path";

/** Shared summary printer for sync + watch. */
export function printSummary(
  summary: import("../../engine/types").SyncSummary,
  rootDir: string,
  outputDir: string,
  built: boolean,
  showNextSteps = false
): void {
  const bits: string[] = [];
  if (summary.newNotes.length) bits.push(`${summary.newNotes.length} new`);
  if (summary.updatedNotes.length) bits.push(`${summary.updatedNotes.length} updated`);
  if (summary.removedNotes.length) bits.push(`${summary.removedNotes.length} removed`);
  if (summary.newCanvases.length) {
    bits.push(`${summary.newCanvases.length} new ${canvasNoun(summary.newCanvases.length)}`);
  }
  if (summary.updatedCanvases.length) {
    bits.push(`${summary.updatedCanvases.length} ${canvasNoun(summary.updatedCanvases.length)} updated`);
  }
  if (summary.removedCanvases.length) {
    bits.push(`${summary.removedCanvases.length} ${canvasNoun(summary.removedCanvases.length)} removed`);
  }

  if (summary.skippedUnsafe.length) {
    for (const p of summary.skippedUnsafe) {
      console.log(c.yellow(`  ! skipped unsafe symlink: ${p}`));
    }
  }

  if (summary.dryRun) {
    console.log("");
    console.log(
      c.bold(
        `  dry run — ${summary.totalNotes} notes and ${summary.totalCanvases} ${canvasNoun(summary.totalCanvases)} in vault`
      )
    );
    if (bits.length) console.log(`    ${c.dim(bits.join(", "))}`);
    for (const p of summary.newNotes.slice(0, 8)) console.log(`    ${dot(p)}`);
    if (summary.newNotes.length > 8) console.log(c.dim(`    … and ${summary.newNotes.length - 8} more new`));
    for (const p of summary.updatedNotes.slice(0, 8)) console.log(`    ${dot(`~ ${p}`)}`);
    for (const p of summary.removedNotes.slice(0, 8)) console.log(`    ${cross(p)}`);
    for (const p of summary.newCanvases.slice(0, 8)) console.log(`    ${dot(p)}`);
    for (const p of summary.updatedCanvases.slice(0, 8)) console.log(`    ${dot(`~ ${p}`)}`);
    for (const p of summary.removedCanvases.slice(0, 8)) console.log(`    ${cross(p)}`);
    console.log(c.dim(`  no files were written (${formatDuration(summary.durationMs)})`));
    console.log("");
    return;
  }

  const assetBits: string[] = [];
  if (summary.updatedAssets.length) assetBits.push(`${summary.updatedAssets.length} asset(s) updated`);
  if (summary.removedAssets.length) assetBits.push(`${summary.removedAssets.length} asset(s) removed`);

  console.log("");
  if (built) {
    console.log(
      check(
        `Sync complete — ${summary.totalNotes} note(s) and ${summary.totalCanvases} ${canvasNoun(summary.totalCanvases)} in ${formatDuration(summary.durationMs)} (0 failures)`
      )
    );
    if (bits.length) console.log(`  ${dot(bits.join(", "))}`);
    for (const p of [...summary.newNotes, ...summary.updatedNotes].slice(0, 8)) {
      console.log(`  ${dot(p)}`);
    }
    if (summary.newNotes.length + summary.updatedNotes.length > 8) {
      const extra = summary.newNotes.length + summary.updatedNotes.length - 8;
      console.log(c.dim(`  … and ${extra} more`));
    }
    for (const p of summary.removedNotes.slice(0, 5)) console.log(`  ${cross(p)}`);
    if (summary.removedNotes.length > 5) {
      console.log(c.dim(`  … and ${summary.removedNotes.length - 5} more removed`));
    }
    for (const p of [...summary.newCanvases, ...summary.updatedCanvases].slice(0, 8)) {
      console.log(`  ${dot(p)}`);
    }
    for (const p of summary.removedCanvases.slice(0, 5)) console.log(`  ${cross(p)}`);
    if (assetBits.length) console.log(`  ${dot(assetBits.join(", "))}`);
    console.log(`  ${dot(`output: ${outputDir}`)}`);
  } else {
    console.log(check(`Already up to date — nothing to do (${formatDuration(summary.durationMs)}, 0 failures)`));
    console.log(`  ${dot(`output: ${outputDir}`)}`);
  }
  if (showNextSteps) {
    const relativeOutput = path.relative(rootDir, outputDir) || ".";
    console.log(`  ${dot(`preview locally: npx serve ${JSON.stringify(relativeOutput)}`)}`);
  }
  console.log("");
}

function canvasNoun(count: number): string {
  return count === 1 ? "canvas file" : "canvas files";
}
