import { CAPTURED_AT, quotes } from "@creator-perps/core";

const rows = quotes(Date.parse(CAPTURED_AT));
console.log("ticker\tindex\tmark\tquality\thandle");
for (const row of rows) {
  const mark = (Number(row.markScaled) / 1e6).toFixed(1);
  console.log(`${row.creator.ticker}\t${row.index.toFixed(1)}\t${mark}\t${row.creator.dataQuality}\t@${row.creator.handle}`);
}
