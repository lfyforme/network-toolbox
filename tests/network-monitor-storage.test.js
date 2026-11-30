const test = require("node:test");
const assert = require("node:assert/strict");

const NetworkMonitorStorage = require("../docs/network-monitor-storage.js");

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function nativeError(name, message) {
  const error = new Error(message || name);
  error.name = name;
  return error;
}

function createNameList(values) {
  const set = new Set(values);
  return {
    contains: function (value) {
      return set.has(value);
    },
    item: function (index) {
      return Array.from(set)[index] || null;
    },
    get length() {
      return set.size;
    },
  };
}

function getKeyPathValue(record, keyPath) {
  if (Array.isArray(keyPath)) {
    return keyPath.map(function (part) {
      return record[part];
    });
  }
  return record[keyPath];
}

function compareKeys(left, right) {
  const leftValues = Array.isArray(left) ? left : [left];
  const rightValues = Array.isArray(right) ? right : [right];
  const length = Math.min(leftValues.length, rightValues.length);

  for (let index = 0; index < length; index += 1) {
    if (leftValues[index] < rightValues[index]) {
      return -1;
    }
    if (leftValues[index] > rightValues[index]) {
      return 1;
    }
  }

  return leftValues.length - rightValues.length;
}

function createKeyRange() {
  class FakeKeyRange {
    constructor(lower, upper, lowerOpen, upperOpen) {
      this.lower = lower;
      this.upper = upper;
      this.lowerOpen = Boolean(lowerOpen);
      this.upperOpen = Boolean(upperOpen);
    }

    matches(key) {
      const lowerComparison =
        this.lower === undefined ? 0 : compareKeys(key, this.lower);
      const upperComparison =
        this.upper === undefined ? 0 : compareKeys(key, this.upper);

      if (
        this.lower !== undefined &&
        (lowerComparison < 0 || (this.lowerOpen && lowerComparison === 0))
      ) {
        return false;
      }
      if (
        this.upper !== undefined &&
        (upperComparison > 0 || (this.upperOpen && upperComparison === 0))
      ) {
        return false;
      }
      return true;
    }
  }

  return {
    FakeKeyRange,
    bound: function (lower, upper, lowerOpen, upperOpen) {
      return new FakeKeyRange(lower, upper, lowerOpen, upperOpen);
    },
    only: function (value) {
      return new FakeKeyRange(value, value, false, false);
    },
    lowerBound: function (lower, open) {
      return new FakeKeyRange(lower, undefined, open, false);
    },
    upperBound: function (upper, open) {
      return new FakeKeyRange(undefined, upper, false, open);
    },
  };
}

