import { callText, parseCallLog } from "../src/lib/calllog.ts";

const samples = {
  "A: date/type/duration seconds/name/number":
    'Date,Type,Duration,Name,Number\n2026-12-09 14:05:11,Incoming,185,"Aryan Sir",+919810000001\n2026-12-09 18:30:00,Outgoing,742,"Aryan Sir",+919810000001\n2026-12-10 09:12:00,Missed,0,,+919810000002\n',
  "B: Android export, dd/mm/yyyy, I/O/M, mm:ss and h:mm:ss, separate time column, quoted comma":
    'Contact Name;Phone Number;Call Type;Date;Time;Call Duration\nAryan Sir;9810000001;I;11/12/2026;10:30;3:05\n"Sharma, Ravi";9810000003;O;12/12/2026;4:15 pm;1:02:03\nAryan Sir;9810000001;M;13/12/2026;08:00;0:00\n',
  "C: header names differ, epoch ms, quoted quotes":
    'name,number,direction,datetime,duration\n"Kanha ""KA"" Agrawal",9810000004,outgoing,1796978400000,95\n',
};
for (const [label, csv] of Object.entries(samples)) {
  const r = parseCallLog(csv);
  console.log(`\n${label}\ncolumns:`, JSON.stringify(r.columns), "skipped:", r.skipped);
  for (const row of r.rows) console.log(" ", JSON.stringify(row), "->", callText(row.direction, row.durationSec));
}
