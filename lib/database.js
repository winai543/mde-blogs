import { join } from "node:path";
import { createHash } from "node:crypto";

const hashToken = (raw) =>
  createHash("sha256").update(String(raw)).digest("hex");

export async function openDatabase({ database, dataDir }) {
  let query, close, key;
  if (database.driver === "sqlite") {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(join(dataDir, database.filename));
    db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000");
    query = async (sql, args = []) =>
      db.prepare(sql.replace(/\$\d+/g, "?")).all(...args);
    close = () => db.close();
    key = "INTEGER PRIMARY KEY";
  } else if (database.driver === "postgres") {
    const { Pool } = await import("pg");
    const connectionString = database.url || process.env.DATABASE_URL;
    if (!connectionString) throw Error("Set DATABASE_URL for postgres");
    const pool = new Pool({ connectionString });
    query = async (sql, args) => (await pool.query(sql, args)).rows;
    close = () => pool.end();
    key = "SERIAL PRIMARY KEY";
  } else if (database.driver === "mysql") {
    const mysql = await import("mysql2/promise");
    const uri = database.url || process.env.DATABASE_URL;
    if (!uri) throw Error("Set DATABASE_URL for mysql");
    const pool = mysql.createPool({ uri, charset: "utf8mb4" });
    query = async (sql, args = []) =>
      (await pool.execute(sql.replace(/\$\d+/g, "?"), args))[0];
    close = () => pool.end();
    key = "INT AUTO_INCREMENT PRIMARY KEY";
  } else throw Error("Unknown database driver");
  await query(
    `CREATE TABLE IF NOT EXISTS comments(id ${key}, post VARCHAR(100) NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, status VARCHAR(16) NOT NULL ${database.driver === "mysql" ? ", INDEX comments_post(post,status,id)) DEFAULT CHARSET=utf8mb4" : ")"}`,
  );
  if (database.driver !== "mysql")
    await query(
      "CREATE INDEX IF NOT EXISTS comments_post ON comments(post,status,id)",
    );
  await query(
    `CREATE TABLE IF NOT EXISTS members (
      id VARCHAR(48) PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE,
      name VARCHAR(80) NOT NULL, bio TEXT NOT NULL, avatar VARCHAR(100) NOT NULL,
      password_hash VARCHAR(200) NOT NULL, status VARCHAR(16) NOT NULL,
      created VARCHAR(30) NOT NULL
    ) ${database.driver === "mysql" ? "DEFAULT CHARSET=utf8mb4" : ""}`,
  );
  try {
    await query(
      database.driver === "postgres"
        ? "ALTER TABLE comments ADD COLUMN IF NOT EXISTS member_id VARCHAR(48)"
        : "ALTER TABLE comments ADD COLUMN member_id VARCHAR(48)",
    );
  } catch (error) {
    if (
      error.code !== "ER_DUP_FIELDNAME" &&
      !(
        database.driver === "sqlite" &&
        /duplicate column name: member_id/i.test(error.message)
      )
    )
      throw error;
  }
  await query(`CREATE TABLE IF NOT EXISTS staff (
    id VARCHAR(48) PRIMARY KEY, username VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(90) NOT NULL, password_hash VARCHAR(200) NOT NULL,
    role VARCHAR(16) NOT NULL, status VARCHAR(16) NOT NULL,
    can_publish INTEGER NOT NULL
  ) ${database.driver === "mysql" ? "DEFAULT CHARSET=utf8mb4" : ""}`);
  await query(`CREATE TABLE IF NOT EXISTS likes (
    post VARCHAR(100) NOT NULL,
    liker VARCHAR(80) NOT NULL,
    created VARCHAR(30) NOT NULL,
    PRIMARY KEY (post, liker)
  ) ${database.driver === "mysql" ? "DEFAULT CHARSET=utf8mb4" : ""}`);
  await query(`CREATE TABLE IF NOT EXISTS sessions (
    token VARCHAR(64) PRIMARY KEY,
    kind VARCHAR(16) NOT NULL,
    subject_id VARCHAR(48) NOT NULL,
    expires_at BIGINT NOT NULL,
    remember INTEGER NOT NULL DEFAULT 1
  ) ${database.driver === "mysql" ? "DEFAULT CHARSET=utf8mb4" : ""}`);
  if (database.driver !== "mysql")
    await query(
      "CREATE INDEX IF NOT EXISTS sessions_subject ON sessions(kind,subject_id)",
    );
  const staffFields = "id,username,name,role,status,can_publish";
  const profile = "id,email,name,bio,avatar,status,created";
  const publicComments = `SELECT c.id,c.post,COALESCE(m.name,c.name) AS name,
    c.body,c.created,c.status,m.avatar
    FROM comments c LEFT JOIN members m ON c.member_id=m.id`;
  return {
    close,
    staff: {
      list: () => query(`SELECT ${staffFields} FROM staff ORDER BY username`),
      get: async (id) =>
        (await query(`SELECT ${staffFields} FROM staff WHERE id=$1`, [id]))[0],
      login: async (username) =>
        (
          await query(
            `SELECT ${staffFields},password_hash FROM staff WHERE username=$1`,
            [username],
          )
        )[0],
      add: (id, username, name, hash, role, status, canPublish) =>
        query(
          "INSERT INTO staff(id,username,name,password_hash,role,status,can_publish) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [id, username, name, hash, role, status, canPublish],
        ),
      update: (id, name, role, status, canPublish, hash) =>
        query(
          "UPDATE staff SET name=$1,role=$2,status=$3,can_publish=$4,password_hash=COALESCE($5,password_hash) WHERE id=$6",
          [name, role, status, canPublish, hash, id],
        ),
      password: (id, hash) =>
        query("UPDATE staff SET password_hash=$1 WHERE id=$2", [hash, id]),
    },
    members: {
      list: () => query(`SELECT ${profile} FROM members ORDER BY created DESC`),
      get: async (id) =>
        (await query(`SELECT ${profile} FROM members WHERE id=$1`, [id]))[0],
      login: async (email) =>
        (
          await query(
            "SELECT id,password_hash,status FROM members WHERE email=$1",
            [email],
          )
        )[0],
      add: (id, email, name, password) =>
        query(
          "INSERT INTO members(id,email,name,bio,avatar,password_hash,status,created) VALUES($1,$2,$3,'','',$4,'active',$5)",
          [id, email, name, password, new Date().toISOString()],
        ),
      profile: (id, name, bio) =>
        query("UPDATE members SET name=$1,bio=$2 WHERE id=$3", [name, bio, id]),
      avatar: (id, avatar) =>
        query("UPDATE members SET avatar=$1 WHERE id=$2", [avatar, id]),
      status: (id, status) =>
        query("UPDATE members SET status=$1 WHERE id=$2", [status, id]),
      password: (id, password) =>
        query("UPDATE members SET password_hash=$1 WHERE id=$2", [
          password,
          id,
        ]),
    },
    sessions: {
      create: (rawToken, kind, subjectId, ttlMs, remember = true) =>
        query(
          "INSERT INTO sessions(token,kind,subject_id,expires_at,remember) VALUES($1,$2,$3,$4,$5)",
          [
            hashToken(rawToken),
            kind,
            subjectId,
            Date.now() + ttlMs,
            remember ? 1 : 0,
          ],
        ),
      get: async (rawToken, kind) => {
        if (!rawToken) return null;
        const hashed = hashToken(rawToken);
        const rows = await query(
          "SELECT subject_id,expires_at,remember FROM sessions WHERE token=$1 AND kind=$2",
          [hashed, kind],
        );
        const row = rows[0];
        if (!row) return null;
        const expiresAt = Number(row.expires_at);
        if (expiresAt <= Date.now()) {
          await query("DELETE FROM sessions WHERE token=$1", [hashed]);
          return null;
        }
        return {
          subjectId: row.subject_id,
          expiresAt,
          remember: Boolean(Number(row.remember)),
        };
      },
      extend: (rawToken, ttlMs) =>
        query("UPDATE sessions SET expires_at=$1 WHERE token=$2", [
          Date.now() + ttlMs,
          hashToken(rawToken),
        ]),
      delete: async (rawToken) => {
        if (!rawToken) return;
        await query("DELETE FROM sessions WHERE token=$1", [
          hashToken(rawToken),
        ]);
      },
      revoke: (kind, subjectId) =>
        query("DELETE FROM sessions WHERE kind=$1 AND subject_id=$2", [
          kind,
          subjectId,
        ]),
      prune: () =>
        query("DELETE FROM sessions WHERE expires_at <= $1", [Date.now()]),
    },
    likes: {
      counts: async () => {
        const rows = await query(
          "SELECT post, COUNT(*) AS total FROM likes GROUP BY post",
        );
        return new Map(rows.map((r) => [r.post, Number(r.total)]));
      },
      count: async (post) => {
        const rows = await query(
          "SELECT COUNT(*) AS total FROM likes WHERE post=$1",
          [post],
        );
        return Number(rows[0]?.total ?? 0);
      },
      has: async (post, liker) => {
        if (!liker) return false;
        const rows = await query(
          "SELECT 1 AS ok FROM likes WHERE post=$1 AND liker=$2",
          [post, liker],
        );
        return rows.length > 0;
      },
      byLiker: async (liker) => {
        if (!liker) return new Set();
        const rows = await query("SELECT post FROM likes WHERE liker=$1", [
          liker,
        ]);
        return new Set(rows.map((r) => r.post));
      },
      toggle: async (post, liker) => {
        const exists = await query(
          "SELECT 1 AS ok FROM likes WHERE post=$1 AND liker=$2",
          [post, liker],
        );
        let liked;
        if (exists.length > 0) {
          await query("DELETE FROM likes WHERE post=$1 AND liker=$2", [
            post,
            liker,
          ]);
          liked = false;
        } else {
          try {
            await query(
              "INSERT INTO likes(post,liker,created) VALUES($1,$2,$3)",
              [post, liker, new Date().toISOString()],
            );
          } catch (error) {
            if (
              error.code !== "23505" &&
              error.code !== "ER_DUP_ENTRY" &&
              !(
                database.driver === "sqlite" &&
                /UNIQUE constraint failed/i.test(error.message)
              )
            )
              throw error;
          }
          liked = true;
        }
        const rows = await query(
          "SELECT COUNT(*) AS total FROM likes WHERE post=$1",
          [post],
        );
        return { liked, count: Number(rows[0]?.total ?? 0) };
      },
    },
    list: (post) =>
      post
        ? query(
            `${publicComments} WHERE c.post=$1 AND c.status='approved' ORDER BY c.id DESC`,
            [post],
          )
        : query(publicComments + " ORDER BY c.id DESC"),
    add: (post, name, body, status, memberId) =>
      query(
        "INSERT INTO comments(post,name,body,created,status,member_id) VALUES($1,$2,$3,$4,$5,$6)",
        [post, name, body, new Date().toISOString(), status, memberId ?? null],
      ),
    update: (id, status) =>
      status === "delete"
        ? query("DELETE FROM comments WHERE id=$1", [id])
        : query("UPDATE comments SET status=$1 WHERE id=$2", [status, id]),
  };
}