function createIndexedDbFactory() {
  const databases = new Map();
  const keyRange = createKeyRange();
  let putFailure = null;
  let openFailure = null;

  class FakeRequest {
    constructor() {
      this.result = undefined;
      this.error = null;
      this.onsuccess = null;
      this.onerror = null;
    }
  }

  class FakeTransaction {
    constructor(db, storeNames, mode) {
      this.db = db;
      this.storeNames = storeNames;
      this.mode = mode;
      this.pending = 0;
      this.completed = false;
      this.aborted = false;
      this.completeScheduled = false;
      this.oncomplete = null;
      this.onerror = null;
      this.onabort = null;
      this.error = null;
    }

    objectStore(name) {
      if (this.storeNames.indexOf(name) === -1) {
        throw nativeError("NotFoundError", "Store not in transaction");
      }
      return new FakeStore(this.db.stores.get(name), this);
    }

    scheduleRequest(executor) {
      const request = new FakeRequest();
      this.pending += 1;

      queueMicrotask(() => {
        if (this.completed || this.aborted) {
          this.pending -= 1;
          return;
        }

        try {
          request.result = executor();
        } catch (error) {
          request.error = error;
          this.pending -= 1;
          if (putFailure && error === putFailure) {
            putFailure = null;
          }
          if (typeof request.onerror === "function") {
            request.onerror();
          }
          this.abort(error);
          return;
        }

        this.pending -= 1;
        if (typeof request.onsuccess === "function") {
          request.onsuccess();
        }
        this.scheduleCompletion();
      });

      return request;
    }

    scheduleCursor(index, range, direction) {
      const request = new FakeRequest();
      const source = index
        ? index.getCursorRecords(range, direction)
        : this.db.stores
            .get("samples")
            .records()
            .slice()
            .sort(function (left, right) {
              return compareKeys(
                left.value[index.keyPath],
                right.value[index.keyPath]
              );
            });
      let cursorIndex = 0;
      this.pending += 1;

      const deliver = () => {
        if (this.completed || this.aborted) {
          return;
        }

        const entry = source[cursorIndex];
        let continued = false;
        let deleted = false;
        let repositioned = false;

        request.result = entry
          ? {
              value: clone(entry.value),
              key: getKeyPathValue(entry.value, index.keyPath),
              primaryKey: entry.primaryKey,
              continue: function () {
                if (continued) {
                  throw nativeError("InvalidStateError");
                }
                continued = true;
                cursorIndex += 1;
                queueMicrotask(deliver);
              },
              advance: function (count) {
                if (continued || !Number.isInteger(count) || count <= 0) {
                  throw nativeError("InvalidStateError");
                }
                repositioned = true;
                cursorIndex += count;
                queueMicrotask(deliver);
              },
              continuePrimaryKey: function (key, primaryKey) {
                if (continued) {
                  throw nativeError("InvalidStateError");
                }
                const nextIndex = source.findIndex(function (candidate) {
                  return (
                    compareKeys(
                      getKeyPathValue(candidate.value, index.keyPath),
                      key
                    ) === 0 &&
                    candidate.primaryKey === primaryKey
                  );
                });
                if (nextIndex < 0) {
                  throw nativeError("DataError");
                }
                repositioned = true;
                cursorIndex = nextIndex;
                queueMicrotask(deliver);
              },
              delete: function () {
                if (continued || deleted) {
                  throw nativeError("InvalidStateError");
                }
                deleted = true;
                index.store.deleteByPrimaryKey(entry.primaryKey);
                return undefined;
              },
            }
          : null;

        queueMicrotask(() => {
          try {
            if (typeof request.onsuccess === "function") {
              request.onsuccess();
            }
          } catch (error) {
            this.abort(error);
            return;
          }

          queueMicrotask(() => {
            if (!continued && !deleted && !repositioned) {
              this.pending -= 1;
              this.scheduleCompletion();
            }
          });
        });
      };

      queueMicrotask(deliver);
      return request;
    }

    scheduleCompletion() {
      if (this.completeScheduled || this.completed || this.aborted) {
        return;
      }
      this.completeScheduled = true;

      // 真实 IndexedDB 会在当前任务和微任务队列清空后提交事务。
      setTimeout(() => {
        this.completeScheduled = false;
        if (this.pending !== 0 || this.completed || this.aborted) {
          return;
        }
        this.completed = true;
        if (typeof this.oncomplete === "function") {
          this.oncomplete();
        }
      }, 0);
    }

    abort(error) {
      if (this.completed || this.aborted) {
        return;
      }
      this.aborted = true;
      this.error = error || nativeError("AbortError");
      queueMicrotask(() => {
        if (typeof this.onabort === "function") {
          this.onabort();
        }
      });
    }
  }

  class FakeIndex {
    constructor(store, name, keyPath) {
      this.store = store;
      this.name = name;
      this.keyPath = keyPath;
    }

    getCursorRecords(range, direction) {
      const keyPath = this.keyPath;
      const values = this.store.records().filter(function (entry) {
        if (!range) {
          return true;
        }
        const key = getKeyPathValue(entry.value, keyPath);
        return typeof range.matches === "function"
          ? range.matches(key)
          : compareKeys(key, range) === 0;
      });
      values.sort(function (left, right) {
        return compareKeys(
          getKeyPathValue(left.value, keyPath),
          getKeyPathValue(right.value, keyPath)
        );
      });
      return direction === "prev" ? values.reverse() : values;
    }

    openCursor(range, direction) {
      return this.store.transaction.scheduleCursor(
        this,
        range,
        direction || "next"
      );
    }
  }

  class FakeStore {
    constructor(data, transaction) {
      this.data = data;
      this.transaction = transaction;
      if (!this.data.indexes) {
        this.data.indexes = new Map();
      }
      this.indexes = this.data.indexes;
    }

    get keyPath() {
      return this.data.keyPath;
    }

    get indexNames() {
      return createNameList(Array.from(this.indexes.keys()));
    }

    records() {
      return Array.from(this.data.records.entries()).map(function (entry) {
        return {
          primaryKey: entry[0],
          value: entry[1],
        };
      });
    }

    deleteByPrimaryKey(key) {
      this.data.records.delete(String(key));
    }

    put(record) {
      return this.transaction.scheduleRequest(() => {
        if (putFailure && putFailure.store === this.data.name) {
          const error = nativeError(putFailure.errorName);
          throw error;
        }
        const key = getKeyPathValue(record, this.data.keyPath);
        this.data.records.set(String(key), clone(record));
        return key;
      });
    }

    add(record) {
      return this.put(record);
    }

    get(key) {
      return this.transaction.scheduleRequest(() => {
        return clone(this.data.records.get(String(key)));
      });
    }

    getAll() {
      return this.transaction.scheduleRequest(() => {
        return Array.from(this.data.records.values()).map(clone);
      });
    }

    delete(key) {
      return this.transaction.scheduleRequest(() => {
        this.data.records.delete(String(key));
        return undefined;
      });
    }

    clear() {
      return this.transaction.scheduleRequest(() => {
        this.data.records.clear();
        return undefined;
      });
    }

    count() {
      return this.transaction.scheduleRequest(() => {
        return this.data.records.size;
      });
    }

    createIndex(name, keyPath) {
      this.indexes.set(name, keyPath);
      return {
        name,
        keyPath,
      };
    }

    index(name) {
      if (!this.indexes.has(name)) {
        throw nativeError("NotFoundError", "Index not found");
      }
      return new FakeIndex(this, name, this.indexes.get(name));
    }
  }

  class FakeDatabase {
    constructor(name) {
      this.name = name;
      this.version = 0;
      this.stores = new Map();
      this.closed = false;
      this.onversionchange = null;
    }

    get objectStoreNames() {
      return createNameList(Array.from(this.stores.keys()));
    }

    createObjectStore(name, options) {
      if (this.stores.has(name)) {
        throw nativeError("ConstraintError", "Store exists");
      }
      const data = {
        name,
        keyPath: options.keyPath,
        records: new Map(),
      };
      this.stores.set(name, data);
      return new FakeStore(data, new FakeTransaction(this, [name], "versionchange"));
    }

    transaction(storeNames, mode) {
      const names = Array.isArray(storeNames) ? storeNames : [storeNames];
      names.forEach((name) => {
        if (!this.stores.has(name)) {
          throw nativeError("NotFoundError", "Store not found: " + name);
        }
      });
      return new FakeTransaction(this, names, mode);
    }

    close() {
      this.closed = true;
    }

    reopen() {
      this.closed = false;
    }
  }

  const factory = {
    keyRange,
    putFailure: null,
    setPutFailure: function (store, errorName) {
      putFailure = { store, errorName };
    },
    setOpenFailure: function (error) {
      openFailure = error;
    },
    getDatabase: function (name) {
      return databases.get(name);
    },
    seed: function (name, storeName, records) {
      const db = databases.get(name);
      const store = db.stores.get(storeName);
      records.forEach(function (record) {
        const key = getKeyPathValue(record, store.keyPath);
        store.records.set(String(key), clone(record));
      });
    },
    open: function (name, version) {
      const request = new FakeRequest();

      queueMicrotask(function () {
        if (openFailure) {
          request.error = openFailure;
          openFailure = null;
          if (typeof request.onerror === "function") {
            request.onerror();
          }
          return;
        }

        let db = databases.get(name);

        if (!db) {
          db = new FakeDatabase(name);
          databases.set(name, db);
        } else if (db.closed) {
          db.reopen();
        }

        if (version < db.version) {
          request.error = nativeError("VersionError");
          if (typeof request.onerror === "function") {
            request.onerror();
          }
          return;
        }

        request.result = db;
        if (version > db.version) {
          const upgradeTransaction = new FakeTransaction(
            db,
            Array.from(db.stores.keys()),
            "versionchange"
          );
          request.transaction = upgradeTransaction;
          upgradeTransaction.objectStore = function (storeName) {
            if (!db.stores.has(storeName)) {
              throw nativeError("NotFoundError");
            }
            return new FakeStore(db.stores.get(storeName), upgradeTransaction);
          };
          db.version = version;
          if (typeof request.onupgradeneeded === "function") {
            request.onupgradeneeded({ oldVersion: 0, newVersion: version });
          }
        }

        if (typeof request.onsuccess === "function") {
          request.onsuccess();
        }
      });

      return request;
    },
  };

  return factory;
}

