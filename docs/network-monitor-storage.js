// V1.4 网络监测 IndexedDB 仓储。浏览器挂到 window.NetworkMonitorStorage。
(function (globalScope) {
  const DB_NAME = "network-toolbox-monitor";
  const DB_VERSION = 1;
  const STORES = {
    targets: "targets",
    sessions: "sessions",
    samples: "samples",
    settings: "settings",
  };
  const INDEXES = {
    targetsCreatedAt: "createdAt",
    sessionsStartedAt: "startedAt",
    samplesTargetId: "targetId",
    samplesSampledAt: "sampledAt",
    samplesSessionId: "sessionId",
    samplesTargetTime: "targetTime",
  };
  const SETTINGS_KEY = "monitor-settings";
  const DEFAULT_SETTINGS = {
    schemaVersion: 1,
    samplingInterval: 30000,
    retentionDays: 7,
    maxSamples: 50000,
  };
  const DEFAULT_QUERY_LIMIT = 1000;
  const MAX_QUERY_LIMIT = 5000;

  function createStorageError(code, message, details) {
    const error = new Error(message);
    error.name = "MonitorStorageError";
    error.code = code;
    if (details) {
      error.details = { ...details };
    }
    return error;
  }

  function normalizeIndexedDbError(error, operation) {
    const name = error && error.name ? error.name : "UnknownError";
    const codeByName = {
      QuotaExceededError: "STORAGE_QUOTA_EXCEEDED",
      VersionError: "DB_VERSION_ERROR",
      InvalidStateError: "DB_INVALID_STATE",
      AbortError: "TRANSACTION_ABORTED",
      ConstraintError: "STORAGE_CONSTRAINT_ERROR",
      DataCloneError: "STORAGE_DATA_NOT_CLONEABLE",
      SecurityError: "DB_SECURITY_ERROR",
    };
    const code = codeByName[name] || "DB_OPERATION_FAILED";
    const messageByCode = {
      STORAGE_QUOTA_EXCEEDED: "浏览器本地存储空间不足。",
      DB_VERSION_ERROR: "监测数据库版本与当前页面不兼容。",
      DB_INVALID_STATE: "监测数据库当前不可用。",
      TRANSACTION_ABORTED: "监测数据库事务已中止。",
      STORAGE_CONSTRAINT_ERROR: "监测数据违反数据库约束。",
      STORAGE_DATA_NOT_CLONEABLE: "监测数据无法写入浏览器数据库。",
      DB_SECURITY_ERROR: "浏览器阻止了监测数据库操作。",
      DB_OPERATION_FAILED: "监测数据库操作失败。",
    };

    return createStorageError(code, messageByCode[code], {
      operation,
      nativeErrorName: name,
    });
  }

  function isValidDateText(value) {
    return typeof value === "string" &&
      !Number.isNaN(new Date(value).getTime());
  }

  function normalizeSafeUrl(value) {
    const text = String(value || "").trim();

    if (!text) {
      return null;
    }

    try {
      const url = new URL(text);

      if (
        (url.protocol !== "http:" && url.protocol !== "https:") ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !url.hostname
      ) {
        return null;
      }

      return url.toString();
    } catch (error) {
      return null;
    }
  }

  function normalizeFinalUrl(value) {
    const text = String(value || "").trim();
    if (!text) {
      return null;
    }

    try {
      const url = new URL(text);
      if (
        (url.protocol !== "http:" && url.protocol !== "https:") ||
        url.username ||
        url.password ||
        !url.hostname
      ) {
        return null;
      }
      return url.origin + url.pathname;
    } catch (error) {
      return null;
    }
  }

  function validateRequiredString(value, field) {
    if (typeof value !== "string" || !value.trim()) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "记录缺少必要字段：" + field,
        { field }
      );
    }
    return value.trim();
  }

  function sanitizeTargetRecord(target, now, touchUpdatedAt) {
    const id = validateRequiredString(target && target.id, "id");
    const name = validateRequiredString(target && target.name, "name");
    const safeUrl = normalizeSafeUrl(target && target.safeUrl);
    const createdAt = isValidDateText(target && target.createdAt)
      ? new Date(target.createdAt).toISOString()
      : new Date(now()).toISOString();
    const updatedAt =
      !touchUpdatedAt && isValidDateText(target && target.updatedAt)
        ? new Date(target.updatedAt).toISOString()
        : new Date(now()).toISOString();

    if (!safeUrl) {
      throw createStorageError(
        "STORAGE_URL_UNSAFE",
        "监测目标 URL 不安全。",
        { field: "safeUrl" }
      );
    }
    if (name.length > 80) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "目标名称不能超过 80 个字符。",
        { field: "name" }
      );
    }

    return {
      id,
      name,
      safeUrl,
      createdAt,
      updatedAt,
    };
  }

  function validateStoredTarget(record, now) {
    try {
      return {
        valid: true,
        value: sanitizeTargetRecord(record, now, false),
        error: null,
      };
    } catch (error) {
      return { valid: false, value: null, error: error.message };
    }
  }

  function sanitizeTargetSnapshot(target, now) {
    return sanitizeTargetRecord(target, now, false);
  }

  function sanitizeSessionRecord(session, now) {
    const id = validateRequiredString(session && session.id, "id");
    const startedAt = isValidDateText(session && session.startedAt)
      ? new Date(session.startedAt).toISOString()
      : null;
    const intervalMs = Number(session && session.intervalMs);
    const status = validateRequiredString(session && session.status, "status");
    const targetSnapshots = Array.isArray(session && session.targetSnapshots)
      ? session.targetSnapshots.map(function (target) {
          return sanitizeTargetSnapshot(target, now);
        })
      : [];

    if (!startedAt) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "监测会话开始时间无效。",
        { field: "startedAt" }
      );
    }
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "监测会话采样间隔无效。",
        { field: "intervalMs" }
      );
    }

    const endedAt = isValidDateText(session.endedAt)
      ? new Date(session.endedAt).toISOString()
      : null;
    if (endedAt && Date.parse(endedAt) < Date.parse(startedAt)) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "监测会话结束时间不能早于开始时间。",
        { field: "endedAt" }
      );
    }

    return {
      id,
      startedAt,
      endedAt,
      intervalMs,
      targetSnapshots,
      status,
    };
  }

  function validateStoredSession(record, now) {
    try {
      return {
        valid: true,
        value: sanitizeSessionRecord(record, now),
        error: null,
      };
    } catch (error) {
      return { valid: false, value: null, error: error.message };
    }
  }

  function sanitizeSampleRecord(sample, now) {
    const id = validateRequiredString(sample && sample.id, "id");
    const sessionId = validateRequiredString(sample && sample.sessionId, "sessionId");
    const roundId = Number(sample && sample.roundId);
    const targetId = validateRequiredString(sample && sample.targetId, "targetId");
    const targetName = validateRequiredString(
      sample && sample.targetName,
      "targetName"
    );
    const safeUrl = normalizeSafeUrl(sample && sample.safeUrl);
    const startedAt = isValidDateText(sample && sample.startedAt)
      ? new Date(sample.startedAt).toISOString()
      : null;
    const completedAt = isValidDateText(sample && sample.completedAt)
      ? new Date(sample.completedAt).toISOString()
      : null;
    const sampledAt = isValidDateText(sample && sample.sampledAt)
      ? new Date(sample.sampledAt).toISOString()
      : completedAt || startedAt;
    const durationMs = Number(sample && sample.durationMs);
    const httpStatus =
      typeof sample.httpStatus === "number" ? sample.httpStatus : null;
    const responseReadable = sample.responseReadable === true;
    const category = validateRequiredString(sample && sample.category, "category");

    if (!Number.isInteger(roundId) || roundId < 0) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "采样记录轮次编号无效。",
        { field: "roundId" }
      );
    }
    if (!safeUrl) {
      throw createStorageError(
        "STORAGE_URL_UNSAFE",
        "采样记录 URL 不安全。",
        { field: "safeUrl" }
      );
    }
    if (!startedAt || !completedAt || !sampledAt) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "采样记录时间字段无效。",
        { field: "sampledAt" }
      );
    }
    if (!Number.isFinite(durationMs) || durationMs < 0) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "采样记录耗时无效。",
        { field: "durationMs" }
      );
    }
    if (
      Date.parse(completedAt) < Date.parse(startedAt) ||
      Date.parse(sampledAt) < Date.parse(startedAt)
    ) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "采样记录时间顺序无效。",
        { field: "sampledAt" }
      );
    }
    if (
      httpStatus !== null &&
      (!Number.isInteger(httpStatus) ||
        httpStatus < 100 ||
        httpStatus > 599)
    ) {
      throw createStorageError(
        "STORAGE_RECORD_INVALID",
        "采样记录 HTTP 状态码无效。",
        { field: "httpStatus" }
      );
    }

    return {
      id,
      sessionId,
      roundId,
      targetId,
      targetName,
      safeUrl,
      sampledAt,
      startedAt,
      completedAt,
      durationMs,
      httpStatus,
      responseReadable,
      category,
      errorCategory:
        typeof sample.errorCategory === "string"
          ? sample.errorCategory
          : null,
      requestMethod:
        typeof sample.requestMethod === "string"
          ? sample.requestMethod
          : null,
      redirected: sample.redirected === true,
      finalUrl: normalizeFinalUrl(sample.finalUrl),
    };
  }

  function validateStoredSample(record, now) {
    try {
      return {
        valid: true,
        value: sanitizeSampleRecord(record, now),
        error: null,
      };
    } catch (error) {
      return { valid: false, value: null, error: error.message };
    }
  }

  function sanitizeSettings(settings) {
    const source = settings || {};
    const samplingInterval = Number(
      source.samplingInterval === undefined
        ? DEFAULT_SETTINGS.samplingInterval
        : source.samplingInterval
    );
    const retentionDays = Number(
      source.retentionDays === undefined
        ? DEFAULT_SETTINGS.retentionDays
        : source.retentionDays
    );
    const maxSamples = Number(
      source.maxSamples === undefined
        ? DEFAULT_SETTINGS.maxSamples
        : source.maxSamples
    );

    if (!Number.isFinite(samplingInterval) || samplingInterval <= 0) {
      throw createStorageError(
        "STORAGE_SETTINGS_INVALID",
        "采样间隔设置无效。"
      );
    }
    if (!Number.isFinite(retentionDays) || retentionDays <= 0) {
      throw createStorageError(
        "STORAGE_SETTINGS_INVALID",
        "历史保留天数设置无效。"
      );
    }
    if (!Number.isInteger(maxSamples) || maxSamples <= 0) {
      throw createStorageError(
        "STORAGE_SETTINGS_INVALID",
        "最大样本数量设置无效。"
      );
    }

    return {
      key: SETTINGS_KEY,
      schemaVersion: 1,
      samplingInterval,
      retentionDays,
      maxSamples,
    };
  }

  function requestToPromise(request, operation) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        reject(normalizeIndexedDbError(request.error, operation));
      };
    });
  }

  function createMonitorStorage(options) {
    const settings = options || {};
    const databaseName = settings.databaseName || DB_NAME;
    const databaseVersion = settings.databaseVersion || DB_VERSION;
    const now = typeof settings.now === "function" ? settings.now : Date.now;
    const storageEstimate =
      typeof settings.storageEstimate === "function"
        ? settings.storageEstimate
        : null;
    let databasePromise = null;
    let database = null;

    function getFactory() {
      return settings.indexedDBFactory || globalScope.indexedDB || null;
    }

    function getKeyRange() {
      return settings.keyRange || globalScope.IDBKeyRange || null;
    }

    function createSchema(db, transaction) {
      const targets = db.objectStoreNames.contains(STORES.targets)
        ? transaction.objectStore(STORES.targets)
        : db.createObjectStore(STORES.targets, { keyPath: "id" });
      if (!targets.indexNames.contains(INDEXES.targetsCreatedAt)) {
        targets.createIndex(INDEXES.targetsCreatedAt, "createdAt");
      }

      const sessions = db.objectStoreNames.contains(STORES.sessions)
        ? transaction.objectStore(STORES.sessions)
        : db.createObjectStore(STORES.sessions, { keyPath: "id" });
      if (!sessions.indexNames.contains(INDEXES.sessionsStartedAt)) {
        sessions.createIndex(INDEXES.sessionsStartedAt, "startedAt");
      }

      const samples = db.objectStoreNames.contains(STORES.samples)
        ? transaction.objectStore(STORES.samples)
        : db.createObjectStore(STORES.samples, { keyPath: "id" });

      [
        [INDEXES.samplesTargetId, "targetId"],
        [INDEXES.samplesSampledAt, "sampledAt"],
        [INDEXES.samplesSessionId, "sessionId"],
        [INDEXES.samplesTargetTime, ["targetId", "sampledAt"]],
      ].forEach(function (definition) {
        if (!samples.indexNames.contains(definition[0])) {
          samples.createIndex(definition[0], definition[1]);
        }
      });

      const settingsStoreExists = db.objectStoreNames.contains(STORES.settings);
      const settingsStore = settingsStoreExists
        ? transaction.objectStore(STORES.settings)
        : db.createObjectStore(STORES.settings, { keyPath: "key" });
      if (!settingsStoreExists) {
        settingsStore.add({
          key: SETTINGS_KEY,
          schemaVersion: 1,
          ...DEFAULT_SETTINGS,
        });
      }
    }

    function openDatabase() {
      if (databasePromise) {
        return databasePromise;
      }

      let openPromise;
      openPromise = new Promise(function (resolve, reject) {
        const factory = getFactory();

        if (!factory || typeof factory.open !== "function") {
          reject(
            createStorageError(
              "INDEXEDDB_UNAVAILABLE",
              "当前浏览器不支持 IndexedDB，或访问被拒绝。"
            )
          );
          return;
        }

        let request;

        try {
          request = factory.open(databaseName, databaseVersion);
        } catch (error) {
          reject(normalizeIndexedDbError(error, "open"));
          return;
        }

        let blocked = false;

        request.onupgradeneeded = function () {
          try {
            createSchema(request.result, request.transaction);
          } catch (error) {
            try {
              request.transaction.abort();
            } catch (abortError) {
              // 升级事务可能已由浏览器自动中止。
            }
            reject(normalizeIndexedDbError(error, "upgrade"));
          }
        };
        request.onsuccess = function () {
          // 旧请求被 blocked 后若调用方已经发起新请求，旧连接必须直接关闭。
          if (databasePromise !== openPromise) {
            request.result.close();
            return;
          }
          database = request.result;
          if (blocked) {
            database.close();
            database = null;
            return;
          }
          database.onversionchange = function () {
            database.close();
            database = null;
            databasePromise = null;
          };
          resolve(database);
        };
        request.onerror = function () {
          reject(normalizeIndexedDbError(request.error, "open"));
        };
        request.onblocked = function () {
          blocked = true;
          reject(
            createStorageError(
              "DB_BLOCKED",
              "监测数据库升级被其他页面占用。"
            )
          );
        };
      });
      databasePromise = openPromise;
      void openPromise.catch(function () {
        if (databasePromise === openPromise) {
          databasePromise = null;
        }
      });

      return databasePromise;
    }

    async function closeDatabase() {
      if (database) {
        database.close();
      }
      database = null;
      databasePromise = null;
    }

    async function runTransaction(storeNames, mode, operation) {
      const db = await openDatabase();

      return new Promise(function (resolve, reject) {
        let transaction;
        let operationError = null;
        let finished = false;

        function fail(error) {
          if (finished) {
            return;
          }
          finished = true;
          reject(
            error && error.name === "MonitorStorageError"
              ? error
              : normalizeIndexedDbError(error, mode + " transaction")
          );
        }

        try {
          transaction = db.transaction(storeNames, mode);
        } catch (error) {
          fail(error);
          return;
        }

        transaction.oncomplete = function () {
          if (finished) {
            return;
          }
          if (operationError) {
            finished = true;
            reject(operationError);
            return;
          }

          operationPromise.then(
            function (value) {
              if (finished) {
                return;
              }
              finished = true;
              if (operationError) {
                reject(operationError);
              } else {
                resolve(value);
              }
            },
            function (error) {
              if (finished) {
                return;
              }
              finished = true;
              reject(error);
            }
          );
        };
        transaction.onerror = function () {
          fail(operationError || transaction.error);
        };
        transaction.onabort = function () {
          fail(
            operationError ||
              transaction.error ||
              createStorageError(
                "TRANSACTION_ABORTED",
                "监测数据库事务已中止。"
              )
          );
        };

        const operationPromise = Promise.resolve()
          .then(function () {
            return operation(transaction);
          })
          .catch(function (error) {
            operationError =
              error && error.name === "MonitorStorageError"
                ? error
                : normalizeIndexedDbError(error, mode + " operation");
            try {
              transaction.abort();
            } catch (abortError) {
              fail(operationError);
            }
          });
      });
    }

    function getStore(transaction, name) {
      return transaction.objectStore(name);
    }

    async function saveTarget(target) {
      const record = sanitizeTargetRecord(target, now, true);
      await runTransaction([STORES.targets], "readwrite", function (transaction) {
        return requestToPromise(
          getStore(transaction, STORES.targets).put(record),
          "saveTarget"
        );
      });
      return { ...record };
    }

    async function getTargets() {
      const records = await runTransaction(
        [STORES.targets],
        "readonly",
        function (transaction) {
          return requestToPromise(
            getStore(transaction, STORES.targets).getAll(),
            "getTargets"
          );
        }
      );
      const items = [];
      const skipped = [];

      records.forEach(function (record) {
        const validation = validateStoredTarget(record, now);
        if (validation.valid) {
          items.push(validation.value);
        } else {
          skipped.push({
            store: STORES.targets,
            id: record && record.id ? String(record.id) : null,
            reason: validation.error,
          });
        }
      });

      return { items, skipped };
    }

    async function deleteTarget(targetId) {
      const id = validateRequiredString(targetId, "targetId");
      return runTransaction([STORES.targets], "readwrite", async function (transaction) {
        const store = getStore(transaction, STORES.targets);
        const existing = await requestToPromise(store.get(id), "getTarget");
        if (existing !== undefined) {
          await requestToPromise(store.delete(id), "deleteTarget");
          return { deletedCount: 1 };
        }
        return { deletedCount: 0 };
      });
    }

    async function saveSession(session) {
      const record = sanitizeSessionRecord(session, now);
      await runTransaction([STORES.sessions], "readwrite", function (transaction) {
        return requestToPromise(
          getStore(transaction, STORES.sessions).put(record),
          "saveSession"
        );
      });
      return { ...record };
    }

    async function getSessions() {
      const records = await runTransaction(
        [STORES.sessions],
        "readonly",
        function (transaction) {
          return requestToPromise(
            getStore(transaction, STORES.sessions).getAll(),
            "getSessions"
          );
        }
      );
      const items = [];
      const skipped = [];

      records.forEach(function (record) {
        const validation = validateStoredSession(record, now);
        if (validation.valid) {
          items.push(validation.value);
        } else {
          skipped.push({
            store: STORES.sessions,
            id:
              record && record.id
                ? String(record.id)
                : null,
            reason: validation.error,
          });
        }
      });

      return { items, skipped };
    }

    async function updateSession(sessionId, updates) {
      const id = validateRequiredString(sessionId, "sessionId");
      return runTransaction([STORES.sessions], "readwrite", async function (transaction) {
        const store = getStore(transaction, STORES.sessions);
        const existing = await requestToPromise(store.get(id), "getSession");

        if (existing === undefined) {
          throw createStorageError(
            "SESSION_NOT_FOUND",
            "监测会话不存在。"
          );
        }

        const updated = sanitizeSessionRecord(
          {
            ...existing,
            ...(updates || {}),
            id,
          },
          now
        );
        await requestToPromise(store.put(updated), "updateSession");
        return { ...updated };
      });
    }

    async function closeOpenSessions() {
      const closedAt = new Date(now()).toISOString();

      return runTransaction(
        [STORES.sessions],
        "readwrite",
        async function (transaction) {
          const store = getStore(transaction, STORES.sessions);
          const records = await requestToPromise(
            store.getAll(),
            "getOpenSessions"
          );
          const updates = [];
          let skippedCount = 0;

          records.forEach(function (record) {
            if (
              !record ||
              (record.status !== "running" && record.status !== "paused")
            ) {
              return;
            }

            try {
              const startedAt = Date.parse(record.startedAt);
              const endedAt =
                Number.isFinite(startedAt) && startedAt > Date.parse(closedAt)
                  ? new Date(startedAt).toISOString()
                  : closedAt;
              const updated = sanitizeSessionRecord(
                {
                  ...record,
                  status: "stopped",
                  endedAt,
                },
                now
              );
              updates.push(
                requestToPromise(store.put(updated), "closeOpenSession")
              );
            } catch (error) {
              skippedCount += 1;
            }
          });

          await Promise.all(updates);
          return {
            closedCount: updates.length,
            skippedCount,
          };
        }
      );
    }

    function getQueryLimit(value) {
      const number = Number(value);

      if (!Number.isFinite(number) || number <= 0) {
        return DEFAULT_QUERY_LIMIT;
      }
      return Math.min(MAX_QUERY_LIMIT, Math.floor(number));
    }

    async function querySamplesByIndex(indexName, query, options) {
      const records = await runTransaction(
        [STORES.samples],
        "readonly",
        function (transaction) {
          const index = getStore(transaction, STORES.samples).index(indexName);
          const request = index.openCursor(
            query || null,
            options && options.descending ? "prev" : "next"
          );

          return new Promise(function (resolve, reject) {
            const limit = getQueryLimit(options && options.limit);
            const items = [];
            const skipped = [];
            const afterCursor = options && options.afterCursor;
            const hasAfterCursor =
              afterCursor &&
              afterCursor.key !== undefined &&
              afterCursor.primaryKey !== undefined;
            const offset = Math.max(
              0,
              Math.floor(Number(options && options.offset) || 0)
            );
            let positioned = !hasAfterCursor && offset === 0;
            let bookmarkSkipped = !hasAfterCursor;
            let scanned = 0;
            let lastCursorKey = null;
            let lastPrimaryKey = null;

            request.onerror = function () {
              reject(
                normalizeIndexedDbError(
                  request.error,
                  "query " + indexName
                )
              );
            };
            request.onsuccess = function () {
              const cursor = request.result;

              if (!cursor) {
                if (!bookmarkSkipped) {
                  reject(
                    createStorageError(
                      "STALE_CURSOR",
                      "分页游标对应记录已不存在，请重新查询。"
                    )
                  );
                  return;
                }
                resolve({
                  items,
                  skipped,
                  nextOffset: null,
                  nextCursor: null,
                });
                return;
              }
              if (!positioned) {
                positioned = true;
                if (hasAfterCursor) {
                  if (typeof cursor.continuePrimaryKey !== "function") {
                    reject(
                      createStorageError(
                        "CURSOR_UNSUPPORTED",
                        "当前浏览器不支持稳定分页游标。"
                      )
                    );
                    return;
                  }
                  try {
                    cursor.continuePrimaryKey(
                      afterCursor.key,
                      afterCursor.primaryKey
                    );
                  } catch (error) {
                    reject(
                      createStorageError(
                        "STALE_CURSOR",
                        "分页游标对应记录已不存在，请重新查询。"
                      )
                    );
                  }
                } else {
                  scanned = offset;
                  if (typeof cursor.advance === "function") {
                    cursor.advance(offset);
                  } else {
                    cursor.continue();
                  }
                }
                return;
              }
              if (!bookmarkSkipped) {
                bookmarkSkipped = true;
                cursor.continue();
                return;
              }
              if (items.length >= limit) {
                resolve({
                  items,
                  skipped,
                  nextOffset: scanned,
                  nextCursor:
                    lastCursorKey === null || lastPrimaryKey === undefined
                      ? null
                      : {
                          key: lastCursorKey,
                          primaryKey: lastPrimaryKey,
                        },
                });
                return;
              }

              const validation = validateStoredSample(cursor.value, now);
              if (validation.valid) {
                items.push(validation.value);
              } else {
                skipped.push({
                  store: STORES.samples,
                  id:
                    cursor.value && cursor.value.id
                      ? String(cursor.value.id)
                      : null,
                  reason: validation.error,
                });
              }
              lastCursorKey = cursor.key;
              lastPrimaryKey = cursor.primaryKey;
              scanned += 1;
              cursor.continue();
            };
          });
        }
      );

      return records;
    }

    async function getSamplesByTarget(targetId, options) {
      const id = validateRequiredString(targetId, "targetId");
      const queryOptions = options || {};
      const keyRange = getKeyRange();

      if (!keyRange) {
        throw createStorageError(
          "KEY_RANGE_UNAVAILABLE",
          "当前环境缺少 IDBKeyRange，无法按目标查询历史。"
        );
      }

      const lowerTime =
        queryOptions.startTime === undefined
          ? null
          : new Date(queryOptions.startTime);
      const upperTime =
        queryOptions.endTime === undefined
          ? null
          : new Date(queryOptions.endTime);

      if (
        (lowerTime && Number.isNaN(lowerTime.getTime())) ||
        (upperTime && Number.isNaN(upperTime.getTime()))
      ) {
        throw createStorageError(
          "QUERY_RANGE_INVALID",
          "历史查询时间范围无效。"
        );
      }
      if (
        lowerTime &&
        upperTime &&
        lowerTime.getTime() > upperTime.getTime()
      ) {
        throw createStorageError(
          "QUERY_RANGE_INVALID",
          "历史查询开始时间不能晚于结束时间。"
        );
      }

      const lower =
        lowerTime === null
          ? [id]
          : [id, lowerTime.toISOString()];
      const upper =
        upperTime === null
          ? [id, "\uffff"]
          : [id, upperTime.toISOString()];

      return querySamplesByIndex(
        INDEXES.samplesTargetTime,
        keyRange.bound(lower, upper, false, Boolean(upperTime)),
        queryOptions
      );
    }

    function normalizeQueryDate(value) {
      if (value === null || value === undefined || value === "") {
        return null;
      }
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        throw createStorageError(
          "QUERY_RANGE_INVALID",
          "历史查询时间范围无效。"
        );
      }
      return date.toISOString();
    }

    async function getSamplesPage(options) {
      const queryOptions = options || {};
      const targetId =
        queryOptions.targetId === null || queryOptions.targetId === undefined
          ? null
          : validateRequiredString(queryOptions.targetId, "targetId");
      const startTime = normalizeQueryDate(queryOptions.startTime);
      const endTime = normalizeQueryDate(queryOptions.endTime);

      if (startTime && endTime && Date.parse(startTime) > Date.parse(endTime)) {
        throw createStorageError(
          "QUERY_RANGE_INVALID",
          "历史查询开始时间不能晚于结束时间。"
        );
      }

      const keyRange = getKeyRange();
      if (!keyRange) {
        throw createStorageError(
          "KEY_RANGE_UNAVAILABLE",
          "当前环境缺少 IDBKeyRange，无法分页查询历史。"
        );
      }

      if (targetId) {
        const lower = startTime ? [targetId, startTime] : [targetId];
        const upper = endTime ? [targetId, endTime] : [targetId, "\uffff"];
        return querySamplesByIndex(
          INDEXES.samplesTargetTime,
          keyRange.bound(lower, upper, false, Boolean(endTime)),
          queryOptions
        );
      }

      const range =
        startTime && endTime
          ? keyRange.bound(startTime, endTime, false, true)
          : startTime
            ? keyRange.lowerBound(startTime)
            : endTime
              ? keyRange.upperBound(endTime, true)
              : null;
      return querySamplesByIndex(
        INDEXES.samplesSampledAt,
        range,
        queryOptions
      );
    }

    async function getSamplesByTimeRange(startTime, endTime, options) {
      const lower = new Date(startTime);
      const upper = new Date(endTime);

      if (Number.isNaN(lower.getTime()) || Number.isNaN(upper.getTime())) {
        throw createStorageError(
          "QUERY_RANGE_INVALID",
          "历史查询时间范围无效。"
        );
      }
      if (lower.getTime() > upper.getTime()) {
        throw createStorageError(
          "QUERY_RANGE_INVALID",
          "历史查询开始时间不能晚于结束时间。"
        );
      }

      const keyRange = getKeyRange();
      if (!keyRange) {
        throw createStorageError(
          "KEY_RANGE_UNAVAILABLE",
          "当前环境缺少 IDBKeyRange，无法按时间查询历史。"
        );
      }
      return querySamplesByIndex(
        INDEXES.samplesSampledAt,
        keyRange.bound(lower.toISOString(), upper.toISOString(), false, true),
        options
      );
    }

    async function getSamplesBySession(sessionId, options) {
      const id = validateRequiredString(sessionId, "sessionId");
      return querySamplesByIndex(
        INDEXES.samplesSessionId,
        id,
        options
      );
    }

    async function saveSamples(samples, options) {
      const records = (Array.isArray(samples) ? samples : []).map(function (sample) {
        return sanitizeSampleRecord(sample, now);
      });

      if (records.length === 0) {
        return {
          savedCount: 0,
          cleanup: null,
        };
      }

      await runTransaction([STORES.samples], "readwrite", function (transaction) {
        const store = getStore(transaction, STORES.samples);
        records.forEach(function (record) {
          store.put(record);
        });
      });

      let cleanup = null;
      if (!options || options.cleanup !== false) {
        try {
          cleanup = await cleanupExpiredSamples(options);
        } catch (error) {
          const storageError = createStorageError(
            "CLEANUP_FAILED",
            "样本已保存，但历史清理失败。",
            { savedCount: records.length }
          );
          storageError.causeCode = error.code || "UNKNOWN";
          throw storageError;
        }
      }

      return {
        savedCount: records.length,
        cleanup,
      };
    }

    async function deleteSample(sampleId) {
      const id = validateRequiredString(sampleId, "sampleId");
      return runTransaction([STORES.samples], "readwrite", async function (transaction) {
        const store = getStore(transaction, STORES.samples);
        const existing = await requestToPromise(store.get(id), "getSample");
        if (existing !== undefined) {
          await requestToPromise(store.delete(id), "deleteSample");
          return { deletedCount: 1 };
        }
        return { deletedCount: 0 };
      });
    }

    async function deleteSamplesByTarget(targetId) {
      const id = validateRequiredString(targetId, "targetId");
      return runTransaction([STORES.samples], "readwrite", function (transaction) {
        const index = getStore(transaction, STORES.samples).index(
          INDEXES.samplesTargetId
        );
        const request = index.openCursor(
          id
        );

        return new Promise(function (resolve, reject) {
          let deletedCount = 0;
          request.onerror = function () {
            reject(
              normalizeIndexedDbError(request.error, "deleteSamplesByTarget")
            );
          };
          request.onsuccess = function () {
            const cursor = request.result;

            if (!cursor) {
              resolve({ deletedCount });
              return;
            }

            cursor.delete();
            deletedCount += 1;
            cursor.continue();
          };
        });
      });
    }

    async function clearHistory() {
      return runTransaction(
        [STORES.samples, STORES.sessions],
        "readwrite",
        async function (transaction) {
          const samplesStore = getStore(transaction, STORES.samples);
          const sessionsStore = getStore(transaction, STORES.sessions);
          const sampleCount = await requestToPromise(
            samplesStore.count(),
            "countSamples"
          );
          const sessionCount = await requestToPromise(
            sessionsStore.count(),
            "countSessions"
          );
          await requestToPromise(samplesStore.clear(), "clearSamples");
          await requestToPromise(sessionsStore.clear(), "clearSessions");
          return {
            deletedSamples: sampleCount,
            deletedSessions: sessionCount,
          };
        }
      );
    }

    async function readSettings(store) {
      try {
        const value = await requestToPromise(
          store.get(SETTINGS_KEY),
          "getSettings"
        );
        return sanitizeSettings(value || DEFAULT_SETTINGS);
      } catch (error) {
        return sanitizeSettings(DEFAULT_SETTINGS);
      }
    }

    async function cleanupExpiredSamples(options) {
      const queryOptions = options || {};

      return runTransaction(
        [STORES.samples, STORES.settings],
        "readwrite",
        async function (transaction) {
          const samplesStore = getStore(transaction, STORES.samples);
          const savedSettings = await readSettings(
            getStore(transaction, STORES.settings)
          );
          const config = sanitizeSettings({
            ...savedSettings,
            ...(queryOptions.retentionDays === undefined
              ? {}
              : { retentionDays: queryOptions.retentionDays }),
            ...(queryOptions.maxSamples === undefined
              ? {}
              : { maxSamples: queryOptions.maxSamples }),
          });
          const cutoff = new Date(
            now() - config.retentionDays * 24 * 60 * 60 * 1000
          ).toISOString();
          const keyRange = getKeyRange();
          let expiredDeleted = 0;

          if (!keyRange) {
            throw createStorageError(
              "KEY_RANGE_UNAVAILABLE",
              "当前环境缺少 IDBKeyRange，无法执行历史清理。"
            );
          }

          if (keyRange) {
            expiredDeleted = await new Promise(function (resolve, reject) {
              const request = samplesStore
                .index(INDEXES.samplesSampledAt)
                .openCursor(keyRange.upperBound(cutoff, true));

              request.onerror = function () {
                reject(
                  normalizeIndexedDbError(request.error, "cleanup expired")
                );
              };
              request.onsuccess = function () {
                const cursor = request.result;
                if (!cursor) {
                  resolve(expiredDeleted);
                  return;
                }
                cursor.delete();
                expiredDeleted += 1;
                cursor.continue();
              };
            });
          }

          let remaining = await requestToPromise(
            samplesStore.count(),
            "count samples after cleanup"
          );
          const excess = Math.max(0, remaining - config.maxSamples);
          let limitDeleted = 0;

          if (excess > 0 && keyRange) {
            limitDeleted = await new Promise(function (resolve, reject) {
              const request = samplesStore
                .index(INDEXES.samplesSampledAt)
                .openCursor();

              request.onerror = function () {
                reject(
                  normalizeIndexedDbError(request.error, "cleanup sample limit")
                );
              };
              request.onsuccess = function () {
                const cursor = request.result;
                if (!cursor || limitDeleted >= excess) {
                  resolve(limitDeleted);
                  return;
                }
                cursor.delete();
                limitDeleted += 1;
                cursor.continue();
              };
            });
            remaining -= limitDeleted;
          }

          return {
            expiredDeleted,
            limitDeleted,
            totalDeleted: expiredDeleted + limitDeleted,
            remaining,
            retentionDays: config.retentionDays,
            maxSamples: config.maxSamples,
          };
        }
      );
    }

    async function getStorageStats() {
      const counts = await runTransaction(
        [STORES.targets, STORES.sessions, STORES.samples],
        "readonly",
        async function (transaction) {
          const targetsCount = await requestToPromise(
            getStore(transaction, STORES.targets).count(),
            "countTargets"
          );
          const sessionsCount = await requestToPromise(
            getStore(transaction, STORES.sessions).count(),
            "countSessions"
          );
          const samplesCount = await requestToPromise(
            getStore(transaction, STORES.samples).count(),
            "countSamples"
          );
          return {
            targetCount: targetsCount,
            sessionCount: sessionsCount,
            sampleCount: samplesCount,
          };
        }
      );
      let estimate = null;
      if (storageEstimate) {
        try {
          estimate = await storageEstimate();
        } catch (error) {
          estimate = null;
        }
      }

      return {
        ...counts,
        estimate,
      };
    }

    async function saveSettings(values) {
      const record = sanitizeSettings(values);
      await runTransaction([STORES.settings], "readwrite", function (transaction) {
        return requestToPromise(
          getStore(transaction, STORES.settings).put(record),
          "saveSettings"
        );
      });
      return { ...record };
    }

    async function getSettings() {
      return runTransaction([STORES.settings], "readonly", function (transaction) {
        return requestToPromise(
          getStore(transaction, STORES.settings).get(SETTINGS_KEY),
          "getSettings"
        ).then(function (record) {
          try {
            return sanitizeSettings(record || DEFAULT_SETTINGS);
          } catch (error) {
            // 设置损坏时回退默认值，避免影响目标、历史和图表读取。
            return {
              ...DEFAULT_SETTINGS,
              warning: "本地监测设置损坏，已使用默认设置。",
            };
          }
        });
      });
    }

    return {
      openDatabase,
      closeDatabase,
      saveTarget,
      getTargets,
      deleteTarget,
      saveSession,
      getSessions,
      updateSession,
      closeOpenSessions,
      saveSamples,
      getSamplesByTarget,
      getSamplesPage,
      getSamplesByTimeRange,
      getSamplesBySession,
      deleteSample,
      deleteSamplesByTarget,
      clearHistory,
      getStorageStats,
      cleanupExpiredSamples,
      saveSettings,
      getSettings,
    };
  }

  const defaultStorage = createMonitorStorage();
  const NetworkMonitorStorage = {
    DB_NAME,
    DB_VERSION,
    STORES,
    INDEXES,
    DEFAULT_SETTINGS,
    createMonitorStorage,
    openDatabase: function () {
      return defaultStorage.openDatabase();
    },
    closeDatabase: function () {
      return defaultStorage.closeDatabase();
    },
    saveTarget: function (target) {
      return defaultStorage.saveTarget(target);
    },
    getTargets: function () {
      return defaultStorage.getTargets();
    },
    deleteTarget: function (targetId) {
      return defaultStorage.deleteTarget(targetId);
    },
    saveSession: function (session) {
      return defaultStorage.saveSession(session);
    },
    getSessions: function () {
      return defaultStorage.getSessions();
    },
    updateSession: function (sessionId, updates) {
      return defaultStorage.updateSession(sessionId, updates);
    },
    saveSamples: function (samples, options) {
      return defaultStorage.saveSamples(samples, options);
    },
    getSamplesByTarget: function (targetId, options) {
      return defaultStorage.getSamplesByTarget(targetId, options);
    },
    getSamplesPage: function (options) {
      return defaultStorage.getSamplesPage(options);
    },
    getSamplesByTimeRange: function (startTime, endTime, options) {
      return defaultStorage.getSamplesByTimeRange(
        startTime,
        endTime,
        options
      );
    },
    getSamplesBySession: function (sessionId, options) {
      return defaultStorage.getSamplesBySession(sessionId, options);
    },
    deleteSample: function (sampleId) {
      return defaultStorage.deleteSample(sampleId);
    },
    deleteSamplesByTarget: function (targetId) {
      return defaultStorage.deleteSamplesByTarget(targetId);
    },
    clearHistory: function () {
      return defaultStorage.clearHistory();
    },
    getStorageStats: function () {
      return defaultStorage.getStorageStats();
    },
    cleanupExpiredSamples: function (options) {
      return defaultStorage.cleanupExpiredSamples(options);
    },
    saveSettings: function (settings) {
      return defaultStorage.saveSettings(settings);
    },
    getSettings: function () {
      return defaultStorage.getSettings();
    },
  };

  globalScope.NetworkMonitorStorage = NetworkMonitorStorage;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = NetworkMonitorStorage;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
