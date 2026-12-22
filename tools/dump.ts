// run bot until given minute then dump state summary
process.argv.push("--quiet");
const minute = Number(process.env.MIN ?? 15);
(globalThis as any).__STOP_AT = minute * 600;
await import("./bot");