function createTarget(id, time) {
  return {
    id,
    name: "目标 " + id,
    safeUrl: "https://" + id + ".example/path",
    createdAt: time || "2026-11-30T00:00:00.000Z",
  };
}

function createSession(id, time) {
  return {
    id,
    startedAt: time || "2026-11-30T00:00:00.000Z",
    endedAt: null,
    intervalMs: 30000,
    targetSnapshots: [createTarget("target-a")],
    status: "running",
  };
}

function createSample(options) {
  const settings = options || {};
  const sampledAt =
    settings.sampledAt || "2026-11-30T00:00:10.000Z";
  return {
    id: settings.id || "sample-1",
    sessionId: settings.sessionId || "session-1",
    roundId: settings.roundId === undefined ? 1 : settings.roundId,
    targetId: settings.targetId || "target-a",
    targetName: settings.targetName || "目标 A",
    safeUrl: settings.safeUrl || "https://target-a.example/path",
    sampledAt,
    startedAt: settings.startedAt || sampledAt,
    completedAt:
      settings.completedAt ||
      new Date(Date.parse(sampledAt) + 100).toISOString(),
    durationMs:
      settings.durationMs === undefined ? 100 : settings.durationMs,
    httpStatus:
      settings.httpStatus === undefined ? 200 : settings.httpStatus,
    responseReadable:
      settings.responseReadable === undefined
        ? true
        : settings.responseReadable,
    category: settings.category || "success",
    errorCategory: settings.errorCategory || null,
    requestMethod: "HEAD",
    redirected: false,
    finalUrl: settings.finalUrl || "https://target-a.example/path",
  };
}

