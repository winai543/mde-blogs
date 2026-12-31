import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { check, field } from "./posts.js";
import { matches, passwordHash } from "./members.js";

const token = () => randomBytes(24).toString("hex");
const owner = "owner";

function username(value) {
  const name = field(value, 64).toLowerCase();
  check(
    /^[a-z0-9][a-z0-9_.@-]{1,63}$/.test(name),
    "Use 2–64 letters, numbers or . _ @ - for the username",
  );
  return name;
}

export async function initializeStaff(db, config) {
  const store = db.staff;
  if (await store.get(owner)) return;
  const filename = join(config.dataDir, "admin-password");
  if (!process.env.ADMIN_PASSWORD && !existsSync(filename)) {
    writeFileSync(filename, token(), { mode: 0o600, flag: "wx" });
    console.log("Generated admin password in", filename);
  }
  const password =
    process.env.ADMIN_PASSWORD || readFileSync(filename, "utf8").trim();
  try {
    await store.add(
      owner,
      "admin",
      config.site.author,
      await passwordHash(password, undefined, 1),
      "admin",
      "active",
      1,
    );
  } catch (error) {
    if (!(await store.get(owner))) throw error;
  }
}

export function staffRoutes(app, { db, limit, cookie }) {
  const staff = db.staff;
  const REMEMBER_TTL = 30 * 86400000;
  const SESSION_TTL = 12 * 3600000;
  async function revoke(id) {
    await db.sessions.revoke("staff", id);
  }
  async function signIn(req, res, id, remember = true) {
    if (req.sid) await db.sessions.delete(req.sid);
    const key = token();
    const ttl = remember ? REMEMBER_TTL : SESSION_TTL;
    await db.sessions.create(key, "staff", id, ttl, remember);
    const options = remember ? { ...cookie, maxAge: ttl } : { ...cookie };
    res.cookie("blog", key, options).json({ ok: true });
  }
  app.post("/api/login", async (req, res) => {
    limit(req, "staff-login", 8);
    const candidate = await staff.login(
      username(req.body?.username ?? "admin"),
    );
    const valid = await matches(
      req.body?.password,
      candidate?.password_hash,
      1,
    );
    check(
      valid && candidate?.status === "active",
      "Incorrect username or password",
      401,
    );
    const remember = req.body?.remember !== false;
    await signIn(req, res, candidate.id, remember);
  });
  app.post("/api/logout", async (req, res) => {
    if (req.sid) await db.sessions.delete(req.sid);
    res.clearCookie("blog", cookie).json({ ok: true });
  });
  app.use("/api/admin", (req, res, next) => {
    check(req.staff, "Sign in required", 401);
    next();
  });
  app.post("/api/admin/password", async (req, res) => {
    limit(req, "staff-password", 8);
    const candidate = await staff.login(req.staff.username);
    check(
      await matches(req.body?.current, candidate?.password_hash, 1),
      "Current password is incorrect",
    );
    await staff.password(req.staff.id, await passwordHash(req.body?.password));
    await revoke(req.staff.id);
    await signIn(req, res, req.staff.id, req.staffRemember !== false);
  });
  app.get("/api/admin/writers", async (req, res) => {
    check(req.admin, "Administrator access required", 403);
    res.json(await staff.list());
  });
  app.post("/api/admin/writers", async (req, res) => {
    check(req.admin, "Administrator access required", 403);
    const login = username(req.body?.username);
    check(!(await staff.login(login)), "Username is already in use", 409);
    const id = token();
    try {
      await staff.add(
        id,
        login,
        field(req.body?.name, 90),
        await passwordHash(req.body?.password),
        "writer",
        "active",
        Number(req.body?.canPublish === true),
      );
    } catch (error) {
      if (await staff.login(login))
        check(false, "Username is already in use", 409);
      throw error;
    }
    res.status(201).json(await staff.get(id));
  });
  app.patch("/api/admin/writers/:id", async (req, res) => {
    check(req.admin, "Administrator access required", 403);
    const id = req.params.id;
    const current = await staff.get(id);
    check(current, "Writer not found", 404);
    check(
      id !== owner,
      "Use My password to manage the primary administrator password",
      403,
    );
    const { name, status, canPublish, password } = req.body ?? {};
    check(["active", "suspended"].includes(status), "Choose a valid status");
    await staff.update(
      id,
      field(name, 90),
      "writer",
      status,
      Number(canPublish === true),
      password ? await passwordHash(password) : null,
    );
    if (status === "suspended" || password) await revoke(id);
    res.json(await staff.get(id));
  });
}
