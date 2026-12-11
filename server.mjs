import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { parse } from "node:url";
import next from "next";

if (!process.env.PBANC_BOOT) {
  process.env.PBANC_BOOT = randomBytes(24).toString("hex");
}

const port = Number(process.env.PORT) || 3000;
const app = next({ dev: false, hostname: "0.0.0.0", port });
const handle = app.getRequestHandler();

await app.prepare();

createServer((req, res) => {
  const parsed = parse(req.url ?? "/", true);
  void handle(req, res, parsed);
}).listen(port, "0.0.0.0", () => {
  void fetch(`http://127.0.0.1:${port}/api/settings`, {
    headers: { "x-pbanc-boot": process.env.PBANC_BOOT ?? "" },
  }).catch(() => {
    /* 프로세스 기동 시 서버 배치를 켭니다. */
  });
});