function createRepository(factory, overrides) {
  return NetworkMonitorStorage.createMonitorStorage({
    databaseName: "network-toolbox-monitor-test",
    indexedDBFactory: factory,
    keyRange: factory.keyRange,
    now: function () {
      return Date.parse("2026-11-30T12:00:00.000Z");
    },
    ...(overrides || {}),
  });
}

test("数据库创建包含四个 Store 和 samples 索引", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  const db = await storage.openDatabase();

  assert.equal(db.version, 1);
  assert.equal(db.objectStoreNames.contains("targets"), true);
  assert.equal(db.objectStoreNames.contains("sessions"), true);
  assert.equal(db.objectStoreNames.contains("samples"), true);
  assert.equal(db.objectStoreNames.contains("settings"), true);

  const samples = db.stores.get("samples");
  assert.equal(samples.indexes.has("targetId"), true);
  assert.equal(samples.indexes.has("sampledAt"), true);
  assert.equal(samples.indexes.has("sessionId"), true);
  assert.equal(samples.indexes.has("targetTime"), true);
  assert.deepEqual(samples.indexes.get("targetTime"), [
    "targetId",
    "sampledAt",
  ]);
});

test("默认设置写入数据库", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  const settings = await storage.getSettings();

  assert.deepEqual(settings, {
    key: "monitor-settings",
    schemaVersion: 1,
    samplingInterval: 30000,
    retentionDays: 7,
    maxSamples: 50000,
  });
});

test("损坏设置回退默认值且不阻断其他数据", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.openDatabase();
  factory.seed("network-toolbox-monitor-test", "settings", [
    {
      key: "monitor-settings",
      schemaVersion: 1,
      samplingInterval: 30000,
      retentionDays: -1,
      maxSamples: 50000,
    },
  ]);

  const settings = await storage.getSettings();

  assert.equal(settings.samplingInterval, 30000);
  assert.equal(settings.retentionDays, 7);
  assert.equal(settings.maxSamples, 50000);
  assert.match(settings.warning, /默认设置/);
});

test("保存和读取目标并保持 updatedAt", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  const target = createTarget("target-a");
  const saved = await storage.saveTarget(target);
  const result = await storage.getTargets();

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, "target-a");
  assert.equal(result.items[0].safeUrl, target.safeUrl);
  assert.equal(result.items[0].updatedAt, saved.updatedAt);
  assert.equal(result.skipped.length, 0);
});

test("拒绝带查询参数或凭据的目标且不写入", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);

  await assert.rejects(
    storage.saveTarget({
      ...createTarget("bad"),
      safeUrl: "https://target.example/path?token=secret",
    }),
    /URL 不安全/
  );
  await assert.rejects(
    storage.saveTarget({
      ...createTarget("bad"),
      safeUrl: "https://user:pass@target.example/path",
    }),
    /URL 不安全/
  );
  assert.equal((await storage.getTargets()).items.length, 0);
});

test("保存和更新会话", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSession(createSession("session-1"));
  const updated = await storage.updateSession("session-1", {
    status: "stopped",
    endedAt: "2026-11-30T01:00:00.000Z",
  });

  assert.equal(updated.status, "stopped");
  assert.equal(updated.endedAt, "2026-11-30T01:00:00.000Z");

  await assert.rejects(
    storage.updateSession("missing", { status: "stopped" }),
    /会话不存在/
  );
});

