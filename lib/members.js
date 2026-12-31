import express from "express";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { check, field } from "./posts.js";

const derive = promisify(scrypt);
const token = () => randomBytes(24).toString("hex");

function email(value) {
  const normalized = field(value, 254).toLowerCase();
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized),
    "Enter a valid email address",
  );
  return normalized;
}

export async function passwordHash(password, salt = token(), minimum = 8) {
  check(
    typeof password === "string" &&
      password.length >= minimum &&
      password.length <= 128,
    "Use a password between 8 and 128 characters",
  );
  const key = await derive(password, salt, 64);
  return salt + ":" + key.toString("hex");
}

export async function matches(password, saved, minimum = 8) {
  if (
    typeof password !== "string" ||
    password.length < minimum ||
    password.length > 128
  )
    return false;
  const [salt, key] = saved?.split(":") || ["missing-account", "0".repeat(128)];
  return timingSafeEqual(
    await derive(password, salt, 64),
    Buffer.from(key, "hex"),
  );
}

export function memberRoutes(app, { db, config, cookie, limit, image }) {
  const members = db.members;
  const REMEMBER_TTL = 30 * 86400000;
  const SESSION_TTL = 12 * 3600000;
  async function signIn(req, res, member, remember = true) {
    if (req.memberToken) await db.sessions.delete(req.memberToken);
    const id = token();
    const ttl = remember ? REMEMBER_TTL : SESSION_TTL;
    await db.sessions.create(id, "member", member.id, ttl, remember);
    const options = remember ? { ...cookie, maxAge: ttl } : { ...cookie };
    res.cookie("member", id, options).json(member);
  }
  async function revoke(memberId) {
    await db.sessions.revoke("member", memberId);
  }
  app.post("/api/account/register", async (req, res) => {
    check(config.members.registration, "Registration is closed", 403);
    limit(req, "register", 5);
    const { name, password } = req.body ?? {};
    const address = email(req.body?.email);
    const displayName = field(name, 80);
    const id = token();
    try {
      await members.add(id, address, displayName, await passwordHash(password));
    } catch (error) {
      if (
        ["23505", "ER_DUP_ENTRY"].includes(error.code) ||
        (error.code === "ERR_SQLITE_ERROR" &&
          /UNIQUE constraint failed: members.email/.test(error.message))
      ) {
        check(false, "This email address is already in use", 409);
      }
      throw error;
    }
    const remember = req.body?.remember !== false;
    await signIn(req, res, await members.get(id), remember);
  });
  app.post("/api/account/login", async (req, res) => {
    limit(req, "member-login", 8);
    const account = await members.login(email(req.body?.email));
    const valid = await matches(req.body?.password, account?.password_hash);
    check(
      valid && account?.status === "active",
      "Unable to sign in with these credentials",
      401,
    );
    const remember = req.body?.remember !== false;
    await signIn(req, res, await members.get(account.id), remember);
  });
  app.post("/api/account/logout", async (req, res) => {
    if (req.memberToken) await db.sessions.delete(req.memberToken);
    res.clearCookie("member", cookie).json({ ok: true });
  });
  app.use("/api/account", (req, res, next) => {
    check(req.member, "Sign in to manage your profile", 401);
    next();
  });
  app.patch("/api/account/profile", async (req, res) => {
    const { id } = req.member;
    await members.profile(
      id,
      field(req.body?.name, 80),
      field(req.body?.bio ?? "", 500, true),
    );
    res.json(await members.get(id));
  });
  app.post(
    "/api/account/avatar",
    express.raw({ type: "image/*", limit: "2mb" }),
    async (req, res) => {
      limit(req, "avatar", 8);
      await members.avatar(req.member.id, image(req.body));
      res.json(await members.get(req.member.id));
    },
  );
  app.delete("/api/account/avatar", async (req, res) => {
    await members.avatar(req.member.id, "");
    res.json(await members.get(req.member.id));
  });
  app.post("/api/account/password", async (req, res) => {
    limit(req, "password", 8);
    const account = await members.login(req.member.email);
    check(
      await matches(req.body?.current, account?.password_hash),
      "Current password is incorrect",
      400,
    );
    await members.password(
      req.member.id,
      await passwordHash(req.body?.password),
    );
    await revoke(req.member.id);
    await signIn(req, res, await members.get(req.member.id), req.memberRemember !== false);
  });
  return function adminRoutes() {
    app.get("/api/admin/members", async (req, res) =>
      res.json(await members.list()),
    );
    app.patch("/api/admin/members/:id", async (req, res) => {
      const id = req.params.id;
      check(await members.get(id), "Member not found", 404);
      const { name, bio, status, removeAvatar } = req.body ?? {};
      check(
        ["active", "suspended"].includes(status),
        "Choose a valid member status",
      );
      await members.profile(id, field(name, 80), field(bio ?? "", 500, true));
      await members.status(id, status);
      if (status === "suspended") await revoke(id);
      if (removeAvatar === true) await members.avatar(id, "");
      res.json(await members.get(id));
    });
  };
}
