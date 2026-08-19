// dsh-json-csv — CSV ↔ JSON 转换（DeepSeek Harness）。
// JSON 对象数组 ↔ CSV 互转，支持表头与引号转义。纯 Node。
import { defineTool } from "@deepseek-ai/dsh-tools";

const name = "CSV 转换";
const inject = ["tools"];

function esc(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function toCsv(arr) {
  if (!Array.isArray(arr) || arr.length === 0) throw new Error("data 应为非空对象数组");
  const headers = Object.keys(arr[0]);
  const lines = [headers.join(",")];
  for (const row of arr) lines.push(headers.map((h) => esc(row[h])).join(","));
  return lines.join("\n");
}

function parseCsv(text, hasHeader = true) {
  const rows = [];
  let cur = "", row = [], inQ = false;
  const chars = String(text);
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (inQ) {
      if (c === '"') {
        if (chars[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && chars[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); if (row.some((x) => x !== "")) rows.push(row); }
  if (!hasHeader || rows.length === 0) return rows;
  const headers = rows[0];
  return rows.slice(1).map((r) => {
    const o = {};
    headers.forEach((h, idx) => { o[h] = r[idx] ?? ""; });
    return o;
  });
}

async function apply(ctx, _config) {
  ctx.tools.register(defineTool({
    name: "json_to_csv",
    description:
      "把 JSON 对象数组转换为 CSV 文本（首行为表头，字段自动转义）。`data` 传对象数组。",
    parameters: {
      data: { type: "array", items: { type: "json" }, required: true, description: "对象数组。" },
    },
    output: {
      schema: { type: "object", additionalProperties: false, properties: { csv: { type: "string", required: true }, rows: { type: "integer", required: true } } },
      render: (_args, value) => [{ type: "text", text: value.csv.slice(0, 3000) }],
    },
    execute: async (args) => ({ csv: toCsv(args.data), rows: args.data.length }),
  }));

  ctx.tools.register(defineTool({
    name: "csv_to_json",
    description:
      "把 CSV 文本解析为 JSON 对象数组（首行为表头）。`text` 传 CSV；`hasHeader` 默认 true。",
    parameters: {
      text: { type: "string", required: true, description: "CSV 文本。" },
      hasHeader: { type: "boolean", description: "首行是否为表头，默认 true。" },
    },
    output: {
      schema: { type: "object", additionalProperties: false, properties: { json: { type: "array", items: { type: "json" }, required: true }, rows: { type: "integer", required: true } } },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value.json).slice(0, 3000) }],
    },
    execute: async (args) => {
      const json = parseCsv(args.text, args.hasHeader !== false);
      return { json, rows: json.length };
    },
  }));
}

export { apply, inject, name };