test("初始化收敛未结束会话且保留已停止会话", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);

  await storage.saveSession({
    ...createSession("session-running"),
    status: "running",
  });
  await storage.saveSession({
    ...createSession("session-paused"),
    status: "paused",
  });
  await storage.saveSession({
    ...createSession("session-stopped"),
    status: "stopped",
    endedAt: "2026-11-30T01:00:00.000Z",
  });

  const result = await storage.closeOpenSessions();
  const sessions = await storage.getSessions();
  const statuses = Object.fromEntries(
    sessions.items.map(function (session) {
      return [session.id, session.status];
    })
  );

  assert.equal(result.closedCount, 2);
  assert.equal(statuses["session-running"], "stopped");
  assert.equal(statuses["session-paused"], "stopped");
  assert.equal(statuses["session-stopped"], "stopped");
  assert.notEqual(
    sessions.items.find(function (session) {
      return session.id === "session-running";
    }).endedAt,
    null
  );
});

test("读取会话列表并跳过无关字段", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSession(createSession("session-1"));
  const result = await storage.getSessions();

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, "session-1");
  assert.equal(result.items[0].status, "running");
  assert.equal(result.skipped.length, 0);
});

test("拒绝时间顺序和 HTTP 状态码异常的记录", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);

  await assert.rejects(
    storage.saveSession({
      ...createSession("bad-session"),
      endedAt: "2026-11-29T23:59:59.000Z",
    }),
    /结束时间不能早于开始时间/
  );
  await assert.rejects(
    storage.saveSamples([
      createSample({
        id: "bad-time",
        sampledAt: "2026-11-30T00:00:00.000Z",
        startedAt: "2026-11-30T00:00:02.000Z",
        completedAt: "2026-11-30T00:00:01.000Z",
      }),
    ]),
    /时间顺序无效/
  );
  await assert.rejects(
    storage.saveSamples([
      createSample({
        id: "bad-status",
        httpStatus: 999,
      }),
    ]),
    /HTTP 状态码无效/
  );
});

test("样本 finalUrl 持久化时移除查询参数和 fragment", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSamples([
    createSample({
      id: "redirected",
      finalUrl: "https://example.com/final?token=secret#account",
    }),
  ], { cleanup: false });
  const result = await storage.getSamplesByTarget("target-a");

  assert.equal(result.items[0].finalUrl, "https://example.com/final");
  assert.equal(JSON.stringify(result.items).includes("secret"), false);
  assert.equal(JSON.stringify(result.items).includes("#account"), false);
});

test("批量保存样本并按目标、时间和会话查询", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSamples(
    [
      createSample({
        id: "sample-1",
        sampledAt: "2026-11-30T00:00:01.000Z",
      }),
      createSample({
        id: "sample-2",
        targetId: "target-b",
        targetName: "目标 B",
        safeUrl: "https://target-b.example/path",
        sampledAt: "2026-11-30T00:00:02.000Z",
      }),
      createSample({
        id: "sample-3",
        sessionId: "session-2",
        sampledAt: "2026-11-30T00:00:03.000Z",
      }),
    ],
    { cleanup: false }
  );

  const byTarget = await storage.getSamplesByTarget("target-a");
  const byTime = await storage.getSamplesByTimeRange(
    "2026-11-30T00:00:00.000Z",
    "2026-11-30T00:00:04.000Z"
  );
  const bySession = await storage.getSamplesBySession("session-2");

  assert.deepEqual(
    byTarget.items.map((sample) => sample.id),
    ["sample-1", "sample-3"]
  );
  assert.equal(byTime.items.length, 3);
  assert.deepEqual(
    bySession.items.map((sample) => sample.id),
    ["sample-3"]
  );
  assert.equal(byTime.items[0].sampledAt, "2026-11-30T00:00:01.000Z");
});

test("样本查询限制结果数量并支持按时间倒序", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSamples(
    [
      createSample({
        id: "sample-1",
        sampledAt: "2026-11-30T00:00:01.000Z",
      }),
      createSample({
        id: "sample-2",
        sampledAt: "2026-11-30T00:00:02.000Z",
      }),
      createSample({
        id: "sample-3",
        sampledAt: "2026-11-30T00:00:03.000Z",
      }),
    ],
    { cleanup: false }
  );
  const result = await storage.getSamplesByTimeRange(
    "2026-11-30T00:00:00.000Z",
    "2026-11-30T00:00:04.000Z",
    { limit: 2, descending: true }
  );

  assert.deepEqual(
    result.items.map((sample) => sample.id),
    ["sample-3", "sample-2"]
  );
});

test("分页查询使用稳定游标且不重复读取", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSamples(
    Array.from({ length: 5 }, function (_, index) {
      return createSample({
        id: "page-" + index,
        sampledAt: new Date(
          Date.parse("2026-11-30T00:00:00.000Z") + index * 1000
        ).toISOString(),
      });
    }),
    { cleanup: false }
  );

  const first = await storage.getSamplesPage({
    targetId: "target-a",
    limit: 2,
    descending: true,
  });
  const second = await storage.getSamplesPage({
    targetId: "target-a",
    limit: 2,
    descending: true,
    offset: first.nextOffset,
  });
  const third = await storage.getSamplesPage({
    targetId: "target-a",
    limit: 2,
    descending: true,
    offset: second.nextOffset,
  });
  const ids = first.items
    .concat(second.items, third.items)
    .map(function (sample) {
      return sample.id;
    });

  assert.deepEqual(ids, ["page-4", "page-3", "page-2", "page-1", "page-0"]);
  assert.equal(new Set(ids).size, 5);
  assert.equal(third.nextOffset, null);
});

test("游标分页期间插入新样本不会造成重复或跳过", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSamples(
    Array.from({ length: 4 }, function (_, index) {
      return createSample({
        id: "cursor-" + index,
        sampledAt: new Date(
          Date.parse("2026-11-30T00:00:00.000Z") + index * 1000
        ).toISOString(),
      });
    }),
    { cleanup: false }
  );

  const first = await storage.getSamplesPage({
    targetId: "target-a",
    limit: 2,
    descending: true,
  });

  await storage.saveSamples(
    [
      createSample({
        id: "cursor-new",
        sampledAt: "2026-11-30T00:00:10.000Z",
      }),
    ],
    { cleanup: false }
  );

  const second = await storage.getSamplesPage({
    targetId: "target-a",
    limit: 2,
    descending: true,
    afterCursor: first.nextCursor,
  });
  const ids = first.items
    .concat(second.items)
    .map(function (sample) {
      return sample.id;
    });

  assert.deepEqual(ids, [
    "cursor-3",
    "cursor-2",
    "cursor-1",
    "cursor-0",
  ]);
  assert.equal(second.nextCursor, null);
});

test("历史查询接口统一采用包含开始、不包含结束的时间边界", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSamples(
    [
      createSample({
        id: "boundary-start",
        sampledAt: "2026-11-30T00:00:00.000Z",
      }),
      createSample({
        id: "boundary-middle",
        sampledAt: "2026-11-30T00:00:01.000Z",
      }),
      createSample({
        id: "boundary-end",
        sampledAt: "2026-11-30T00:00:02.000Z",
      }),
    ],
    { cleanup: false }
  );

  const result = await storage.getSamplesPage({
    targetId: "target-a",
    startTime: "2026-11-30T00:00:00.000Z",
    endTime: "2026-11-30T00:00:02.000Z",
    descending: true,
  });

  assert.deepEqual(
    result.items.map(function (sample) {
      return sample.id;
    }),
    ["boundary-middle", "boundary-start"]
  );

  const byTarget = await storage.getSamplesByTarget("target-a", {
    startTime: "2026-11-30T00:00:00.000Z",
    endTime: "2026-11-30T00:00:02.000Z",
    descending: true,
  });
  const byTime = await storage.getSamplesByTimeRange(
    "2026-11-30T00:00:00.000Z",
    "2026-11-30T00:00:02.000Z",
    { descending: true }
  );

  assert.deepEqual(
    byTarget.items.map(function (sample) {
      return sample.id;
    }),
    ["boundary-middle", "boundary-start"]
  );
  assert.deepEqual(
    byTime.items.map(function (sample) {
      return sample.id;
    }),
    ["boundary-middle", "boundary-start"]
  );
});

test("无效查询时间范围明确失败", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);

  await assert.rejects(
    storage.getSamplesByTimeRange("not-a-date", "2026-11-30T00:00:00.000Z"),
    /时间范围无效/
  );
  await assert.rejects(
    storage.getSamplesByTimeRange(
      "2026-11-30T02:00:00.000Z",
      "2026-11-30T01:00:00.000Z"
    ),
    /开始时间不能晚于结束时间/
  );
  await assert.rejects(
    storage.getSamplesByTarget("target-a", {
      startTime: "2026-11-30T02:00:00.000Z",
      endTime: "2026-11-30T01:00:00.000Z",
    }),
    /开始时间不能晚于结束时间/
  );
});

test("删除单条样本和某目标历史互不影响其他数据", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSamples(
    [
      createSample({ id: "sample-a1", targetId: "a" }),
      createSample({ id: "sample-a2", targetId: "a" }),
      createSample({ id: "sample-b1", targetId: "b" }),
    ],
    { cleanup: false }
  );

  assert.deepEqual(await storage.deleteSample("sample-a1"), {
    deletedCount: 1,
  });
  assert.deepEqual(await storage.deleteSamplesByTarget("a"), {
    deletedCount: 1,
  });
  const remaining = await storage.getSamplesByTimeRange(
    "2026-11-30T00:00:00.000Z",
    "2026-11-30T00:00:20.000Z"
  );
  assert.deepEqual(
    remaining.items.map((sample) => sample.id),
    ["sample-b1"]
  );
});

test("删除目标配置不删除目标历史", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveTarget(createTarget("target-a"));
  await storage.saveSamples([createSample({ id: "sample-a" })], {
    cleanup: false,
  });
  await storage.deleteTarget("target-a");

  assert.equal((await storage.getTargets()).items.length, 0);
  assert.equal(
    (await storage.getSamplesByTarget("target-a")).items.length,
    1
  );
});

test("clearHistory 删除样本和会话但保留目标与设置", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveTarget(createTarget("target-a"));
  await storage.saveSession(createSession("session-1"));
  await storage.saveSamples([createSample({ id: "sample-1" })], {
    cleanup: false,
  });
  const result = await storage.clearHistory();

  assert.deepEqual(result, {
    deletedSamples: 1,
    deletedSessions: 1,
  });
  assert.equal((await storage.getSamplesByTarget("target-a")).items.length, 0);
  assert.equal((await storage.getTargets()).items.length, 1);
  assert.equal((await storage.getSettings()).retentionDays, 7);
});

test("清理超过 7 天的旧样本并保留新样本", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.openDatabase();
  factory.seed("network-toolbox-monitor-test", "samples", [
    createSample({
      id: "old-1",
      sampledAt: "2026-11-20T00:00:00.000Z",
    }),
    createSample({
      id: "old-2",
      sampledAt: "2026-11-21T00:00:00.000Z",
    }),
    createSample({
      id: "new-1",
      sampledAt: "2026-11-30T00:00:00.000Z",
    }),
  ]);
  const cleanup = await storage.cleanupExpiredSamples();

  assert.equal(cleanup.expiredDeleted, 2);
  assert.equal(cleanup.remaining, 1);
  const remaining = await storage.getSamplesByTimeRange(
    "2026-11-01T00:00:00.000Z",
    "2026-12-01T00:00:00.000Z"
  );
  assert.deepEqual(
    remaining.items.map((sample) => sample.id),
    ["new-1"]
  );
});

test("超过 50000 条时按最旧优先清理", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.openDatabase();
  const baseTime = Date.parse("2026-11-29T00:00:00.000Z");
  const records = Array.from({ length: 50005 }, function (_, index) {
    return createSample({
      id: "bulk-" + String(index).padStart(5, "0"),
      targetId: "bulk-target",
      targetName: "批量目标",
      safeUrl: "https://bulk.example/path",
      sampledAt: new Date(baseTime + index).toISOString(),
    });
  });
  factory.seed("network-toolbox-monitor-test", "samples", records);
  const cleanup = await storage.cleanupExpiredSamples({
    retentionDays: 3650,
  });

  assert.equal(cleanup.limitDeleted, 5);
  assert.equal(cleanup.remaining, 50000);
  assert.equal((await storage.getStorageStats()).sampleCount, 50000);
});

test("saveSamples 默认在保存后执行有上限的历史清理", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveSettings({
    samplingInterval: 30000,
    retentionDays: 7,
    maxSamples: 2,
  });
  await storage.saveSamples(
    [
      createSample({
        id: "first",
        sampledAt: "2026-11-30T00:00:01.000Z",
      }),
      createSample({
        id: "second",
        sampledAt: "2026-11-30T00:00:02.000Z",
      }),
    ],
    { cleanup: false }
  );
  const saved = await storage.saveSamples([
    createSample({
      id: "third",
      sampledAt: "2026-11-30T00:00:03.000Z",
    }),
  ]);

  assert.equal(saved.savedCount, 1);
  assert.equal(saved.cleanup.limitDeleted, 1);
  assert.equal(saved.cleanup.remaining, 2);
  const result = await storage.getSamplesByTimeRange(
    "2026-11-30T00:00:00.000Z",
    "2026-11-30T00:00:04.000Z"
  );
  assert.deepEqual(
    result.items.map((sample) => sample.id),
    ["second", "third"]
  );
});

test("损坏记录被跳过并提供可识别错误", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.openDatabase();
  factory.seed("network-toolbox-monitor-test", "samples", [
    createSample({ id: "valid" }),
    {
      id: "corrupt",
      sessionId: "session-1",
      sampledAt: "2026-11-30T00:00:05.000Z",
      startedAt: "2026-11-30T00:00:05.000Z",
      completedAt: "2026-11-30T00:00:05.100Z",
      durationMs: 100,
      targetId: "target-a",
    },
  ]);
  const result = await storage.getSamplesByTimeRange(
    "2026-01-01T00:00:00.000Z",
    "2027-01-01T00:00:00.000Z"
  );

  assert.deepEqual(
    result.items.map((sample) => sample.id),
    ["valid"]
  );
  assert.equal(result.skipped.length, 1);
  assert.equal(result.skipped[0].id, "corrupt");
  assert.equal(typeof result.skipped[0].reason, "string");
});

test("事务中止和配额不足会明确失败", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  factory.setPutFailure("samples", "QuotaExceededError");

  await assert.rejects(
    storage.saveSamples([createSample({ id: "quota" })], {
      cleanup: false,
    }),
    function (error) {
      return error.code === "STORAGE_QUOTA_EXCEEDED";
    }
  );

  factory.setPutFailure("targets", "AbortError");
  await assert.rejects(storage.saveTarget(createTarget("abort")), function (error) {
    return error.code === "TRANSACTION_ABORTED";
  });
});

test("数据库打开失败和 IndexedDB 不可用会明确失败", async function () {
  const factory = createIndexedDbFactory();
  factory.setOpenFailure(nativeError("SecurityError"));
  const storage = createRepository(factory);

  await assert.rejects(storage.openDatabase(), function (error) {
    return error.code === "DB_SECURITY_ERROR";
  });

  const unavailable = NetworkMonitorStorage.createMonitorStorage({
    indexedDBFactory: null,
    keyRange: factory.keyRange,
  });
  await assert.rejects(unavailable.openDatabase(), function (error) {
    return error.code === "INDEXEDDB_UNAVAILABLE";
  });
});

test("关闭数据库后重新打开仍保留数据", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveTarget(createTarget("target-a"));
  await storage.closeDatabase();
  const reopened = await storage.openDatabase();
  const result = await storage.getTargets();

  assert.equal(reopened.closed, false);
  assert.equal(result.items.length, 1);
});

test("数据库升级保留原有数据并补充结构", async function () {
  const factory = createIndexedDbFactory();
  const storageV1 = createRepository(factory);
  await storageV1.saveTarget(createTarget("target-a"));
  await storageV1.saveSettings({
    samplingInterval: 10000,
    retentionDays: 14,
    maxSamples: 1000,
  });
  await storageV1.closeDatabase();

  const storageV2 = NetworkMonitorStorage.createMonitorStorage({
    databaseName: "network-toolbox-monitor-test",
    databaseVersion: 2,
    indexedDBFactory: factory,
    keyRange: factory.keyRange,
    now: function () {
      return Date.parse("2026-11-30T12:00:00.000Z");
    },
  });
  const db = await storageV2.openDatabase();
  const targets = await storageV2.getTargets();
  const settings = await storageV2.getSettings();

  assert.equal(db.version, 2);
  assert.equal(targets.items.length, 1);
  assert.equal(settings.samplingInterval, 10000);
  assert.equal(settings.retentionDays, 14);
});

test("尝试用较低版本打开较新数据库会失败且不删除数据库", async function () {
  const factory = createIndexedDbFactory();
  const storageV3 = createRepository(factory, { databaseVersion: 3 });
  await storageV3.openDatabase();
  await storageV3.closeDatabase();

  const storageV1 = createRepository(factory, { databaseVersion: 1 });
  await assert.rejects(storageV1.openDatabase(), function (error) {
    return error.code === "DB_VERSION_ERROR";
  });
  assert.equal(factory.getDatabase("network-toolbox-monitor-test").version, 3);
});

test("存储统计返回目标、会话和样本数量", async function () {
  const factory = createIndexedDbFactory();
  const storage = createRepository(factory);
  await storage.saveTarget(createTarget("target-a"));
  await storage.saveSession(createSession("session-1"));
  await storage.saveSamples([createSample({ id: "sample-1" })], {
    cleanup: false,
  });
  const stats = await storage.getStorageStats();

  assert.deepEqual(stats, {
    targetCount: 1,
    sessionCount: 1,
    sampleCount: 1,
    estimate: null,
  });
});

test("存储模块不输出 Console 且不访问 LocalStorage", function () {
  const source = require("fs").readFileSync(
    require("path").join(__dirname, "../docs/network-monitor-storage.js"),
    "utf8"
  );

  assert.equal(source.includes("console."), false);
  assert.equal(source.includes("localStorage"), false);
  assert.equal(source.includes("innerHTML"), false);
  assert.equal(source.includes("eval("), false);
});
